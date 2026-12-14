/**
 * 요금제픽(mvnopick.com) Cloudflare Worker v8
 * - D1 방문자 카운터 (/api/visit): KST 기준 오늘·누적 집계, 봇 필터링, 60초 Edge 캐시
 * - D1 가격 오류 제보 (/api/report)
 * - D1 내 회선 동기화 (/api/sync): Google OAuth ID Token 검증 후 sub 기준 읽기/쓰기
 * - D1 할인 종료 알림 구독 (/api/alert-subscribe) + Cron scheduled (Resend API 준비)
 * - 동적 OG 미리보기 (/?plan=ID)
 * - 정적 파일 서빙 및 404 처리
 */

const BOT_RE = /(googlebot|yeti|bingbot|slurp|duckduckbot|baiduspider|yandexbot|daum|naver|facebookexternalhit|twitterbot|kakaotalk-scrap|slackbot|discordbot|telegrambot|applebot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|crawler|spider|headless|lighthouse|pingdom|uptimerobot|bot\b)/i;

function getKstDateString(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getKstIsoString(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().replace("Z", "+09:00");
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      ...extraHeaders,
    },
  });
}

function escapeHtmlAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatWon(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "0원";
  return Math.round(num).toLocaleString("ko-KR") + "원";
}

function calcAvg12(plan) {
  const promo = Number(plan.promo_price ?? plan.price ?? 0);
  const regular = Number(plan.regular_price ?? plan.after_price ?? promo);
  const months = Number(plan.promo_months ?? plan.discount_months ?? 0);
  if (!months || months >= 12 || regular <= promo) return promo;
  return Math.round((promo * months + regular * (12 - months)) / 12);
}

async function verifyGoogleIdToken(authHeader, env) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Authorization Bearer 토큰이 필요합니다." };
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 20) {
    return { ok: false, status: 401, error: "유효하지 않은 토큰 형식입니다." };
  }
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`);
    if (!res.ok) {
      return { ok: false, status: 401, error: "Google ID 토큰 검증에 실패했습니다." };
    }
    const payload = await res.json();
    if (!payload.sub) {
      return { ok: false, status: 401, error: "토큰에 사용자 식별자(sub)가 없습니다." };
    }
    if (env.GOOGLE_CLIENT_ID && payload.aud !== env.GOOGLE_CLIENT_ID) {
      return { ok: false, status: 403, error: "허용되지 않은 OAuth 클라이언트(aud)입니다." };
    }
    const exp = Number(payload.exp || 0);
    if (exp && Date.now() / 1000 > exp) {
      return { ok: false, status: 401, error: "만료된 토큰입니다. 다시 로그인해 주세요." };
    }
    return { ok: true, sub: String(payload.sub), email: String(payload.email || "") };
  } catch (err) {
    return { ok: false, status: 500, error: "토큰 검증 중 오류가 발생했습니다." };
  }
}

async function handleVisit(request, env, ctx) {
  if (!env.DB) {
    return jsonResponse({ today: 0, total: 0, date: getKstDateString(), note: "DB not bound" });
  }
  const today = getKstDateString();
  const ua = request.headers.get("User-Agent") || "";
  const isBot = !ua || BOT_RE.test(ua);

  if (request.method === "GET") {
    const cache = caches.default;
    const cacheKey = new Request(`https://mvnopick.internal/api/visit?d=${today}`, { method: "GET" });
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    try {
      const todayRow = await env.DB.prepare("SELECT count FROM visit_stats WHERE visit_date = ?").bind(today).first();
      const totalRow = await env.DB.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM visit_stats").first();
      const resp = jsonResponse(
        { today: Number(todayRow?.count || 0), total: Number(totalRow?.total || 0), date: today },
        200,
        { "Cache-Control": "public, max-age=60, s-maxage=60" }
      );
      ctx.waitUntil(cache.put(cacheKey, resp.clone()));
      return resp;
    } catch (e) {
      return jsonResponse({ today: 0, total: 0, date: today, error: "db_error" }, 200);
    }
  }

  if (request.method === "POST") {
    try {
      if (!isBot) {
        const now = getKstIsoString();
        await env.DB.prepare(
          `INSERT INTO visit_stats (visit_date, count, updated_at)
           VALUES (?, 1, ?)
           ON CONFLICT(visit_date) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at`
        )
          .bind(today, now)
          .run();
      }
      const todayRow = await env.DB.prepare("SELECT count FROM visit_stats WHERE visit_date = ?").bind(today).first();
      const totalRow = await env.DB.prepare("SELECT COALESCE(SUM(count), 0) AS total FROM visit_stats").first();
      return jsonResponse({
        today: Number(todayRow?.count || 0),
        total: Number(totalRow?.total || 0),
        date: today,
        counted: !isBot,
      });
    } catch (e) {
      return jsonResponse({ today: 0, total: 0, date: today, error: "db_write_error" }, 500);
    }
  }
  return jsonResponse({ error: "Method not allowed" }, 405);
}

