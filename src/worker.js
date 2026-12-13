const COOKIE_NAME = 'yp_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

function jsonRes(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function getCookie(req, name) {
  const raw = req.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function toB64Url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getHmacKey(secret) {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signSession(payload, secret) {
  const enc = new TextEncoder();
  const data = toB64Url(enc.encode(JSON.stringify(payload)));
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${toB64Url(new Uint8Array(sig))}`;
}

async function verifySession(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [data, sigB64] = token.split('.');
  try {
    const enc = new TextEncoder();
    const key = await getHmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, fromB64Url(sigB64), enc.encode(data));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64Url(data)));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function ensureTable(db) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS user_sync (
      user_id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      name TEXT,
      lines_json TEXT NOT NULL DEFAULT '[]',
      favs_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    )
  `).run();
}

function getSecret(env) {
  return env.SESSION_SECRET || `${env.GOOGLE_CLIENT_ID || 'yp'}:229c496a-dc99-43cf-8f6b-d1abd6a949b5`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Static assets & HTML pages
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const secret = getSecret(env);

    // 1. POST /api/auth/google
    if (url.pathname === '/api/auth/google' && request.method === 'POST') {
      try {
        const body = await request.json();
        const credential = body?.credential;
        if (!credential || typeof credential !== 'string') {
          return jsonRes({ error: 'missing_credential' }, 400);
        }

        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (!verifyRes.ok) {
          return jsonRes({ error: 'invalid_google_token' }, 401);
        }
        const info = await verifyRes.json();
        if (info.aud !== env.GOOGLE_CLIENT_ID) {
          return jsonRes({ error: 'audience_mismatch' }, 401);
        }
        if (info.email_verified !== 'true' && info.email_verified !== true) {
          return jsonRes({ error: 'email_not_verified' }, 401);
        }

        const user = {
          id: String(info.sub),
          email: String(info.email),
          name: String(info.name || info.email.split('@')[0]),
        };

        await ensureTable(env.DB);
        const existing = await env.DB.prepare(
          'SELECT lines_json, favs_json, updated_at FROM user_sync WHERE user_id = ?'
        ).bind(user.id).first();

        let lines = [];
        let favs = [];
        const now = new Date().toISOString();

        if (existing) {
          try { lines = JSON.parse(existing.lines_json || '[]'); } catch {}
          try { favs = JSON.parse(existing.favs_json || '[]'); } catch {}
        } else {
          await env.DB.prepare(
            'INSERT INTO user_sync (user_id, email, name, lines_json, favs_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
          ).bind(user.id, user.email, user.name, '[]', '[]', now).run();
        }

        const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
        const sessionToken = await signSession({ ...user, exp }, secret);
        const cookie = `${COOKIE_NAME}=${encodeURIComponent(sessionToken)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SEC}`;

        return jsonRes({ ok: true, user, lines, favs, updated_at: existing?.updated_at || now }, 200, {
          'Set-Cookie': cookie,
        });
      } catch (err) {
        return jsonRes({ error: 'auth_failed', detail: String(err?.message || err) }, 500);
      }
    }

    // 2. POST /api/auth/logout
    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
      const clearCookie = `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
      return jsonRes({ ok: true }, 200, { 'Set-Cookie': clearCookie });
    }

    // 3. GET /api/me
    if (url.pathname === '/api/me' && request.method === 'GET') {
      const token = getCookie(request, COOKIE_NAME);
      const session = await verifySession(token, secret);
      if (!session) return jsonRes({ loggedIn: false });

      await ensureTable(env.DB);
      const row = await env.DB.prepare(
        'SELECT lines_json, favs_json, updated_at FROM user_sync WHERE user_id = ?'
      ).bind(session.id).first();

      let lines = [];
      let favs = [];
      if (row) {
        try { lines = JSON.parse(row.lines_json || '[]'); } catch {}
        try { favs = JSON.parse(row.favs_json || '[]'); } catch {}
      }
      return jsonRes({
        loggedIn: true,
        user: { id: session.id, email: session.email, name: session.name },
        lines,
        favs,
        updated_at: row?.updated_at || null,
      });
    }

    // 4. PUT /api/sync
    if (url.pathname === '/api/sync' && request.method === 'PUT') {
      const token = getCookie(request, COOKIE_NAME);
      const session = await verifySession(token, secret);
      if (!session) return jsonRes({ error: 'unauthorized' }, 401);

      try {
        const body = await request.json();
        const lines = Array.isArray(body?.lines) ? body.lines.slice(0, 50) : [];
        const favs = Array.isArray(body?.favs) ? body.favs.slice(0, 200).map(String) : [];
        const now = new Date().toISOString();

        await ensureTable(env.DB);
        await env.DB.prepare(`
          INSERT INTO user_sync (user_id, email, name, lines_json, favs_json, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            email = excluded.email,
            name = excluded.name,
            lines_json = excluded.lines_json,
            favs_json = excluded.favs_json,
            updated_at = excluded.updated_at
        `).bind(session.id, session.email, session.name, JSON.stringify(lines), JSON.stringify(favs), now).run();

        return jsonRes({ ok: true, updated_at: now });
      } catch (err) {
        return jsonRes({ error: 'sync_failed', detail: String(err?.message || err) }, 500);
      }
    }

    return jsonRes({ error: 'not_found' }, 404);
  },
};
