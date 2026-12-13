const EXPECTED_AUD = "922640095405-nl2m6ingvuqhhmh3oml8tdg152mphhhd.apps.googleusercontent.com";

async function verifyGoogleToken(idToken) {
  const res = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken));
  if (!res.ok) return null;
  const info = await res.json();
  if (info.aud !== EXPECTED_AUD || !info.sub) return null;
  return { sub: info.sub, email: info.email || "" };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/sync") {
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token) {
        return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
      }
      const user = await verifyGoogleToken(token);
      if (!user) {
        return Response.json({ error: "로그인 인증이 만료되었습니다. 다시 로그인해 주세요." }, { status: 401 });
      }

      if (request.method === "GET") {
        const row = await env.DB.prepare(
          "SELECT data_json, updated_at FROM user_sync WHERE user_id = ?"
        ).bind(user.sub).first();
        return Response.json({
          email: user.email,
          data: row ? JSON.parse(row.data_json || "{}") : { lines: [], favorites: [] },
          updated_at: row ? row.updated_at : null
        });
      }

      if (request.method === "POST") {
        const body = await request.json();
        const payload = JSON.stringify({
          lines: Array.isArray(body.lines) ? body.lines : [],
          favorites: Array.isArray(body.favorites) ? body.favorites : []
        });
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO user_sync (user_id, email, data_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             email = excluded.email,
             data_json = excluded.data_json,
             updated_at = excluded.updated_at`
        ).bind(user.sub, user.email, payload, now).run();
        return Response.json({ ok: true, updated_at: now });
      }

      return Response.json({ error: "지원하지 않는 요청입니다." }, { status: 405 });
    }

    return env.ASSETS.fetch(request);
  }
};
