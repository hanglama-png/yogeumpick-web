#!/usr/bin/env python3
"""
요금제픽(mvnopick.com) 데이터 동기화 + 검증 + Programmatic SEO 자동 생성 스크립트 v8
- plans.public.json + plan-checks.json 통합 수집
- 0원 버그 / 5GB vs 5G 오분류 방지
- collected_at(실제 가격 수집일) vs synced_at(파일 동기화일) 분리 저장
- plan-checks.json 기반 '최근 공식 확인 완료' 배지 매핑 및 404/판매종료 의심 상품 기본 숨김
- 안전장치: 유효 요금제 500건 미만 시 기존 public/plans-live.json 덮어쓰기 중단
- Programmatic SEO: skt-plans.html, kt-plans.html, lgu-plans.html, guide-usim.html, guide-roaming.html, sitemap.xml, rss.xml 자동 갱신
"""

import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone, timedelta
from html import escape

PLANS_URL = os.environ.get("PLANS_SOURCE_URL", "https://www.mvnopick.com/plans.public.json")
CHECKS_URL = os.environ.get("CHECKS_SOURCE_URL", "https://www.mvnopick.com/plan-checks.json")
OUT_PLANS_PATH = "public/plans-live.json"
MIN_VALID_PLANS = int(os.environ.get("MIN_VALID_PLANS", "500"))
SITE_URL = "https://mvnopick.com"
GA4_ID = "G-8M6QKRNV77"
KST = timezone(timedelta(hours=9))


def fetch_json(url, timeout=30):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "YogeumpickSyncBot/8.0 (+https://mvnopick.com)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw)


def parse_int(val, default=0):
    if val is None or isinstance(val, bool):
        return default
    if isinstance(val, (int, float)):
        return int(round(val))
    s = re.sub(r"[^0-9.-]", "", str(val))
    try:
        return int(round(float(s))) if s else default
    except ValueError:
        return default


def parse_float(val, default=0.0):
    if val is None or isinstance(val, bool):
        return default
    if isinstance(val, (int, float)):
        return float(val)
    s = re.sub(r"[^0-9.-]", "", str(val))
    try:
        return float(s) if s else default
    except ValueError:
        return default


def normalize_network(raw_net, text=""):
    s = f"{raw_net or ''} {text}".upper()
    if "LGU" in s or "LG U" in s or "LG+" in s or "U+" in s:
        return "LGU+"
    if "KT" in s:
        return "KT"
    if "SKT" in s or "SK " in s or s.strip() == "SK":
        return "SKT"
    return "기타"


def detect_tech_generation(plan):
    """5GB(데이터 용량)를 5G(통신 세대)로 오분류하는 버그를 원천 차단"""
    explicit = str(plan.get("generation") or plan.get("tech") or plan.get("net_type") or "").upper().strip()
    if explicit in ("5G", "NR"):
        return "5G"
    if explicit in ("LTE", "4G"):
        return "LTE"

    name = str(plan.get("name") or plan.get("plan_name") or "")
    # 5GB, 15GB, 5.5GB 등 용량 표기를 제거한 뒤 5G 토큰 검사
    cleaned = re.sub(r"\d+(?:\.\d+)?\s*(?:GB|MB|TB)", " ", name, flags=re.IGNORECASE)
    if re.search(r"(?<![0-9A-Za-z])5G(?![0-9A-Za-z])", cleaned, flags=re.IGNORECASE):
        return "5G"
    return "LTE"


def parse_data_gb(plan):
    for key in ("data_gb", "base_data_gb", "monthly_data_gb"):
        if plan.get(key) is not None:
            v = parse_float(plan.get(key), -1)
            if v >= 0:
                return v
    text = str(plan.get("data_label") or plan.get("data") or plan.get("name") or "")
    m_gb = re.search(r"(\d+(?:\.\d+)?)\s*GB", text, re.IGNORECASE)
    if m_gb:
        return float(m_gb.group(1))
    m_mb = re.search(r"(\d+(?:\.\d+)?)\s*MB", text, re.IGNORECASE)
    if m_mb:
        return round(float(m_mb.group(1)) / 1024.0, 2)
    return 0.0


