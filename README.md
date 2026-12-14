# 요금제픽 v7

ZIP 루트가 프로젝트 루트입니다. 새 디렉터리에서 확인하고 기존 프로젝트와 병합하세요. 기존 저장소 a6b54d32013a145fd5b889d99d88b5b446ee6602의 Google 인증, user_sync 계약, 회선 및 찜 로컬 키와 통신사 메타데이터를 사용합니다. 기존 블로그 등 별도 페이지나 다른 워크플로는 이 ZIP의 범위 밖입니다. 병합 시 기존 자동 수집 작업과 중복 실행되지 않게 확인하세요.

## 로컬 확인 및 배포
Node 24와 Python 3.10 이상 사용. 파일 직접 열기 대신 프로젝트 루트에서 실행합니다.

    npm ci
    npm test
    python3 -B scripts/test_sync.py
    npx wrangler d1 execute yogeumpick-db --local --file schema.sql
    npm run dev

운영 반영은 별도입니다. 계정과 도메인 매핑을 확인하고 기존 DB 백업 후 아래 순서로 진행합니다. schema.sql은 기존 테이블을 삭제하지 않습니다.

    npx wrangler login
    npx wrangler d1 execute yogeumpick-db --remote --file schema.sql
    npm run deploy

- Worker 이름, DB 식별자와 ASSETS 바인딩은 기존 값입니다. 딥링크 응답을 위해 / 및 /api/*에 run_worker_first를 지정했습니다. 도메인은 기존 Cloudflare 연결을 사용합니다.
- www.mvnopick.com은 수집 원본입니다. 해당 호스트까지 v7로 교체할 경우 원본 두 JSON을 계속 제공할 별도 경로를 먼저 준비하고 GitHub Actions 변수 SOURCE_BASE에 해당 디렉터리 URL을 넣으세요. 원본 자체가 갱신되지 않으면 새 가격이 생기지 않습니다.
- Google OAuth 승인 JavaScript 원본에 실제 서비스 도메인이 등록되어 있어야 합니다. 로그인 후 불러오기와 계정 저장은 수동입니다. 공용 기기에서는 로그아웃 후 로컬 데이터도 삭제하세요.
- public/config.js의 kakaoKey에 등록된 웹 도메인용 JavaScript 키를 넣습니다. 미설정 시 시스템 공유 또는 복사를 제공합니다. coupang 객체에는 갤럭시 S, 아이폰, 갤럭시 A, 갤럭시 Z를 키로 각각 발급받은 제휴 URL을 입력합니다. 비어 있으면 일반 검색이며 수익 추적이 없습니다. 비밀키를 공개 파일에 넣지 마세요.
- GA4는 G-8M6QKRNV77로 연결했습니다. 운영 전 개인정보 고지와 동의 설정, 가격 제보 API 요청량 제한을 확인하세요. 방문 수는 KST 일별 쿠키 기반 추정치입니다. 쿠키 삭제·다른 기기·봇에 따라 차이가 납니다. 제보는 reports_v7에서 검토하며 가격을 직접 수정하지 않습니다.
- 캘린더는 종료일 한국시간 오전 9시 일정과 7일 전 VALARM입니다. 구글 캘린더의 가져오기 또는 iPhone 캘린더에서 열고 알림을 확인하세요. 가져오기 앱의 정책에 따라 알림이 바뀔 수 있습니다.

## 데이터
기본 원본은 https://www.mvnopick.com/plans.public.json 및 https://www.mvnopick.com/plan-checks.json 입니다. python3 scripts/sync_plans.py 로 다시 수집합니다. python3 scripts/sync_plans.py --logos 는 누락 로고만 복구합니다. 표준 라이브러리만 사용합니다. GitHub 기본 브랜치에서 Actions의 Sync plans 수동 실행 또는 매일 한국시간 09:17, 21:17 예약 실행을 지원합니다. contents 쓰기 권한과 브랜치 정책 확인이 필요합니다. 자동 배포는 기본 꺼짐입니다. 필요한 경우 DEPLOY_V7 변수를 true로 지정하고 CLOUDFLARE_API_TOKEN 및 CLOUDFLARE_ACCOUNT_ID를 Actions Secrets에 등록하세요.

포함본은 3,077건 중 35개 브랜드의 상품이고 도감은 48개입니다. 표시요금이 있는 2,462건 중 상품 일치 1,878건입니다. 가격 관측은 2026-10-31부터 2026-12-01까지입니다. 마지막 원문 대조가 가격 관측일을 덮어쓰지 않습니다. 원본은 청구액과 가입 가능 여부를 보증하지 않고 일부 계산·추천 플래그가 꺼져 있습니다. v7은 요청에 따라 별도의 비교 시나리오를 계산합니다. 추천은 상품 일치와 월 7GB 이상, 12개월 계산 가능, 10원 제외 조건입니다. 0원도 별도 검증 전까지 미확인으로 보류합니다. 세대는 용량과 혼동될 수 있으면 보수적으로 미확인 처리합니다. 통신망, 전화번호 및 자회사 표기는 기존 저장소 기준이며 각 사에 개별 재확인하지 않았습니다.

## 인수 시험
/?plan=eyesmobile-42 를 열어 카드와 HTML의 og:title을 확인합니다. 같은 브라우저에서 새로고침해 방문 수 중복 여부를 확인하고 로컬에서 가격 제보, 회선 추가, ICS 내보내기를 시험합니다. 실제 Google 로그인·카카오 전송·GA4 수신·제휴 전환·원격 D1·예약 실행은 운영 설정 후 확인할 항목입니다.
