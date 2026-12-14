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

function toIntOrNull(v) {
  if (v === null || v === undefined || typeof v === "boolean") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
  if (typeof v === "string") {
    const s = v.replace(/[^0-9]/g, "");
    return s ? parseInt(s, 10) : null;
  }
  return null;
}

function toFloatOrNull(v) {
  if (v === null || v === undefined || typeof v === "boolean") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const m = v.match(/[0-9]+(?:\.[0-9]+)?/);
    return m ? parseFloat(m[0]) : null;
  }
  return null;
}

function fmtNum(v) {
  if (v === null || v === undefined) return "";
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function normalizePlan(p) {
  const monthly = toIntOrNull(p.monthly_display_fee_won ?? p.monthly_price ?? p.promo_price ?? p.discount_price ?? p.monthlyFee ?? p.price ?? p.fee ?? p.monthly_fee_krw);
  let regular = toIntOrNull(p.after_discount_fee_won ?? p.regular_price ?? p.base_price ?? p.after_price ?? p.normal_price ?? p.standard_price);
  if (regular === null && monthly !== null) regular = monthly;
  const promoMonths = toIntOrNull(p.discount_months ?? p.promo_months ?? p.promoMonths) || 0;
  const name = String(p.name || p.plan_name || p.planName || p.title || p.product_name || "알뜰폰 요금제").trim();
  const discountText = String(p.discount_type || p.promo_type || p.promotion || "");
  const isLifetime = Boolean(
    p.is_lifetime ||
    discountText.toUpperCase().includes("LIFETIME") ||
    discountText.includes("평생") ||
    name.includes("평생") ||
    (promoMonths === 0 && (regular === null || (monthly !== null && regular <= monthly)))
  );
  const rawMno = String(p.mno || p.network || p.telco || p.network_type || "통신망").trim();
  const upMno = rawMno.toUpperCase().replace(/\s+/g, "");
  const network = upMno.includes("SK") ? "SKT" : upMno.includes("KT") ? "KT" : (upMno.includes("LG") || upMno.includes("U+")) ? "LGU+" : rawMno;

  const qosKbps = toIntOrNull(p.qos_kbps) || 0;
  let afterSpeed = "";
  if (qosKbps >= 1000) {
    const mbps = qosKbps / 1000;
    afterSpeed = (Number.isInteger(mbps) ? mbps : mbps.toFixed(1)) + "Mbps";
  } else if (qosKbps > 0) {
    afterSpeed = qosKbps + "kbps";
  } else {
    afterSpeed = String(p.after_speed || p.qos || p.speed_after || "");
  }

  const dataGb = toFloatOrNull(p.data_gb) ?? (toFloatOrNull(p.data_mb) ? Math.round((toFloatOrNull(p.data_mb) / 1024) * 100) / 100 : 0);
  const dailyGb = toFloatOrNull(p.daily_data_gb) || 0;
  let dataSummary = "데이터 상세 확인";
  if (dataGb > 0 && dailyGb > 0) dataSummary = `월 ${fmtNum(dataGb)}GB + 매일 ${fmtNum(dailyGb)}GB`;
  else if (dailyGb > 0) dataSummary = `매일 ${fmtNum(dailyGb)}GB`;
  else if (dataGb > 0) dataSummary = `월 ${fmtNum(dataGb)}GB`;
  else if (p.data_mb > 0) dataSummary = `월 ${fmtNum(p.data_mb)}MB`;
  else if (p.data_summary || p.data) dataSummary = String(p.data_summary || p.data);

  const voiceText = p.voice_unlimited ? "통화 기본제공" : (toIntOrNull(p.voice_minutes) ? `통화 ${toIntOrNull(p.voice_minutes)}분` : "");
  const smsText = p.sms_unlimited ? "문자 기본제공" : (toIntOrNull(p.sms_count) ? `문자 ${toIntOrNull(p.sms_count)}건` : "");
  let generation = String(p.generation || "").trim().toUpperCase();
  if (!generation) generation = /(?:^|[^0-9])5G(?!B)/i.test(name) ? "5G" : (name.toUpperCase().includes("LTE") ? "LTE" : "");

  return {
    id: String(p.id || p.plan_id || p.planId || p._key || p.slug || name),
    name,
    monthly_price: monthly,
    regular_price: regular,
    promo_months: promoMonths,
    is_lifetime: isLifetime,
    carrier: String(p.brand || p.carrier || p.mvno_name || p.mvno || p.provider || p.operator || "알뜰폰").trim(),
    network,
    generation,
    qos_kbps: qosKbps,
    after_speed: afterSpeed,
    data_gb: dataGb || 0,
    daily_gb: dailyGb || 0,
    data_summary: dataSummary,
    voice_text: voiceText,
    sms_text: smsText,
    observed_date: String(p.observed_at_kst || p.observed_at_utc || "").slice(0, 10),
    url: String(p.official_url || p.url || p.apply_url || p.applyUrl || p.product_url || p.link || "#")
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
  }).map(normalizePlan).filter(p => p.monthly_price !== null);
  if (!filtered.length && items.length) filtered = items.map(normalizePlan).filter(p => p.monthly_price !== null);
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
      if (!user) return Response.json({ error: "로그인 인증이 만료되었습니다." }, { status: 401 });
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
             email = excluded.email, data_json = excluded.data_json, updated_at = excluded.updated_at`
        ).bind(user.sub, user.email, payload, now).run();
        return Response.json({ ok: true, updated_at: now });
      }
      return Response.json({ error: "지원하지 않는 요청입니다." }, { status: 405 });
    }
    return env.ASSETS.fetch(request);
  }
};