def detect_daily_refill(plan):
    if plan.get("daily_data_gb") and parse_float(plan.get("daily_data_gb"), 0) > 0:
        return True
    text = f"{plan.get('data_label', '')} {plan.get('data', '')} {plan.get('name', '')}"
    return bool(re.search(r"(일\s*\d+(?:\.\d+)?\s*GB|매일\s*\d|/\s*일)", text, re.IGNORECASE))


def calc_avg12(promo_price, regular_price, promo_months):
    if promo_months <= 0 or promo_months >= 12 or regular_price <= promo_price:
        return promo_price
    return int(round((promo_price * promo_months + regular_price * (12 - promo_months)) / 12.0))


def build_check_map(checks_raw):
    cmap = {}
    items = []
    if isinstance(checks_raw, list):
        items = checks_raw
    elif isinstance(checks_raw, dict):
        if isinstance(checks_raw.get("checks"), list):
            items = checks_raw["checks"]
        elif isinstance(checks_raw.get("items"), list):
            items = checks_raw["items"]
        else:
            for k, v in checks_raw.items():
                if isinstance(v, dict):
                    v = dict(v)
                    v.setdefault("id", k)
                    items.append(v)
    for it in items:
        pid = str(it.get("plan_id") or it.get("id") or it.get("url") or "").strip()
        if pid:
            cmap[pid] = it
    return cmap


def is_dead_or_closed(check_info):
    if not check_info:
        return False
    status = parse_int(check_info.get("http_status") or check_info.get("status_code"), 200)
    state = str(check_info.get("status") or check_info.get("state") or "").lower()
    if status in (404, 410):
        return True
    if any(k in state for k in ("404", "closed", "ended", "soldout", "discontinued", "판매종료", "삭제", "dead")):
        return True
    if check_info.get("is_active") is False or check_info.get("available") is False:
        return True
    return False


def is_officially_verified(check_info):
    if not check_info or is_dead_or_closed(check_info):
        return False
    status = parse_int(check_info.get("http_status") or check_info.get("status_code"), 0)
    state = str(check_info.get("status") or check_info.get("state") or "").lower()
    if status == 200 or state in ("ok", "verified", "active", "valid"):
        return True
    return bool(check_info.get("verified") or check_info.get("checked_at"))


def normalize_plans(plans_raw, checks_raw):
    raw_list = plans_raw if isinstance(plans_raw, list) else plans_raw.get("plans") or plans_raw.get("items") or []
    collected_at = (
        (plans_raw.get("collected_at") or plans_raw.get("updated_at") or plans_raw.get("generated_at"))
        if isinstance(plans_raw, dict)
        else None
    )
    now_kst = datetime.now(KST).isoformat(timespec="seconds")
    if not collected_at:
        collected_at = now_kst

    check_map = build_check_map(checks_raw)
    valid_plans = []
    hidden_dead = 0
    dropped_zero = 0

    for idx, p in enumerate(raw_list):
        if not isinstance(p, dict):
            continue
        pid = str(p.get("id") or p.get("plan_id") or f"plan-{idx+1}").strip()
        name = str(p.get("name") or p.get("plan_name") or "").strip()
        if not name:
            continue

        promo_price = parse_int(p.get("promo_price") if p.get("promo_price") is not None else p.get("price"), -1)
        regular_price = parse_int(
            p.get("regular_price")
            if p.get("regular_price") is not None
            else (p.get("after_price") if p.get("after_price") is not None else promo_price),
            promo_price,
        )
        promo_months = parse_int(p.get("promo_months") or p.get("discount_months"), 0)

        # 0원 버그 방지: 프로모션가와 정상가가 모두 0원 이하이면 비정상 데이터로 제외
        # (프로모션가만 0원이고 정상가가 유효한 단기 0원 프로모션은 허용하되 플래그 표시)
        if promo_price < 0 or (promo_price == 0 and regular_price <= 0):
            dropped_zero += 1
            continue
        if regular_price <= 0:
            regular_price = promo_price

        url = str(p.get("url") or p.get("official_url") or p.get("link") or "").strip()
        check_info = check_map.get(pid) or (check_map.get(url) if url else None)
        dead = is_dead_or_closed(check_info)
        if dead:
            hidden_dead += 1
            continue

        verified = is_officially_verified(check_info)
        checked_at = (check_info or {}).get("checked_at") or (check_info or {}).get("verified_at") or ""

        net = normalize_network(p.get("network") or p.get("net") or p.get("mno"), name)
        gen = detect_tech_generation(p)
        data_gb = parse_data_gb(p)
        daily_refill = detect_daily_refill(p)
        avg12 = calc_avg12(promo_price, regular_price, promo_months)

        logo = str(p.get("carrier_logo") or p.get("logo") or "").strip()
        if logo.startswith("/assets/carriers/"):
            logo = "https://www.mvnopick.com" + logo

        valid_plans.append({
            "id": pid,
            "carrier_id": str(p.get("carrier_id") or p.get("mvno_id") or "").strip(),
            "carrier_name": str(p.get("carrier_name") or p.get("carrier") or p.get("mvno") or "알뜰폰").strip(),
            "carrier_logo": logo,
            "is_subsidiary": bool(p.get("is_subsidiary")),
            "network": net,
            "generation": gen,
            "name": name,
            "data_gb": data_gb,
            "data_label": str(p.get("data_label") or p.get("data") or (f"{data_gb:g}GB" if data_gb else "데이터 확인")).strip(),
            "data_type": "daily" if daily_refill else "monthly",
            "qos": str(p.get("qos") or p.get("qos_speed") or "").strip(),
            "voice": str(p.get("voice") or p.get("call") or "기본제공").strip(),
            "sms": str(p.get("sms") or p.get("message") or "기본제공").strip(),
            "extra_voice": str(p.get("extra_voice") or p.get("add_call") or "").strip(),
            "tethering": str(p.get("tethering") or "").strip(),
            "promo_price": promo_price,
            "regular_price": regular_price,
            "promo_months": promo_months,
            "avg_12m": avg12,
            "esim_supported": bool(p.get("esim_supported") or p.get("esim")),
            "url": url,
            "official_verified": verified,
            "checked_at": checked_at,
            "collected_at": str(p.get("collected_at") or collected_at),
        })

    return {
        "schema_version": "8.0",
        "collected_at": collected_at,
        "synced_at": now_kst,
        "total_count": len(valid_plans),
        "stats": {
            "hidden_dead": hidden_dead,
            "dropped_zero_bug": dropped_zero,
            "verified_count": sum(1 for x in valid_plans if x["official_verified"]),
        },
        "plans": valid_plans,
    }


