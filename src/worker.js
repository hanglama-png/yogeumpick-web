const EXPECTED_AUD = "922640095405-nl2m6ingvuqhhmh3oml8tdg152mphhhd.apps.googleusercontent.com";

async function verifyGoogleToken(idToken) {
  const res = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken));
  if (!res.ok) return null;
  const info = await res.json();
  if (info.aud !== EXPECTED_AUD || !info.sub) return null;
  return { sub: info.sub, email: info.email || "" };
}

function extractRecords(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    for (const k of ["plans", "items", "data", "checks", "results", "records", "list"]) {
      const v = raw[k];
      if (Array.isArray(v)) return v;
      if (v && typeof v === "object") {
        return Object.entries(v).filter(([, item]) => item && typeof item === "object").map(([key, item]) => ({ _key: key, ...item }));
      }
    }
    return Object.entries(raw).filter(([, item]) => item && typeof item === "object").map(([key, item]) => ({ _key: key, ...item }));
  }
  return [];
}

function toInt(v, d = 0) {
  if (typeof v === "number") return Math.round(v);
  if (typeof v === "string") {
    const n = parseInt(v.replace(/[^0-9]/g, ""), 10);
    return Number.isNaN(n) ? d : n;
  }
  return d;
}

function normalizePlan(p) {
  const monthly = toInt(p.monthly_price ?? p.promo_price ?? p.discount_price ?? p.monthlyFee ?? p.price ?? p.fee ?? p.monthly_fee_krw);
  const regular = toInt(p.regular_price ?? p.base_price ?? p.after_price ?? p.normal_price ?? p.standard_price ?? monthly);
  const promoMonths = toInt(p.promo_months ?? p.discount_months ?? p.promoMonths, 0);
  const name = String(p.name || p.plan_name || p.planName || p.title || p.product_name || "알뜰폰 요금제");
  const discountText = String(p.discount_type || p.promo_type || p.promotion || "");
  const isLifetime = Boolean(p.is_lifetime || discountText.includes("평생") || name.includes("평생") || (promoMonths === 0 && (regular === 0 || regular <= monthly)));
  return {
    id: String(p.id || p.plan_id || p.planId || p._key || p.slug || name),
    name,
    monthly_price: monthly,
    regular_price: regular,
    promo_months: promoMonths,
    is_lifetime: isLifetime,
    carrier: String(p.carrier || p.mvno_name || p.mvno || p.provider || p.brand || p.operator || "알뜰폰"),
    network: String(p.network || p.mno || p.telco || p.network_type || "통신망"),
    after_speed: String(p.after_speed || p.qos || p.speed_after || p.qos_speed || p.speed || p.data_after || ""),
    data_summary: String(p.data_summary || p.data_text || p.data || (p.data_gb != null ? p.data_gb + "GB" : "상세 페이지에서 데이터 확인")),
    url: String(p.url || p.apply_url || p.applyUrl || p.product_url || p.official_url || p.link || "#")
  };
}

async function fetchLivePlansFromOrigin() {
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; mvnopick-worker/1.0)" };
  const [pRes, cRes] = await Promise.all([
    fetch("https://www.mvnopick.com/plans.public.json", { headers }),
    fetch("https://www.mvnopick.com/plan-checks.json", { headers })
  ]);
  const plansRaw = pRes.ok ? await pRes.json() : [];
  const checksRaw = cRes.ok ? await cRes.json() : [];

  const items = extractRecords(plansRaw);
  const checks = extractRecords(checksRaw);
  const matchedIds = new Set();
  for (const c of checks) {
    const txt = Object.values(c).filter(v => typeof v === "string").join(" ").toLowerCase();
    if (txt.includes("product_matched")) {
      for (const k of ["_key", "plan_id", "planId", "id", "slug", "code", "key", "url", "product_url"]) {
        if (c[k]) matchedIds.add(String(c[k]));
      }
    }
  }
  let filtered = items.filter(p => {
    const txt = Object.values(p).filter(v => typeof v === "string").join(" ").toLowerCase();
    if (txt.includes("product_matched")) return true;
    for (const k of ["_key", "id", "plan_id", "planId", "slug", "code", "url", "product_url"]) {
      if (p[k] && matchedIds.has(String(p[k]))) return true;
    }
    return false;
  }).map(normalizePlan);

  if (!filtered.length && items.length) {
    filtered = items.map(normalizePlan);
  }
  return { updated_at: new Date().toISOString(), count: filtered.length, plans: filtered };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/plans-live") {
      try {
        const data = await fetchLivePlansFromOrigin();
        return Response.json(data, { headers: { "Cache-Control": "public, max-age=600" } });
      } catch (e) {
        return Response.json({ updated_at: new Date().toISOString(), count: 0, plans: [] }, { status: 200 });
      }
    }

    if (url.pathname === "/api/sync") {
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
      const user = await verifyGoogleToken(token);
      if (!user) return Response.json({ error: "로그인 인증이 만료되었습니다. 다시 로그인해 주세요." }, { status: 401 });

      if (request.method === "GET") {
        const row = await env.DB.prepare("SELECT data_json, updated_at FROM user_sync WHERE user_id = ?").bind(user.sub).first();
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
