# 요금제픽 (`yogeumpick-web`) — 독립 프런트엔드 & 자동 게시 파이프라인

`https://mvnopick.com`을 ChatGPT Sites 종속 구조에서 분리하여 **Cloudflare Pages(무료) + GitHub Actions(무료)**로 독립 운영하기 위한 완성 패키지입니다.

## 주요 개선 사항
- **표준 도메인 통일 (`https://mvnopick.com`)**: 모든 페이지 `<link rel="canonical">`을 비-`www`로 고정하고, `public/_redirects`에 `www.mvnopick.com -> mvnopick.com` 301 영구 리디렉션을 포함했습니다.
- **초경량 정적 구조**: 기존 88KB 단일 HTML + 12개 CSS + 40개 JS를 **단일 CSS(`styles.css`) + 단일 JS(`app.js`) + 9개 정적 HTML 페이지**로 전면 재설계했습니다.
- **자동 업데이트 락 해소**: `scripts/build-live-plans.mjs`가 접속 오류 통신사만 자동 격리하고, 공식 일치 요금제만 `public/data/plans-live.json`으로 빌드해 하루 4회(09:17, 13:17, 17:17, 21:17 KST) 자동 커밋합니다.
- **데이터 원칙 준수**: `rewards_deducted: false`(사은품 미차감) 및 B2C 전용 원칙을 코드 레벨에서 강제합니다.
- **로그인 없는 경량 1차 오픈**: 찜하기·내 회선 관리는 브라우저 `localStorage` + JSON 백업/복원으로 서버 비용과 장애 포인트 0원으로 동작합니다.

## 5분 배포 순서 (기존 사이트 무손상 병행 오픈)

### 2단계: GitHub 새 저장소 생성 및 업로드
1. GitHub에서 새 저장소(예: `yogeumpick-web`)를 생성합니다.
2. 이 압축 파일의 모든 내용을 저장소 루트에 업로드(또는 `git push`)합니다.
3. GitHub 저장소 **Settings → Actions → General → Workflow permissions**에서 **Read and write permissions**를 선택하고 저장합니다.

### 3단계: Cloudflare Pages 연결 (임시 주소로 먼저 검증)
1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Connect to Git**에서 `yogeumpick-web` 저장소를 선택합니다.
2. 빌드 설정:
   - **Framework preset**: `None`
   - **Build command**: *(비워둠 — 정적 파일 직접 배포)*
   - **Build output directory**: `public`
3. 배포가 끝나면 발급되는 임시 주소(`https://yogeumpick-web.pages.dev`)에서 요금제 비교·계산기·통신사별 현황·가이드를 직접 확인합니다.

### 4단계: 자동 업데이트 동작 확인
1. GitHub 저장소 **Actions → Sync Live MVNO Plans → Run workflow**를 눌러 수동 실행 테스트를 진행합니다.
2. 새 수집 소스 URL(`yogeumpick-research` raw URL 등)로 바꾸고 싶다면 저장소 **Settings → Secrets and variables → Actions → Variables**에 `PLANS_SOURCE_URL`, `CHECKS_SOURCE_URL`을 등록하면 됩니다.

### 5단계: 기존 사이트에서 `mvnopick.com` 도메인 전환 (검증 완료 후)
1. 임시 주소(`*.pages.dev`)가 만족스러울 때 Cloudflare Pages 프로젝트 → **Custom domains**에서 `mvnopick.com`과 `www.mvnopick.com`을 연결합니다.
2. Cloudflare DNS에서 기존 ChatGPT Sites CNAME/A 레코드를 새 Pages 대상으로 전환합니다.
3. Search Console(`mvnopick.com`)에서 `https://mvnopick.com/sitemap.xml`을 제출하고, 며칠간 색인 증가를 확인한 뒤 애드센스 재심사를 신청합니다.

## 로컬 테스트 명령어
```bash
node scripts/build-live-plans.mjs
node scripts/validate-site.mjs
```