def render_seo_page(filename, title, desc, h1, subtitle, body_html, updated_date):
    canonical = f"{SITE_URL}/{filename}"
    return f"""<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>{escape(title)}</title>
  <meta name="description" content="{escape(desc)}" />
  <link rel="canonical" href="{escape(canonical)}" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="{escape(title)}" />
  <meta property="og:description" content="{escape(desc)}" />
  <meta property="og:url" content="{escape(canonical)}" />
  <meta property="og:site_name" content="요금제픽" />
  <meta name="naver-site-verification" content="NAVER_VERIFICATION_CODE" />
  <script async src="https://www.googletagmanager.com/gtag/js?id={GA4_ID}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag('js',new Date());gtag('config','{GA4_ID}');</script>
  <link rel="stylesheet" href="/assets/style.css" />
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/"><strong>요금제픽</strong><span class="badge-v">MVNO PICK</span></a>
      <nav class="top-nav">
        <a href="/">전체 요금제</a>
        <a href="/skt-plans.html">SKT망</a>
        <a href="/kt-plans.html">KT망</a>
        <a href="/lgu-plans.html">LGU+망</a>
        <a href="/guide-usim.html">유심·개통</a>
        <a href="/guide-roaming.html">해외로밍</a>
      </nav>
    </div>
  </header>
  <main class="container seo-page">
    <div class="seo-hero">
      <span class="pill">최종 갱신: {escape(updated_date)}</span>
      <h1>{escape(h1)}</h1>
      <p>{escape(subtitle)}</p>
      <a class="btn btn-primary" href="/">실시간 전체 요금제 비교하러 가기 →</a>
    </div>
    {body_html}
  </main>
  <footer class="site-footer">
    <div class="container footer-inner">
      <p>© 2026 요금제픽 (mvnopick.com) · 알뜰폰 요금제 비교·계산 플랫폼</p>
      <div class="footer-links">
        <a href="/privacy.html">개인정보처리방침</a>
        <a href="/terms.html">이용약관</a>
        <a href="/sitemap.xml">사이트맵</a>
      </div>
    </div>
  </footer>
</body>
</html>
"""