async function handleReport(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    const body = await request.json();
    const planId = String(body.plan_id || "").trim().slice(0, 120);
    const planName = String(body.plan_name || "").trim().slice(0, 200);
    const carrierName = String(body.carrier_name || "").trim().slice(0, 100);
    const reason = String(body.reason || "").trim().slice(0, 120);
    const detail = String(body.detail || "").trim().slice(0, 500);
    if (!planId || !reason) {
      return jsonResponse({ error: "요금제 ID와 신고 사유는 필수입니다." }, 400);
    }
    const now = getKstIsoString();
    const ua = (request.headers.get("User-Agent") || "").slice(0, 200);
    await env.DB.prepare(
      `INSERT INTO price_reports (plan_id, plan_name, carrier_name, reason, detail, reported_at, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(planId, planName, carrierName, reason, detail, now, ua)
      .run();
    return jsonResponse({ ok: true, reported_at: now });
  } catch (e) {
    return jsonResponse({ error: "제보 저장 중 오류가 발생했습니다." }, 500);
  }
}

async function handleSync(request, env) {
  if (!env.DB) return jsonResponse({ error: "DB가 연결되지 않았습니다." }, 503);
  const auth = await verifyGoogleIdToken(request.headers.get("Authorization"), env);
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  if (request.method === "GET") {
    try {
      const row = await env.DB.prepare("SELECT lines_json, updated_at FROM user_lines WHERE user_sub = ?")
        .bind(auth.sub)
        .first();
      return jsonResponse({
        ok: true,
        lines: row ? JSON.parse(row.lines_json) : [],
        updated_at: row?.updated_at || null,
      });
    } catch (e) {
      return jsonResponse({ error: "회선 데이터를 불러오지 못했습니다." }, 500);
    }
  }

  if (request.method === "POST" || request.method === "PUT") {
    try {
      const body = await request.json();
      const lines = Array.isArray(body.lines) ? body.lines.slice(0, 30) : null;
      if (!lines) return jsonResponse({ error: "lines 배열이 필요합니다." }, 400);
      const serialized = JSON.stringify(lines);
      if (serialized.length > 50000) {
        return jsonResponse({ error: "저장 용량 한도를 초과했습니다." }, 413);
      }
      const now = getKstIsoString();
      await env.DB.prepare(
        `INSERT INTO user_lines (user_sub, email, lines_json, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_sub) DO UPDATE SET
           email = excluded.email,
           lines_json = excluded.lines_json,
           updated_at = excluded.updated_at`
      )
        .bind(auth.sub, auth.email, serialized, now)
        .run();
      return jsonResponse({ ok: true, count: lines.length, updated_at: now });
    } catch (e) {
      return jsonResponse({ error: "회선 동기화 저장에 실패했습니다." }, 500);
    }
  }
  return jsonResponse({ error: "Method not allowed" }, 405);
}

async function handleAlertSubscribe(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  if (!env.DB) return jsonResponse({ error: "DB가 연결되지 않았습니다." }, 503);
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const planId = String(body.plan_id || "").trim().slice(0, 120);
    const planName = String(body.plan_name || "").trim().slice(0, 200);
    const carrierName = String(body.carrier_name || "").trim().slice(0, 100);
    const endDate = String(body.end_date || "").trim();
    const notifyDays = Math.min(30, Math.max(1, Number(body.notify_days_before || 7)));

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: "올바른 이메일 주소를 입력해 주세요." }, 400);
    }
    if (!planName || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return jsonResponse({ error: "요금제명과 종료일(YYYY-MM-DD)을 정확히 입력해 주세요." }, 400);
    }
    const now = getKstIsoString();
    await env.DB.prepare(
      `INSERT INTO alert_subscriptions (email, plan_id, plan_name, carrier_name, end_date, notify_days_before, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(email, plan_name, end_date) DO UPDATE SET
         notify_days_before = excluded.notify_days_before,
         sent_at = NULL`
    )
      .bind(email, planId, planName, carrierName, endDate, notifyDays, now)
      .run();
    return jsonResponse({ ok: true, message: "할인 종료 알림이 등록되었습니다.", end_date: endDate });
  } catch (e) {
    return jsonResponse({ error: "알림 구독 저장 중 오류가 발생했습니다." }, 500);
  }
}

async function handleDynamicOgIndex(request, env, planId) {
  const indexRes = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
  if (!indexRes.ok) return indexRes;

  let html = await indexRes.text();
  try {
    const plansRes = await env.ASSETS.fetch(new Request(new URL("/plans-live.json", request.url)));
    if (plansRes.ok) {
      const raw = await plansRes.json();
      const list = Array.isArray(raw) ? raw : Array.isArray(raw.plans) ? raw.plans : [];
      const found = list.find((p) => String(p.id || p.plan_id || "") === String(planId));
      if (found) {
        const carrier = found.carrier_name || found.carrier || found.mvno || "알뜰폰";
        const name = found.name || found.plan_name || "추천 요금제";
        const promo = Number(found.promo_price ?? found.price ?? 0);
        const avg12 = calcAvg12(found);
        const net = found.network || found.net || "";
        const dataLabel = found.data_label || found.data || "";
        const title = `${carrier} ${name} · 월 ${formatWon(promo)} (12개월 평균 ${formatWon(avg12)}) | 요금제픽`;
        const desc = `[${net}] ${dataLabel} · 프로모션 월 ${formatWon(promo)}, 12개월 실평균 월 ${formatWon(avg12)}. 유심비 포함 총액과 할인 종료 계산을 요금제픽에서 바로 확인하세요.`;
        const canonical = `${env.SITE_URL || "https://mvnopick.com"}/?plan=${encodeURIComponent(planId)}`;

        html = html
          .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`)
          .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`)
          .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeHtmlAttr(desc)}" />`)
          .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeHtmlAttr(canonical)}" />`)
          .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`)
          .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeHtmlAttr(desc)}" />`);
      }
    }
  } catch (_) {
    // fallback to default index.html
  }

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}

