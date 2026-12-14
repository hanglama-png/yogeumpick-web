# 요금제픽 (mvnopick.com) v8

초경량 Cloudflare Workers + D1 + GitHub Actions 기반 알뜰폰 요금제 비교 플랫폼 v8입니다.

## 주요 구성
- `src/index.js`: Cloudflare Worker (`/api/visit`, `/api/report`, `/api/sync`, `/api/alert-subscribe`, Cron `scheduled`, `/?plan=ID` 동적 OG)
- `scripts/sync_plans.py`: `plans.public.json` + `plan-checks.json` 통합 수집, 0원/5GB 오분류 방지, 500건 안전장치, Programmatic SEO 5종 + `sitemap.xml` + `rss.xml` 자동 갱신
- `public/index.html`, `public/assets/style.css`, `public/assets/app.js`: 모바일 최적화 2컬럼 히어로, 스켈레톤 UI, 12개월 실평균가/유심비 포함 총액 계산, 48개 통신사 도감, 6대 실전 가이드, 계산기 3종, D-Day & `.ics` 캘린더 알림, 쿠팡 파트너스(`AF1336520`) 자급제폰 섹션, GA4(`G-8M6QKRNV77`)

## 배포 체크리스트
1. 기존 저장소의 `public/assets/hero-phone.png`, `public/assets/guide-usim-esim.png`, `public/assets/guide-qos-speed.png`, `public/plans-live.json`, `public/carriers-meta.json`은 그대로 유지하세요.
2. `wrangler.toml`의 `database_id`에 실제 D1 ID를 입력하고 `npm run db:init` 실행
3. (선택) Resend 이메일 알림 활성화: `wrangler secret put RESEND_API_KEY`
4. (선택) Google OAuth 내 회선 동기화 활성화: `wrangler.toml`의 `GOOGLE_CLIENT_ID` 및 `public/index.html`의 `data-google-client-id` 설정
5. `npm run deploy`