def build_network_table(plans, net_code):
    filtered = [p for p in plans if p["network"] == net_code and p["data_gb"] >= 7 and p["promo_price"] > 100]
    filtered.sort(key=lambda x: (x["avg_12m"], x["promo_price"]))
    top = filtered[:15]
    if not top:
        return "<p class='muted'>최신 요금제 데이터를 불러오는 중입니다. 메인 페이지에서 실시간 비교를 확인해 주세요.</p>"
    rows = []
    for p in top:
        rows.append(
            f"<tr><td>{escape(p['carrier_name'])}</td>"
            f"<td><a href='/?plan={escape(p['id'])}'>{escape(p['name'])}</a></td>"
            f"<td>{escape(p['data_label'])}</td>"
            f"<td><strong>{p['promo_price']:,}원</strong></td>"
            f"<td>{p['avg_12m']:,}원</td></tr>"
        )
    return (
        "<div class='table-wrap'><table class='data-table'>"
        "<thead><tr><th>통신사</th><th>요금제명</th><th>데이터</th><th>월 프로모션가</th><th>12개월 실평균가</th></tr></thead>"
        f"<tbody>{''.join(rows)}</tbody></table></div>"
    )


def generate_seo_assets(payload):
    plans = payload["plans"]
    updated_date = payload["synced_at"][:10]
    pub_date_rfc = datetime.now(KST).strftime("%a, %d %b %Y %H:%M:%S +0900")

    net_specs = [
        ("skt-plans.html", "SKT", "SKT망 알뜰폰 요금제 12개월 최저가 비교 | 요금제픽",
         "SK텔링크(세븐모바일), 티플러스, 프리티 등 SKT망 알뜰폰 7GB+ 요금제의 프로모션가와 12개월 실평균가를 비교합니다.",
         "SKT망 알뜰폰 추천 요금제 TOP 15",
         "지하철·실내 통화 품질과 안정적인 LTE/5G 커버리지를 선호하는 분들을 위한 SKT망 7GB 이상 실속 요금제 모음입니다."),
        ("kt-plans.html", "KT", "KT망 알뜰폰 요금제 12개월 최저가 비교 | 요금제픽",
         "KT엠모바일, 스카이라이프, 모빙 등 KT망 알뜰폰 7GB+ 요금제의 프로모션가와 12개월 실평균가를 한눈에 비교합니다.",
         "KT망 알뜰폰 추천 요금제 TOP 15",
         "KT엠모바일·스카이라이프 등 자회사 강점과 넉넉한 데이터 리필 프로모션이 돋보이는 KT망 인기 요금제입니다."),
        ("lgu-plans.html", "LGU+", "LGU+망 알뜰폰 요금제 12개월 최저가 비교 | 요금제픽",
         "유모바일, 헬로모바일, 리브모바일 등 LGU+망 알뜰폰 7GB+ 요금제의 프로모션가와 12개월 실평균가를 비교합니다.",
         "LGU+망 알뜰폰 추천 요금제 TOP 15",
         "공격적인 단기 프로모션과 사은품, eSIM 지원이 가장 활발한 LGU+망 알뜰폰 7GB 이상 추천 요금제입니다."),
    ]

    for fname, net_code, title, desc, h1, sub in net_specs:
        body = (
            f"<section class='card'><h2>{net_code}망 7GB+ 12개월 실평균가 TOP 15</h2>"
            + build_network_table(plans, net_code)
            + f"<p style='margin-top:16px'><a class='btn btn-outline' href='/?net={net_code}'>{net_code}망 전체 필터로 바로 보기 →</a></p></section>"
        )
        with open(os.path.join("public", fname), "w", encoding="utf-8") as f:
            f.write(render_seo_page(fname, title, desc, h1, sub, body, updated_date))

    # guide-usim.html & guide-roaming.html 갱신
    usim_body = """
    <section class="card">
      <h2>유심 5종 비교 및 재사용·셀프개통 핵심 요약</h2>
      <img src="/assets/guide-usim-esim.png" alt="유심과 eSIM 비교 가이드" class="guide-img" loading="lazy" />
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>유심 종류</th><th>가격대</th><th>NFC 교통카드</th><th>주요 특징</th></tr></thead>
        <tbody>
          <tr><td>일반 유심</td><td>4,400~6,600원</td><td>미지원</td><td>가장 저렴하며 통신·데이터 기능 동일</td></tr>
          <tr><td>NFC 유심</td><td>7,700~8,800원</td><td>지원</td><td>삼성페이 교통카드·모바일 티머니 필수</td></tr>
          <tr><td>원칩(모두의 유심)</td><td>8,800원</td><td>지원</td><td>LGU+망 다수 알뜰폰 공용 편의점 구매</td></tr>
          <tr><td>바로유심</td><td>8,800원</td><td>지원</td><td>KT망 알뜰폰 공용 편의점 즉시 구매</td></tr>
          <tr><td>eSIM</td><td>2,750원</td><td>단말 종속</td><td>배송 대기 없이 QR 스캔으로 5분 개통</td></tr>
        </tbody>
      </table></div>
      <h3>셀프개통 4단계</h3>
      <ol>
        <li>편의점·쿠팡에서 망에 맞는 유심 구매 또는 eSIM 지원 단말 확인</li>
        <li>통신사 공식 페이지에서 요금제 선택 및 본인인증(신용카드/네이버/토스 인증서)</li>
        <li>유심 일련번호(19~20자리) 입력 후 개통 신청 (번호이동은 오전 10시~오후 8시)</li>
        <li>기존 폰 신호 끊김 확인 → 새 유심 장착 후 2~3회 재부팅하여 VoLTE 확인</li>
      </ol>
    </section>
    """
    with open("public/guide-usim.html", "w", encoding="utf-8") as f:
        f.write(render_seo_page(
            "guide-usim.html",
            "알뜰폰 유심 5종·eSIM·셀프개통 완벽 가이드 | 요금제픽",
            "일반유심, NFC유심, 원칩, 바로유심, eSIM 차이점과 유심 재사용 조건, 셀프개통 4단계를 정리했습니다.",
            "알뜰폰 유심·eSIM·셀프개통 완벽 가이드",
            "유심비 8,800원을 아끼는 방법부터 5분 만에 끝내는 eSIM·셀프개통 절차까지 한 번에 확인하세요.",
            usim_body, updated_date
        ))

    roaming_body = """
    <section class="card">
      <h2>알뜰폰 해외 로밍 & 듀얼 SIM(eSIM) 실전 세팅</h2>
      <p>알뜰폰도 해외에서 음성·문자 수신이 가능합니다. 특히 금융 인증 문자(SMS) 수신은 무료이므로 한국 유심을 끄지 않고 <strong>데이터 로밍만 차단</strong>해 두는 것이 핵심입니다.</p>
      <h3>출국 전 3단계 체크리스트</h3>
      <ol>
        <li><strong>데이터 로밍 OFF:</strong> 스마트폰 설정에서 한국 회선의 '데이터 로밍'을 반드시 끕니다.</li>
        <li><strong>현지 eSIM 추가:</strong> 아이폰 XS 이후, 갤럭시 S23/플립4 이후 모델은 현지 데이터 전용 eSIM을 보조 회선으로 등록합니다.</li>
        <li><strong>기본 데이터 회선 전환:</strong> 모바일 데이터는 현지 eSIM, 음성·문자 수신은 한국 알뜰폰 회선으로 지정하면 인증 문자와 초고속 데이터를 동시에 쓸 수 있습니다.</li>
      </ol>
    </section>
    """
    with open("public/guide-roaming.html", "w", encoding="utf-8") as f:
        f.write(render_seo_page(
            "guide-roaming.html",
            "알뜰폰 해외 로밍·듀얼 SIM(eSIM) 실전 가이드 | 요금제픽",
            "알뜰폰 해외 출국 시 요금 폭탄을 막는 데이터 로밍 차단법과 듀얼 SIM(한국 유심 + 해외 eSIM) 설정법을 안내합니다.",
            "알뜰폰 해외 로밍 & 듀얼 SIM 완벽 세팅",
            "은행·카드 인증 문자는 무료로 받으면서 현지 데이터는 저렴하게 쓰는 가장 스마트한 방법입니다.",
            roaming_body, updated_date
        ))

    # sitemap.xml
    urls = [
        ("/", "1.0", "daily"),
        ("/skt-plans.html", "0.9", "daily"),
        ("/kt-plans.html", "0.9", "daily"),
        ("/lgu-plans.html", "0.9", "daily"),
        ("/guide-usim.html", "0.8", "weekly"),
        ("/guide-roaming.html", "0.8", "weekly"),
        ("/privacy.html", "0.3", "monthly"),
        ("/terms.html", "0.3", "monthly"),
    ]
    url_nodes = "\n".join(
        f"  <url><loc>{SITE_URL}{u}</loc><lastmod>{updated_date}</lastmod><changefreq>{freq}</changefreq><priority>{prio}</priority></url>"
        for u, prio, freq in urls
    )
    sitemap = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{url_nodes}
