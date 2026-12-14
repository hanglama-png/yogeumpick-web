export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1) Cloudflare D1 기반 방문자 카운터 API (KST 기준 오늘 / 누적)
    if (url.pathname === "/api/visit") {
      try {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS visit_stats (
            stat_date TEXT PRIMARY KEY,
            count INTEGER NOT NULL DEFAULT 0
          )`
        ).run();

        const kstDate = new Date(Date.now() + 9 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);

        if (request.method === "POST") {
          await env.DB.prepare(
            `INSERT INTO visit_stats (stat_date, count) VALUES (?, 1)
             ON CONFLICT(stat_date) DO UPDATE SET count = count + 1`
          )
            .bind(kstDate)
            .run();
        }

        const row = await env.DB.prepare(
          `SELECT
            COALESCE((SELECT count FROM visit_stats WHERE stat_date = ?), 0) AS today,
            COALESCE((SELECT SUM(count) FROM visit_stats), 0) AS total`
        )
          .bind(kstDate)
          .first();

        return Response.json(
          { today: row?.today ?? 0, total: row?.total ?? 0, date: kstDate },
          { headers: { "Cache-Control": "no-store" } }
        );
      } catch (err) {
        return Response.json(
          { today: 0, total: 0, error: "visit_unavailable" },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // 2) 내 회선 D1 동기화 API
    if (url.pathname === "/api/sync") {
      try {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS user_lines (
            user_id TEXT PRIMARY KEY,
            payload TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )`
        ).run();

        const userId = url.searchParams.get("user_id") || "guest";

        if (request.method === "GET") {
          const row = await env.DB.prepare(
            "SELECT payload, updated_at FROM user_lines WHERE user_id = ?"
          )
            .bind(userId)
            .first();
          return Response.json({
            lines: row ? JSON.parse(row.payload) : [],
            updated_at: row?.updated_at || null,
          });
        }

        if (request.method === "POST") {
          const body = await request.json();
          const payload = JSON.stringify(body.lines || []);
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO user_lines (user_id, payload, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`
          )
            .bind(userId, payload, now)
            .run();
          return Response.json({ ok: true, updated_at: now });
        }
      } catch (err) {
        return Response.json(
          { ok: false, error: "sync_failed" },
          { status: 500 }
        );
      }
    }

    // 3) 정적 파일 서빙
    return env.ASSETS.fetch(request);
  },
};