function notFoundHtml() {
  return new Response(
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>페이지를 찾을 수 없습니다 | 요금제픽</title><style>body{font-family:-apple-system,BlinkMacSystemFont,'Pretendard',sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}.box{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:36px;max-width:420px;text-align:center;box-shadow:0 10px 25px rgba(15,23,42,.06)}h1{font-size:42px;margin:0 0 8px;color:#2563eb}p{color:#475569;line-height:1.6;margin:0 0 24px}a{display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:700}</style></head><body><div class="box"><h1>404</h1><p>요청하신 페이지를 찾을 수 없습니다.<br>요금제픽 홈에서 최신 알뜰폰 요금제를 비교해 보세요.</p><a href="/">요금제픽 홈으로 이동</a></div></body></html>`,
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname, searchParams } = url;

    if (request.method === "OPTIONS" && pathname.startsWith("/api/")) {
      return jsonResponse({ ok: true }, 204);
    }

    if (pathname === "/api/visit") return handleVisit(request, env, ctx);
    if (pathname === "/api/report") return handleReport(request, env);
    if (pathname === "/api/sync") return handleSync(request, env);
    if (pathname === "/api/alert-subscribe") return handleAlertSubscribe(request, env);

    // 동적 OG 미리보기 (/?plan=ID)
    if ((pathname === "/" || pathname === "/index.html") && searchParams.has("plan")) {
      const planId = searchParams.get("plan");
      if (planId) return handleDynamicOgIndex(request, env, planId);
    }

    // 정적 자산 서빙
    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status === 404) {
      if (pathname.startsWith("/api/")) {
        return jsonResponse({ error: "API endpoint not found" }, 404);
      }
      return notFoundHtml();
    }
    return assetRes;
  },

  /**
   * Cron Trigger: 매일 KST 09:00 (UTC 00:00) 실행
   * 할인 종료일이 D-N 이내인 구독자에게 Resend API로 알림 메일 발송
   */
  async scheduled(event, env, ctx) {
    if (!env.DB || !env.RESEND_API_KEY) {
      console.log("[scheduled] DB 또는 RESEND_API_KEY 미설정으로 스킵합니다.");
      return;
    }
    const todayKst = getKstDateString();
    const nowIso = getKstIsoString();
    const { results } = await env.DB.prepare(
      `SELECT id, email, plan_name, carrier_name, end_date, notify_days_before
       FROM alert_subscriptions
       WHERE sent_at IS NULL
         AND date(end_date, '-' || notify_days_before || ' days') <= date(?)
         AND date(end_date) >= date(?)
       LIMIT 50`
    )
      .bind(todayKst, todayKst)
      .all();

    for (const row of results || []) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: env.ALERT_FROM_EMAIL || "요금제픽 알림 <alert@mvnopick.com>",
            to: [row.email],
            subject: `[요금제픽] ${row.carrier_name || "알뜰폰"} '${row.plan_name}' 할인 종료가 다가옵니다 (${row.end_date})`,
            html: `<div style="font-family:sans-serif;line-height:1.6;color:#111827">
              <h2 style="color:#2563eb">할인 종료 알림 안내</h2>
              <p>등록하신 <strong>${escapeHtmlAttr(row.carrier_name || "")} ${escapeHtmlAttr(row.plan_name)}</strong> 요금제의 할인 종료 예정일은 <strong>${escapeHtmlAttr(row.end_date)}</strong>입니다.</p>
              <p>할인 종료 전 새로운 알뜰폰 프로모션 요금제로 갈아타시면 통신비를 계속 절약할 수 있습니다.</p>
              <p><a href="${env.SITE_URL || "https://mvnopick.com"}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">요금제픽에서 최저가 비교하기</a></p>
            </div>`,
          }),
        });
        if (res.ok) {
          await env.DB.prepare("UPDATE alert_subscriptions SET sent_at = ? WHERE id = ?")
            .bind(nowIso, row.id)
            .run();
        }
      } catch (err) {
        console.error("[scheduled] send error:", row.id, err);
      }
    }
  },
};