</urlset>
"""
    with open("public/sitemap.xml", "w", encoding="utf-8") as f:
        f.write(sitemap)

    # rss.xml
    rss_items = [
        ("요금제픽 실시간 알뜰폰 최저가 업데이트", f"{SITE_URL}/", f"총 {len(plans):,}개 유효 요금제 동기화 완료 ({updated_date})"),
        ("SKT망 알뜰폰 12개월 실평균가 TOP 15", f"{SITE_URL}/skt-plans.html", "SKT망 7GB+ 추천 요금제 최신 갱신"),
        ("KT망 알뜰폰 12개월 실평균가 TOP 15", f"{SITE_URL}/kt-plans.html", "KT망 7GB+ 추천 요금제 최신 갱신"),
        ("LGU+망 알뜰폰 12개월 실평균가 TOP 15", f"{SITE_URL}/lgu-plans.html", "LGU+망 7GB+ 추천 요금제 최신 갱신"),
        ("알뜰폰 유심·eSIM·셀프개통 완벽 가이드", f"{SITE_URL}/guide-usim.html", "유심 5종 비교 및 셀프개통 4단계"),
        ("알뜰폰 해외 로밍 & 듀얼 SIM 세팅 가이드", f"{SITE_URL}/guide-roaming.html", "인증 문자 무료 수신과 해외 eSIM 듀얼 세팅"),
    ]
    items_xml = "\n".join(
        f"    <item><title>{escape(t)}</title><link>{escape(l)}</link><guid>{escape(l)}#{updated_date}</guid><pubDate>{pub_date_rfc}</pubDate><description>{escape(d)}</description></item>"
        for t, l, d in rss_items
    )
    rss = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>요금제픽 (MVNO PICK) - 알뜰폰 요금제 비교</title>
    <link>{SITE_URL}/</link>
    <description>SKT·KT·LGU+ 알뜰폰 12개월 실평균가 비교, 유심비 포함 총액 계산기 및 실전 가이드</description>
    <language>ko</language>
    <lastBuildDate>{pub_date_rfc}</lastBuildDate>
{items_xml}
  </channel>
</rss>
"""
    with open("public/rss.xml", "w", encoding="utf-8") as f:
        f.write(rss)


def main():
    print(f"[sync] Fetching plans from {PLANS_URL}")
    plans_raw = fetch_json(PLANS_URL)
    checks_raw = {}
    try:
        print(f"[sync] Fetching plan checks from {CHECKS_URL}")
        checks_raw = fetch_json(CHECKS_URL)
    except Exception as e:
        print(f"[sync] Warning: plan-checks.json fetch failed ({e}); continuing without check badges.")

    payload = normalize_plans(plans_raw, checks_raw)
    valid_count = payload["total_count"]
    print(f"[sync] Valid plans: {valid_count} (hidden_dead={payload['stats']['hidden_dead']}, dropped_zero={payload['stats']['dropped_zero_bug']}, verified={payload['stats']['verified_count']})")

    # 안전장치: 500건 미만이면 기존 plans-live.json 덮어쓰기 중단
    if valid_count < MIN_VALID_PLANS:
        print(f"[ABORT] Valid plan count ({valid_count}) is below safety threshold ({MIN_VALID_PLANS}). Keeping existing {OUT_PLANS_PATH}.")
        sys.exit(1)

    os.makedirs(os.path.dirname(OUT_PLANS_PATH), exist_ok=True)
    with open(OUT_PLANS_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"[sync] Saved {OUT_PLANS_PATH} ({os.path.getsize(OUT_PLANS_PATH):,} bytes)")

    generate_seo_assets(payload)
    print("[sync] Updated SEO landing pages, sitemap.xml, and rss.xml successfully.")


if __name__ == "__main__":
    main()
