(() => {
  "use strict";

  const COUPANG_ID = document.body.dataset.coupangId || "AF1336520";
  const SUBSIDIARIES = [
    "SK세븐모바일", "SK텔링크", "세븐모바일",
    "KT엠모바일", "KT M모바일", "KT스카이라이프", "스카이라이프",
    "U+유모바일", "유모바일", "LG헬로모바일", "헬로모바일", "미디어로그"
  ];

  // 48개 대한민국 알뜰폰 통신사 기본 도감 (carriers-meta.json 미존재 시 자동 병합)
  const DEFAULT_CARRIERS = [
    { name: "SK세븐모바일", nets: ["SKT"], sub: true, cs: "1599-0999" },
    { name: "KT엠모바일", nets: ["KT"], sub: true, cs: "1899-5000" },
    { name: "KT스카이라이프", nets: ["KT"], sub: true, cs: "1588-3002" },
    { name: "U+유모바일", nets: ["LGU+"], sub: true, cs: "1644-5353" },
    { name: "LG헬로모바일", nets: ["LGU+", "KT", "SKT"], sub: true, cs: "1855-1144" },
    { name: "KB리브모바일", nets: ["LGU+", "KT", "SKT"], sub: false, cs: "1522-9999" },
    { name: "토스모바일", nets: ["LGU+", "KT", "SKT"], sub: false, cs: "1660-1114" },
    { name: "프리티", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1577-4551" },
    { name: "티플러스", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1877-9114" },
    { name: "모빙", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1899-3633" },
    { name: "이야기모바일", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1670-9114" },
    { name: "스노우맨", nets: ["KT"], sub: false, cs: "1688-9300" },
    { name: "아이즈모바일", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1800-4100" },
    { name: "에이모바일", nets: ["KT", "LGU+"], sub: false, cs: "1877-5227" },
    { name: "이지모바일", nets: ["KT", "LGU+"], sub: false, cs: "1899-8877" },
    { name: "안심모바일", nets: ["KT", "LGU+"], sub: false, cs: "1566-5300" },
    { name: "여유텔레콤", nets: ["LGU+", "KT"], sub: false, cs: "1644-5646" },
    { name: "마블링", nets: ["LGU+", "KT"], sub: false, cs: "1661-7407" },
    { name: "KG모바일", nets: ["LGU+", "KT"], sub: false, cs: "1666-8585" },
    { name: "슈가모바일", nets: ["LGU+"], sub: false, cs: "1533-4114" },
    { name: "찬스모바일", nets: ["LGU+", "KT"], sub: false, cs: "1670-1002" },
    { name: "인스모바일", nets: ["LGU+"], sub: false, cs: "1644-0114" },
    { name: "플래시모바일", nets: ["KT", "LGU+"], sub: false, cs: "1661-0465" },
    { name: "핀다이렉트", nets: ["KT", "LGU+"], sub: false, cs: "1533-4642" },
    { name: "마이월드", nets: ["KT", "LGU+"], sub: false, cs: "1661-0122" },
    { name: "위너스텔", nets: ["KT"], sub: false, cs: "1688-8466" },
    { name: "한국케이블텔레콤", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1877-9114" },
    { name: "큰사람커넥트", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1670-9114" },
    { name: "코드모바일", nets: ["KT", "LGU+"], sub: false, cs: "1899-8877" },
    { name: "스마트텔", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1566-0114" },
    { name: "에르엘모바일", nets: ["LGU+"], sub: false, cs: "1566-1914" },
    { name: "니즈텔레콤", nets: ["LGU+", "KT"], sub: false, cs: "1644-0852" },
    { name: "드림라인", nets: ["KT", "LGU+"], sub: false, cs: "1588-4747" },
    { name: "서경모바일", nets: ["KT", "LGU+"], sub: false, cs: "1588-7979" },
    { name: "한패스모바일", nets: ["KT", "LGU+"], sub: false, cs: "1522-0767" },
    { name: "우리WON모바일", nets: ["LGU+"], sub: false, cs: "1588-5000" },
    { name: "고고모바일", nets: ["KT", "LGU+", "SKT"], sub: false, cs: "1670-9098" },
    { name: "앤텔레콤", nets: ["KT", "LGU+"], sub: false, cs: "1899-2472" },
    { name: "밸류컴", nets: ["KT", "LGU+"], sub: false, cs: "1588-1452" },
    { name: "조이텔", nets: ["LGU+", "KT"], sub: false, cs: "1566-0835" },
    { name: "아시아모바일", nets: ["LGU+", "KT"], sub: false, cs: "1670-7151" },
    { name: "스마텔", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1566-0212" },
    { name: "선불폰코리아", nets: ["KT", "LGU+"], sub: false, cs: "1566-0000" },
    { name: "세종텔레콤", nets: ["KT", "LGU+"], sub: false, cs: "1688-9300" },
    { name: "아이즈비전", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1800-4100" },
    { name: "프리텔레콤", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1577-4551" },
    { name: "유니컴즈", nets: ["SKT", "KT", "LGU+"], sub: false, cs: "1899-3633" },
    { name: "에넥스텔레콤", nets: ["KT", "LGU+"], sub: false, cs: "1877-5227" }
  ];

  // 자급제폰 쿠팡 파트너스 카드 (자체 SVG 썸네일)
  const PHONES = [
    {
      name: "갤럭시 S25 자급제 (256GB)",
      desc: "최신 AI 플래그십 · 물리유심 + eSIM 듀얼 지원",
      color1: "#1e3a8a", color2: "#3b82f6",
      query: "갤럭시 S25 자급제"
    },
    {
      name: "아이폰 16 자급제 (128GB)",
      desc: "A18 칩셋 · 알뜰폰 eSIM 5분 개통 완벽 호환",
      color1: "#0f172a", color2: "#475569",
      query: "아이폰 16 자급제"
    },
    {
      name: "갤럭시 A35 / A55 자급제",
      desc: "30~40만원대 가성비 자급제 · 삼성페이·효도폰 추천",
      color1: "#065f46", color2: "#10b981",
      query: "갤럭시 A35 자급제"
    },
    {
      name: "갤럭시 Z 플립6 자급제",
      desc: "콤팩트 폴더블 · 듀얼 SIM으로 해외여행 최적",
      color1: "#581c87", color2: "#a855f7",
      query: "갤럭시 Z플립6 자급제"
    }
  ];

  const state = {
    allPlans: [],
    filtered: [],
    carriers: [...DEFAULT_CARRIERS],
    pageSize: 18,
    visibleCount: 18,
    net: "ALL",
    gen: "ALL",
    dataType: "ALL",
    carrier: "ALL",
    sort: "rec",
    preset: "rec7",
    persona: "",
    usimFee: 0,
    subOnly: false,
    verifiedOnly: false,
    search: "",
    minDataGb: 0
  };

  // GA4 커스텀 이벤트 헬퍼
  function track(eventName, params = {}) {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, params);
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtWon(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return "0원";
    return Math.round(v).toLocaleString("ko-KR") + "원";
  }

  function hashColor(name) {
    const palette = ["#2563eb", "#0891b2", "#059669", "#7c3aed", "#db2777", "#ea580c", "#4f46e5", "#0f766e"];
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  }

  function isSubCarrier(name, explicit) {
    if (explicit === true) return true;
    return SUBSIDIARIES.some((s) => String(name || "").includes(s));
  }

  function normalizeLogoUrl(url) {
    const u = String(url || "").trim();
    if (!u) return "";
    if (u.startsWith("/assets/carriers/")) return "https://www.mvnopick.com" + u;
    if (u.startsWith("http://") || u.startsWith("https://")) return u;
    return "";
  }

  // 6 / 12 / 24개월 진짜 실납부 총액 계산 (유심비 포함)
  function calcTotalCost(plan, months, usimFee = state.usimFee) {
    const promo = Number(plan.promo_price || 0);
    const regular = Number(plan.regular_price || promo);
    const pm = Number(plan.promo_months || 0);
    let planCost = 0;
    if (!pm || pm >= months || regular <= promo) {
      planCost = promo * months;
    } else {
      planCost = promo * pm + regular * (months - pm);
    }
    return Math.round(planCost + Number(usimFee || 0));
  }

  function calcAvg12WithUsim(plan, usimFee = state.usimFee) {
    return Math.round(calcTotalCost(plan, 12, usimFee) / 12);
  }

  function normalizePlanItem(p, idx) {
    const carrierName = String(p.carrier_name || p.carrier || p.mvno || "알뜰폰").trim();
    const name = String(p.name || p.plan_name || `요금제 #${idx + 1}`).trim();
    const promo = Number(p.promo_price ?? p.price ?? 0);
    const regular = Number(p.regular_price ?? p.after_price ?? promo) || promo;
    const promoMonths = Number(p.promo_months ?? p.discount_months ?? 0);
    const netRaw = String(p.network || p.net || p.mno || "").toUpperCase();
    const net = netRaw.includes("LG") || netRaw.includes("U+") ? "LGU+" : netRaw.includes("KT") ? "KT" : netRaw.includes("SK") ? "SKT" : "기타";

    // 5GB vs 5G 오분류 방지
    let gen = String(p.generation || p.tech || "").toUpperCase();
    if (gen !== "5G" && gen !== "LTE") {
      const cleaned = name.replace(/\d+(?:\.\d+)?\s*(?:GB|MB|TB)/gi, " ");
      gen = /(?<![0-9A-Za-z])5G(?![0-9A-Za-z])/i.test(cleaned) ? "5G" : "LTE";
    }

    let dataGb = Number(p.data_gb ?? 0);
    if (!dataGb) {
      const m = `${p.data_label || ""} ${p.data || ""} ${name}`.match(/(\d+(?:\.\d+)?)\s*GB/i);
      if (m) dataGb = parseFloat(m[1]);
    }
    const dataLabel = String(p.data_label || p.data || (dataGb ? `${dataGb}GB` : "데이터 확인"));
    const isDaily = p.data_type === "daily" || /(일\s*\d+(?:\.\d+)?\s*GB|매일\s*\d|\/\s*일)/i.test(`${dataLabel} ${name}`);

    return {
      id: String(p.id || p.plan_id || `p-${idx + 1}`),
      carrier_name: carrierName,
      carrier_logo: normalizeLogoUrl(p.carrier_logo || p.logo),
      is_subsidiary: isSubCarrier(carrierName, p.is_subsidiary),
      network: net,
      generation: gen,
      name,
      data_gb: dataGb,
      data_label: dataLabel,
      data_type: isDaily ? "daily" : "monthly",
      qos: String(p.qos || p.qos_speed || ""),
      voice: String(p.voice || p.call || "기본제공"),
      sms: String(p.sms || p.message || "기본제공"),
      extra_voice: String(p.extra_voice || p.add_call || ""),
      tethering: String(p.tethering || ""),
      promo_price: promo,
      regular_price: regular,
      promo_months: promoMonths,
      esim_supported: Boolean(p.esim_supported || p.esim),
      url: String(p.url || p.official_url || p.link || ""),
      official_verified: Boolean(p.official_verified),
      checked_at: String(p.checked_at || "")
    };
  }

  // URL 쿼리 반영 & 복원
  function readUrlParams() {
    const sp = new URLSearchParams(location.search);
    if (sp.get("net")) state.net = sp.get("net");
    if (sp.get("gen")) state.gen = sp.get("gen");
    if (sp.get("type")) state.dataType = sp.get("type");
    if (sp.get("carrier")) state.carrier = sp.get("carrier");
    if (sp.get("preset")) state.preset = sp.get("preset");
    if (sp.get("sort")) state.sort = sp.get("sort");
    if (sp.get("q")) state.search = sp.get("q");
    if (sp.get("usim")) state.usimFee = Number(sp.get("usim")) || 0;
    return sp.get("plan") || "";
  }

  function syncUrlParams() {
    const sp = new URLSearchParams();
    if (state.net !== "ALL") sp.set("net", state.net);
    if (state.gen !== "ALL") sp.set("gen", state.gen);
    if (state.dataType !== "ALL") sp.set("type", state.dataType);
    if (state.carrier !== "ALL") sp.set("carrier", state.carrier);
    if (state.preset && state.preset !== "rec7") sp.set("preset", state.preset);
    if (state.sort !== "rec") sp.set("sort", state.sort);
    if (state.search) sp.set("q", state.search);
    if (state.usimFee) sp.set("usim", String(state.usimFee));
    const qs = sp.toString();
    const next = qs ? `${location.pathname}?${qs}${location.hash}` : `${location.pathname}${location.hash}`;
    history.replaceState(null, "", next);
  }

  // 데이터 구간별 12개월 최저가 요약 4종
  function renderSummaryCards() {
    const buckets = [
      { key: "light", label: "1~5GB 실속 최저가", test: (p) => p.data_gb >= 1 && p.data_gb < 7 && p.promo_price > 100 },
      { key: "rec7", label: "7GB+ 가성비 최저가", test: (p) => p.data_gb >= 7 && p.data_gb < 11 && p.promo_price > 100 },
      { key: "daily15", label: "11GB+일2GB 무제한", test: (p) => (p.data_type === "daily" || p.data_gb >= 11) && p.data_gb < 100 && p.promo_price > 100 },
      { key: "all100", label: "100GB+ 대용량 최저가", test: (p) => p.data_gb >= 100 && p.promo_price > 100 }
    ];
    const grid = document.getElementById("summaryGrid");
    grid.innerHTML = buckets.map((b) => {
      const list = state.allPlans.filter(b.test).sort((a, c) => calcAvg12WithUsim(a) - calcAvg12WithUsim(c));
      const best = list[0];
      if (!best) {
        return `<div class="summary-card"><div class="summary-label">${b.label}</div><div class="summary-price">-</div><div class="summary-sub">데이터 준비 중</div></div>`;
      }
      return `<div class="summary-card" data-summary-key="${b.key}">
        <div class="summary-label">${b.label}</div>
        <div class="summary-price">월 ${fmtWon(calcAvg12WithUsim(best))}</div>
        <div class="summary-sub">${esc(best.carrier_name)} · ${esc(best.name)}</div>
      </div>`;
    }).join("");

    grid.querySelectorAll(".summary-card[data-summary-key]").forEach((el) => {
      el.addEventListener("click", () => {
        const k = el.dataset.summaryKey;
        if (k === "all100") {
          state.preset = "";
          state.minDataGb = 100;
          state.sort = "avg12";
        } else {
          applyPreset(k);
        }
        applyFiltersAndRender();
      });
    });
  }

  function applyPreset(presetKey) {
    state.preset = presetKey;
    state.persona = "";
    state.minDataGb = 0;
    state.dataType = "ALL";
    state.gen = "ALL";
    state.subOnly = false;

    if (presetKey === "rec7") {
      state.sort = "rec";
    } else if (presetKey === "daily15") {
      state.dataType = "daily";
      state.sort = "avg12";
    } else if (presetKey === "forever") {
      state.sort = "avg12";
    } else if (presetKey === "5g") {
      state.gen = "5G";
      state.sort = "avg12";
    } else if (presetKey === "light") {
      state.sort = "avg12";
    } else if (presetKey === "bait10") {
      state.sort = "promo";
    }
    syncControls();
  }

  function applyPersona(key) {
    state.persona = state.persona === key ? "" : key;
    state.preset = "";
    state.minDataGb = 0;
    state.dataType = "ALL";
    state.subOnly = false;

    if (state.persona === "office") {
      state.dataType = "daily";
      state.sort = "avg12";
    } else if (state.persona === "youth") {
      state.minDataGb = 7;
      state.sort = "avg12";
    } else if (state.persona === "senior") {
      state.subOnly = true;
      state.sort = "avg12";
    } else if (state.persona === "sub") {
      state.sort = "avg12";
    } else {
      applyPreset("rec7");
    }
    syncControls();
  }

  function syncControls() {
    document.getElementById("fNet").value = state.net;
    document.getElementById("fGen").value = state.gen;
    document.getElementById("fDataType").value = state.dataType;
    document.getElementById("fCarrier").value = state.carrier;
    document.getElementById("fSort").value = state.sort;
    document.getElementById("fSearch").value = state.search;
    document.getElementById("fSubOnly").checked = state.subOnly;
    document.getElementById("fVerifiedOnly").checked = state.verifiedOnly;

    document.querySelectorAll("#presetRow .chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.preset === state.preset);
    });
    document.querySelectorAll("#personaGrid .persona-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.persona === state.persona);
    });
    document.querySelectorAll("#usimToggle button").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.usim) === state.usimFee);
    });
  }

  function applyFiltersAndRender() {
    let list = state.allPlans.slice();

    if (state.net !== "ALL") list = list.filter((p) => p.network === state.net);
    if (state.gen !== "ALL") list = list.filter((p) => p.generation === state.gen);
    if (state.dataType !== "ALL") list = list.filter((p) => p.data_type === state.dataType);
    if (state.carrier !== "ALL") list = list.filter((p) => p.carrier_name === state.carrier);
    if (state.subOnly) list = list.filter((p) => p.is_subsidiary);
    if (state.verifiedOnly) list = list.filter((p) => p.official_verified);
    if (state.minDataGb > 0) list = list.filter((p) => p.data_gb >= state.minDataGb);

    if (state.preset === "rec7") {
      list = list.filter((p) => p.data_gb >= 7 && p.promo_price > 100);
    } else if (state.preset === "forever") {
      list = list.filter((p) => p.promo_months === 0 || p.promo_months >= 24 || p.regular_price <= p.promo_price);
    } else if (state.preset === "light") {
      list = list.filter((p) => p.data_gb >= 1 && p.data_gb < 7 && p.promo_price > 100);
    } else if (state.preset === "bait10") {
      list = list.filter((p) => p.promo_price <= 1000);
    }

    if (state.persona === "senior") {
      list = list.filter((p) => p.data_gb >= 1 && p.data_gb <= 10);
    } else if (state.persona === "sub") {
      list = list.filter((p) => p.promo_price <= 5500);
    }

    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        p.carrier_name.toLowerCase().includes(q) ||
        p.data_label.toLowerCase().includes(q)
      );
    }

    // 정렬
    if (state.sort === "rec") {
      list.sort((a, b) => {
        const a7 = a.data_gb >= 7 && a.promo_price > 100 ? 0 : 1;
        const b7 = b.data_gb >= 7 && b.promo_price > 100 ? 0 : 1;
        if (a7 !== b7) return a7 - b7;
        return calcAvg12WithUsim(a) - calcAvg12WithUsim(b);
      });
    } else if (state.sort === "avg12") {
      list.sort((a, b) => {
        if (state.persona === "sub" && a.esim_supported !== b.esim_supported) {
          return a.esim_supported ? -1 : 1;
        }
        return calcAvg12WithUsim(a) - calcAvg12WithUsim(b);
      });
    } else if (state.sort === "promo") {
      list.sort((a, b) => a.promo_price - b.promo_price || calcAvg12WithUsim(a) - calcAvg12WithUsim(b));
    } else if (state.sort === "data") {
      list.sort((a, b) => b.data_gb - a.data_gb || calcAvg12WithUsim(a) - calcAvg12WithUsim(b));
    }

    state.filtered = list;
    state.visibleCount = state.pageSize;
    renderPlanCards();
    syncUrlParams();
  }

  function carrierAvatarHtml(plan) {
    const initial = esc((plan.carrier_name || "알").slice(0, 2));
    const bg = hashColor(plan.carrier_name || "알뜰폰");
    if (plan.carrier_logo) {
      return `<img class="carrier-logo" src="${esc(plan.carrier_logo)}" alt="${esc(plan.carrier_name)}" loading="lazy"
        onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex';" />
        <span class="carrier-fallback" style="display:none;background:${bg}">${initial}</span>`;
    }
    return `<span class="carrier-fallback" style="background:${bg}">${initial}</span>`;
  }

  function renderPlanCards() {
    const grid = document.getElementById("plansGrid");
    const countEl = document.getElementById("resultCount");
    const moreBtn = document.getElementById("loadMoreBtn");

    countEl.textContent = `검색 결과 ${state.filtered.length.toLocaleString("ko-KR")}개 요금제 (유심비 ${fmtWon(state.usimFee)} 반영)`;

    if (!state.filtered.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;padding:36px">
        <p style="margin:0 0 12px;font-weight:700">조건에 맞는 요금제가 없습니다.</p>
        <button type="button" class="btn btn-primary btn-sm" id="emptyResetBtn">필터 초기화</button>
      </div>`;
      const rb = document.getElementById("emptyResetBtn");
      if (rb) rb.addEventListener("click", resetFilters);
      moreBtn.style.display = "none";
      return;
    }

    const slice = state.filtered.slice(0, state.visibleCount);
    grid.innerHTML = slice.map((p) => {
      const avg12 = calcAvg12WithUsim(p);
      const netCls = p.network === "SKT" ? "tag-skt" : p.network === "KT" ? "tag-kt" : p.network === "LGU+" ? "tag-lgu" : "";
      const promoDesc = p.promo_months > 0 && p.regular_price > p.promo_price
        ? `${p.promo_months}개월 후 ${fmtWon(p.regular_price)}`
        : "평생 동일 요금";
      const warnText = `부가통화(${p.extra_voice || "1588/1577 별도 한도"}) · 테더링(${p.tethering || "기본 제공량 내 공유"}) 확인`;

      return `<article class="plan-card">
        <div class="plan-top">
          <div class="carrier-wrap">
            ${carrierAvatarHtml(p)}
            <span class="carrier-name">${esc(p.carrier_name)}</span>
          </div>
          <div class="badges">
            <span class="tag ${netCls}">${esc(p.network)} ${esc(p.generation)}</span>
            ${p.is_subsidiary ? `<span class="tag tag-sub">3사 자회사</span>` : ""}
          </div>
        </div>
        <h3 class="plan-name">${esc(p.name)}</h3>
        <div class="badges">
          <span class="tag ${p.data_type === "daily" ? "tag-daily" : "tag-monthly"}">${p.data_type === "daily" ? "매일 리필형" : "월 일괄 제공형"}</span>
          ${p.official_verified ? `<span class="tag tag-verified">최근 공식 확인 완료</span>` : ""}
          ${p.esim_supported ? `<span class="tag">eSIM</span>` : ""}
        </div>
        <div class="plan-spec">
          <span>데이터 <strong>${esc(p.data_label)}</strong>${p.qos ? ` (${esc(p.qos)})` : ""}</span>
          <span>통화 ${esc(p.voice)}</span>
          <span>문자 ${esc(p.sms)}</span>
        </div>
        <div class="plan-price-box">
          <div>
            <div class="promo-price">월 ${fmtWon(p.promo_price)}</div>
            <div class="promo-sub">${esc(promoDesc)}</div>
          </div>
          <div class="avg12-badge">
            <small>12개월 실평균가</small>
            <strong>월 ${fmtWon(avg12)}</strong>
          </div>
        </div>
        <div class="plan-warn">⚠ ${esc(warnText)}</div>
        <div class="plan-actions">
          <button type="button" class="btn btn-soft btn-sm" data-detail-id="${esc(p.id)}">총액 상세</button>
          <a class="btn btn-primary btn-sm" href="${esc(p.url || "#")}" target="_blank" rel="noopener noreferrer" data-official-id="${esc(p.id)}">공식 ↗</a>
        </div>
      </article>`;
    }).join("");

    grid.querySelectorAll("[data-detail-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const plan = state.allPlans.find((x) => x.id === btn.dataset.detailId);
        if (plan) {
          track("compare_add", { plan_id: plan.id, carrier: plan.carrier_name });
          openPlanModal(plan);
        }
      });
    });

    grid.querySelectorAll("[data-official-id]").forEach((a) => {
      a.addEventListener("click", () => {
        const plan = state.allPlans.find((x) => x.id === a.dataset.officialId);
        if (plan) track("official_click", { plan_id: plan.id, carrier: plan.carrier_name, price: plan.promo_price });
      });
    });

    moreBtn.style.display = state.visibleCount < state.filtered.length ? "inline-flex" : "none";
  }

  // 요금제 상세 모달 (6/12/24개월 실납부 총액 + 카톡 공유 + 딥링크 + 블로그 HTML 퍼가기 + 가격 오류 제보)
  function openPlanModal(plan) {
    const modal = document.getElementById("planModal");
    const content = document.getElementById("modalContent");
    const shareUrl = `${location.origin}/?plan=${encodeURIComponent(plan.id)}`;
    const t6 = calcTotalCost(plan, 6);
    const t12 = calcTotalCost(plan, 12);
    const t24 = calcTotalCost(plan, 24);
    const embedHtml = `<div style="border:1px solid #cbd5e1;border-radius:12px;padding:14px;max-width:420px;font-family:sans-serif"><div style="font-size:12px;color:#2563eb;font-weight:700">${esc(plan.carrier_name)} · ${esc(plan.network)} ${esc(plan.generation)}</div><div style="font-size:16px;font-weight:800;margin:4px 0">${esc(plan.name)}</div><div style="font-size:13px;color:#334155">데이터 ${esc(plan.data_label)} · 월 ${fmtWon(plan.promo_price)} (12개월 실평균 월 ${fmtWon(calcAvg12WithUsim(plan))})</div><a href="${esc(shareUrl)}" target="_blank" style="display:inline-block;margin-top:10px;background:#2563eb;color:#fff;padding:7px 12px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:700">요금제픽에서 총액 확인 →</a></div>`;

    content.innerHTML = `
      <div class="badges" style="margin-bottom:6px">
        <span class="tag">${esc(plan.carrier_name)}</span>
        <span class="tag">${esc(plan.network)} ${esc(plan.generation)}</span>
        <span class="tag ${plan.data_type === "daily" ? "tag-daily" : "tag-monthly"}">${plan.data_type === "daily" ? "매일 리필형" : "월 일괄 제공형"}</span>
      </div>
      <h2 id="modalTitle" style="margin:0 0 8px;font-size:20px">${esc(plan.name)}</h2>
      <p style="margin:0 0 14px;font-size:13.5px;color:var(--muted)">
        데이터 ${esc(plan.data_label)} ${plan.qos ? `(${esc(plan.qos)})` : ""} · 통화 ${esc(plan.voice)} · 문자 ${esc(plan.sms)}
      </p>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>기간</th><th>실납부 총액 (유심비 ${fmtWon(state.usimFee)} 포함)</th><th>월 실질 평균</th></tr></thead>
          <tbody>
            <tr><td><strong>6개월</strong></td><td>${fmtWon(t6)}</td><td>월 ${fmtWon(t6 / 6)}</td></tr>
            <tr><td><strong>12개월</strong></td><td><strong>${fmtWon(t12)}</strong></td><td><strong>월 ${fmtWon(t12 / 12)}</strong></td></tr>
            <tr><td><strong>24개월</strong></td><td>${fmtWon(t24)}</td><td>월 ${fmtWon(t24 / 24)}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="plan-warn" style="margin:12px 0">
        ⚠ 부가통화(1588/1577 등): ${esc(plan.extra_voice || "통신사 기본 한도(50~300분) 확인 필요")} · 테더링/핫스팟: ${esc(plan.tethering || "기본 데이터 한도 내 공유(QoS 속도 제한 가능)")}
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;margin:14px 0">
        <a class="btn btn-primary btn-sm" href="${esc(plan.url || "#")}" target="_blank" rel="noopener noreferrer" id="mOfficial">공식 페이지 이동 ↗</a>
        <button type="button" class="btn btn-outline btn-sm" id="mShareKakao">카톡/링크 공유</button>
        <button type="button" class="btn btn-outline btn-sm" id="mAddMyLine">내 회선 D-Day 추가</button>
      </div>

      <div style="margin-top:14px">
        <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:5px">블로그·카페 HTML 퍼가기 코드</label>
        <textarea class="embed-code" readonly id="mEmbedCode">${esc(embedHtml)}</textarea>
        <button type="button" class="btn btn-soft btn-sm" id="mCopyEmbed" style="margin-top:6px">퍼가기 HTML 복사</button>
      </div>

      <hr style="border:0;border-top:1px solid var(--border);margin:16px 0" />
      <form id="reportForm">
        <strong style="display:block;font-size:13.5px;margin-bottom:8px">가격·조건 오류 제보</strong>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
          <select id="rReason" style="height:36px;border:1px solid var(--border);border-radius:8px;padding:0 8px">
            <option value="가격 불일치">월 요금 불일치</option>
            <option value="판매 종료/404">판매 종료 또는 링크 404</option>
            <option value="데이터/QoS 오기재">데이터·QoS 오기재</option>
            <option value="할인기간 오류">프로모션 할인 기간 오류</option>
          </select>
          <input id="rDetail" placeholder="상세 내용 (선택)" style="height:36px;border:1px solid var(--border);border-radius:8px;padding:0 8px" />
        </div>
        <button type="submit" class="btn btn-outline btn-sm">오류 제보 전송</button>
        <span id="rMsg" style="font-size:12.5px;margin-left:8px;color:var(--green)"></span>
      </form>
    `;

    modal.classList.add("open");
    document.body.classList.add("modal-open");

    document.getElementById("mOfficial").addEventListener("click", () => {
      track("official_click", { plan_id: plan.id, carrier: plan.carrier_name, source: "modal" });
    });

    document.getElementById("mShareKakao").addEventListener("click", async () => {
      track("share_click", { plan_id: plan.id, method: "link_or_native" });
      const text = `[요금제픽] ${plan.carrier_name} ${plan.name} · 월 ${fmtWon(plan.promo_price)} (12개월 평균 ${fmtWon(calcAvg12WithUsim(plan))})`;
      if (navigator.share) {
        try { await navigator.share({ title: text, url: shareUrl }); return; } catch (_) {}
      }
      try {
        await navigator.clipboard.writeText(`${text}\n${shareUrl}`);
        alert("카카오톡에 바로 붙여넣을 수 있는 공유 링크가 복사되었습니다!");
      } catch (_) {
        prompt("아래 링크를 복사해 카카오톡에 공유하세요:", shareUrl);
      }
    });

    document.getElementById("mCopyEmbed").addEventListener("click", async () => {
      track("share_click", { plan_id: plan.id, method: "blog_embed" });
      const el = document.getElementById("mEmbedCode");
      el.select();
      try { await navigator.clipboard.writeText(el.value); alert("블로그 HTML 코드가 복사되었습니다!"); } catch (_) {}
    });

    document.getElementById("mAddMyLine").addEventListener("click", () => {
      closeModal();
      document.getElementById("lCarrier").value = plan.carrier_name;
      document.getElementById("lPlan").value = plan.name;
      document.getElementById("lPromo").value = plan.promo_price;
      document.getElementById("lReg").value = plan.regular_price;
      const dt = new Date();
      dt.setMonth(dt.getMonth() + (plan.promo_months || 7));
      document.getElementById("lEnd").value = dt.toISOString().slice(0, 10);
      document.getElementById("mylines").scrollIntoView({ behavior: "smooth" });
    });

    document.getElementById("reportForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("rMsg");
      msg.textContent = "전송 중...";
      try {
        const res = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plan_id: plan.id,
            plan_name: plan.name,
            carrier_name: plan.carrier_name,
            reason: document.getElementById("rReason").value,
            detail: document.getElementById("rDetail").value
          })
        });
        if (res.ok) {
          msg.textContent = "제보가 접수되었습니다. 감사합니다!";
        } else {
          msg.textContent = "접수 실패(잠시 후 다시 시도해 주세요).";
        }
      } catch (_) {
        msg.textContent = "오프라인 환경에서는 제보를 전송할 수 없습니다.";
      }
    });
  }

  function closeModal() {
    document.getElementById("planModal").classList.remove("open");
    document.body.classList.remove("modal-open");
  }

  // 쿠팡 파트너스 자급제폰 SVG 카드 렌더링
  function renderPhones() {
    const grid = document.getElementById("phoneGrid");
    grid.innerHTML = PHONES.map((ph, i) => {
      const link = `https://www.coupang.com/np/search?q=${encodeURIComponent(ph.query)}&channel=relate&subid=${encodeURIComponent(COUPANG_ID)}`;
      const svg = `<svg viewBox="0 0 90 150" width="76" height="126" aria-hidden="true">
        <defs><linearGradient id="pg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${ph.color1}"/><stop offset="100%" stop-color="${ph.color2}"/></linearGradient></defs>
        <rect x="8" y="6" width="74" height="138" rx="14" fill="#0f172a"/>
        <rect x="12" y="10" width="66" height="130" rx="11" fill="url(#pg${i})"/>
        <rect x="33" y="15" width="24" height="5" rx="2.5" fill="#0f172a" opacity=".6"/>
        <circle cx="45" cy="76" r="16" fill="#fff" opacity=".18"/>
        <text x="45" y="81" text-anchor="middle" fill="#fff" font-size="11" font-weight="800" font-family="sans-serif">자급제</text>
      </svg>`;
      return `<article class="phone-card">
        <div class="phone-svg-wrap">${svg}</div>
        <h3>${esc(ph.name)}</h3>
        <p>${esc(ph.desc)}</p>
        <a class="btn btn-outline btn-sm" href="${esc(link)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-phone-name="${esc(ph.name)}" style="margin-top:auto">쿠팡 최저가 확인 ↗</a>
      </article>`;
    }).join("");

    grid.querySelectorAll("[data-phone-name]").forEach((a) => {
      a.addEventListener("click", () => track("phone_click", { phone: a.dataset.phoneName, partner_id: COUPANG_ID }));
    });
  }

  // 계산기 3종
  function renderCalculator(tabKey) {
    const body = document.getElementById("calcBody");
    if (tabKey === "c1") {
      body.innerHTML = `
        <div class="calc-grid">
          <div class="field"><label>현재 통신 3사 월요금(원)</label><input id="c1Mno" type="number" value="69000" step="1000" /></div>
          <div class="field"><label>알뜰폰 월요금(원)</label><input id="c1Mvno" type="number" value="14900" step="1000" /></div>
          <div class="field"><label>기존 위약금(원, 없으면 0)</label><input id="c1Pen" type="number" value="0" step="10000" /></div>
        </div>
        <div class="calc-result" id="c1Out"></div>`;
      const run = () => {
        const mno = Number(document.getElementById("c1Mno").value || 0);
        const mvno = Number(document.getElementById("c1Mvno").value || 0);
        const pen = Number(document.getElementById("c1Pen").value || 0);
        const diff = Math.max(0, mno - mvno);
        const save12 = diff * 12 - pen;
        const save24 = diff * 24 - pen;
        const bep = diff > 0 ? Math.ceil(pen / diff) : 0;
        document.getElementById("c1Out").innerHTML = `
          <div class="kpi"><small>월 절감액</small><strong>${fmtWon(diff)}</strong></div>
          <div class="kpi"><small>12개월 순절감액</small><strong>${fmtWon(save12)}</strong></div>
          <div class="kpi"><small>24개월 순절감액 (손익분기 ${bep}개월)</small><strong>${fmtWon(save24)}</strong></div>`;
        track("calculator_run", { calc: "mno_vs_mvno" });
      };
      body.querySelectorAll("input").forEach((i) => i.addEventListener("input", run));
      run();
    } else if (tabKey === "c2") {
      body.innerHTML = `
        <div class="calc-grid">
          <div class="field"><label>프로모션 월요금(원)</label><input id="c2Price" type="number" value="4400" step="100" /></div>
          <div class="field"><label>유지 개월수 (최소 4개월 권장)</label><input id="c2Months" type="number" value="7" min="1" max="24" /></div>
          <div class="field"><label>사은품/네이버페이(원)</label><input id="c2Gift" type="number" value="20000" step="1000" /></div>
          <div class="field"><label>유심/eSIM 비용(원)</label><input id="c2Usim" type="number" value="8800" step="100" /></div>
        </div>
        <div class="calc-result" id="c2Out"></div>`;
      const run = () => {
        const p = Number(document.getElementById("c2Price").value || 0);
        const m = Math.max(1, Number(document.getElementById("c2Months").value || 1));
        const g = Number(document.getElementById("c2Gift").value || 0);
        const u = Number(document.getElementById("c2Usim").value || 0);
        const netTotal = p * m + u - g;
        const netMonthly = Math.round(netTotal / m);
        document.getElementById("c2Out").innerHTML = `
          <div class="kpi"><small>${m}개월 실질 총부담액</small><strong>${fmtWon(netTotal)}</strong></div>
          <div class="kpi"><small>사은품·유심비 반영 월 체감가</small><strong>${fmtWon(netMonthly)}</strong></div>
          <div class="kpi"><small>사은품 - 유심비 순혜택</small><strong>${fmtWon(g - u)}</strong></div>`;
        track("calculator_run", { calc: "gift_net_benefit" });
      };
      body.querySelectorAll("input").forEach((i) => i.addEventListener("input", run));
      run();
    } else {
      body.innerHTML = `
        <div class="calc-grid">
          <div class="field"><label>자급제 단말기 실구매가(원)</label><input id="c3Phone" type="number" value="1050000" step="10000" /></div>
          <div class="field"><label>알뜰폰 24개월 월평균가(원)</label><input id="c3Mvno" type="number" value="15900" step="1000" /></div>
          <div class="field"><label>통신사 약정 월납부액(단말+요금)</label><input id="c3MnoTotal" type="number" value="95000" step="1000" /></div>
        </div>
        <div class="calc-result" id="c3Out"></div>`;
      const run = () => {
        const phone = Number(document.getElementById("c3Phone").value || 0);
        const mvno = Number(document.getElementById("c3Mvno").value || 0);
        const mnoTotal = Number(document.getElementById("c3MnoTotal").value || 0);
        const self24 = phone + mvno * 24;
        const carrier24 = mnoTotal * 24;
        const diff = carrier24 - self24;
        document.getElementById("c3Out").innerHTML = `
          <div class="kpi"><small>자급제+알뜰폰 24개월 총액</small><strong>${fmtWon(self24)}</strong></div>
          <div class="kpi"><small>통신사 약정 24개월 총액</small><strong>${fmtWon(carrier24)}</strong></div>
          <div class="kpi"><small>자급제 조합 24개월 절감액</small><strong>${fmtWon(diff)}</strong></div>`;
        track("calculator_run", { calc: "unlocked_24m" });
      };
      body.querySelectorAll("input").forEach((i) => i.addEventListener("input", run));
      run();
    }
  }

  // 내 회선 D-Day 관리 + .ics 캘린더 7일 전 알림 다운로드
  const STORAGE_KEY = "yogeumpick_lines_v8";
  function loadLines() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch (_) { return []; }
  }
  function saveLines(lines) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }
  function downloadIcs(line) {
    const endDt = new Date(line.endDate + "T09:00:00");
    const alertDt = new Date(endDt.getTime() - 7 * 86400000);
    const fmt = (d) => d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Yogeumpick//MVNO D-Day//KO",
      "BEGIN:VEVENT",
      `UID:yogeumpick-${Date.now()}@mvnopick.com`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(alertDt)}`,
      `DTEND:${fmt(new Date(alertDt.getTime() + 3600000))}`,
      `SUMMARY:[요금제픽] ${line.carrier} ${line.plan} 할인 종료 7일 전`,
      `DESCRIPTION:할인 종료 예정일 ${line.endDate} (할인가 ${fmtWon(line.promo)} -> 종료 후 ${fmtWon(line.reg)}). mvnopick.com 에서 갈아탈 요금제를 확인하세요.`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `yogeumpick-${line.endDate}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function renderLines() {
    const list = loadLines();
    const wrap = document.getElementById("lineList");
    if (!list.length) {
      wrap.innerHTML = `<p style="font-size:13px;color:var(--muted);margin:6px 0 0">등록된 회선이 없습니다. 현재 사용 중인 알뜰폰 할인 종료일을 등록해 보세요.</p>`;
      return;
    }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    wrap.innerHTML = list.map((l, idx) => {
      const target = new Date(l.endDate + "T00:00:00");
      const diffDays = Math.ceil((target - today) / 86400000);
      const dLabel = diffDays > 0 ? `D-${diffDays}` : diffDays === 0 ? "D-Day" : `종료 +${Math.abs(diffDays)}일`;
      const urgent = diffDays <= 14;
      return `<div class="line-item">
        <div>
          <strong>${esc(l.carrier)} · ${esc(l.plan)}</strong>
          <div style="font-size:12.5px;color:var(--muted)">종료일 ${esc(l.endDate)} · ${fmtWon(l.promo)} → ${fmtWon(l.reg)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="dday-badge ${urgent ? "urgent" : ""}">${dLabel}</span>
          <button type="button" class="btn btn-soft btn-sm" data-ics-idx="${idx}">7일 전 캘린더(.ics)</button>
          <button type="button" class="btn btn-outline btn-sm" data-del-idx="${idx}">삭제</button>
        </div>
      </div>`;
    }).join("");

    wrap.querySelectorAll("[data-ics-idx]").forEach((b) => {
      b.addEventListener("click", () => downloadIcs(list[Number(b.dataset.icsIdx)]));
    });
    wrap.querySelectorAll("[data-del-idx]").forEach((b) => {
      b.addEventListener("click", () => {
        const next = loadLines().filter((_, i) => i !== Number(b.dataset.delIdx));
        saveLines(next);
        renderLines();
      });
    });
  }

  // 48개 통신사 도감 렌더링
  function renderCarriers() {
    const net = document.getElementById("cNetFilter").value;
    const subOnly = document.getElementById("cSubFilter").checked;
    const q = document.getElementById("cSearch").value.trim().toLowerCase();

    const list = state.carriers.filter((c) => {
      if (net !== "ALL" && !(c.nets || []).includes(net)) return false;
      if (subOnly && !c.sub) return false;
      if (q && !c.name.toLowerCase().includes(q) && !String(c.cs || "").includes(q)) return false;
      return true;
    });

    const grid = document.getElementById("carrierGrid");
    grid.innerHTML = list.map((c) => `
      <div class="carrier-item" data-carrier-pick="${esc(c.name)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <strong>${esc(c.name)}</strong>
          ${c.sub ? `<span class="tag tag-sub">자회사</span>` : ""}
        </div>
        <div class="badges">${(c.nets || []).map((n) => `<span class="tag">${esc(n)}</span>`).join("")}</div>
        <small>고객센터: ${esc(c.cs || "공식 홈페이지 확인")}</small>
      </div>
    `).join("");

    grid.querySelectorAll("[data-carrier-pick]").forEach((el) => {
      el.addEventListener("click", () => {
        const name = el.dataset.carrierPick;
        const sel = document.getElementById("fCarrier");
        if ([...sel.options].some((o) => o.value === name)) {
          state.carrier = name;
          state.search = "";
        } else {
          state.carrier = "ALL";
          state.search = name;
        }
        state.preset = "";
        syncControls();
        applyFiltersAndRender();
        document.getElementById("compare").scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  function resetFilters() {
    state.net = "ALL";
    state.gen = "ALL";
    state.dataType = "ALL";
    state.carrier = "ALL";
    state.sort = "rec";
    state.preset = "rec7";
    state.persona = "";
    state.usimFee = 0;
    state.subOnly = false;
    state.verifiedOnly = false;
    state.search = "";
    state.minDataGb = 0;
    syncControls();
    renderSummaryCards();
    applyFiltersAndRender();
  }

  async function initVisitCounter() {
    const el = document.getElementById("visitCounter");
    try {
      const visited = sessionStorage.getItem("yp_visited_v8");
      const res = await fetch("/api/visit", { method: visited ? "GET" : "POST" });
      if (!visited) sessionStorage.setItem("yp_visited_v8", "1");
      if (res.ok) {
        const d = await res.json();
        el.textContent = `오늘 ${Number(d.today || 0).toLocaleString("ko-KR")} · 누적 ${Number(d.total || 0).toLocaleString("ko-KR")}`;
      }
    } catch (_) {}
  }

  async function loadData(deepLinkPlanId) {
    try {
      const [plansRes, carriersRes] = await Promise.allSettled([
        fetch("/plans-live.json"),
        fetch("/carriers-meta.json")
      ]);

      if (carriersRes.status === "fulfilled" && carriersRes.value.ok) {
        const cm = await carriersRes.value.json();
        const arr = Array.isArray(cm) ? cm : Array.isArray(cm.carriers) ? cm.carriers : [];
        if (arr.length >= 20) {
          state.carriers = arr.map((c) => ({
            name: c.name || c.carrier_name || "",
            nets: Array.isArray(c.nets) ? c.nets : Array.isArray(c.networks) ? c.networks : ["SKT", "KT", "LGU+"],
            sub: isSubCarrier(c.name || c.carrier_name, c.is_subsidiary || c.sub),
            cs: c.cs || c.phone || c.customer_service || ""
          }));
        }
      }

      if (plansRes.status === "fulfilled" && plansRes.value.ok) {
        const raw = await plansRes.value.json();
        const list = Array.isArray(raw) ? raw : Array.isArray(raw.plans) ? raw.plans : [];
        state.allPlans = list.map(normalizePlanItem).filter((p) => !(p.promo_price <= 0 && p.regular_price <= 0));

        const collected = (raw.collected_at || "").slice(0, 16).replace("T", " ");
        const synced = (raw.synced_at || "").slice(0, 16).replace("T", " ");
        const verifiedCnt = state.allPlans.filter((p) => p.official_verified).length;
        document.getElementById("metaCollected").textContent = `가격 수집일: ${collected || "실시간"}`;
        document.getElementById("metaSynced").textContent = `동기화: ${synced || "최신"}`;
        document.getElementById("metaVerified").textContent = `공식 확인 완료: ${verifiedCnt.toLocaleString("ko-KR")}건`;

        // 통신사 필터 옵션 채우기
        const uniqueCarriers = [...new Set(state.allPlans.map((p) => p.carrier_name))].sort((a, b) => a.localeCompare(b, "ko"));
        const sel = document.getElementById("fCarrier");
        sel.innerHTML = `<option value="ALL">전체 통신사 (${uniqueCarriers.length})</option>` +
          uniqueCarriers.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      } else {
        document.getElementById("resultCount").textContent = "plans-live.json 파일을 불러오지 못했습니다. (배포 후 GitHub Actions 동기화 확인)";
      }
    } catch (e) {
      document.getElementById("resultCount").textContent = "데이터 로딩 중 오류가 발생했습니다.";
    }

    syncControls();
    renderSummaryCards();
    applyFiltersAndRender();
    renderCarriers();

    if (deepLinkPlanId) {
      const target = state.allPlans.find((p) => p.id === deepLinkPlanId);
      if (target) openPlanModal(target);
    }
  }

  function bindEvents() {
    // 히어로 빠른 비교
    document.getElementById("qApplyBtn").addEventListener("click", () => {
      state.net = document.getElementById("qNet").value;
      const d = Number(document.getElementById("qData").value);
      state.dataType = document.getElementById("qType").value;
      state.preset = "";
      state.persona = "";
      state.minDataGb = d;
      if (d === 11) { state.dataType = "daily"; state.minDataGb = 0; }
      syncControls();
      applyFiltersAndRender();
      document.getElementById("compare").scrollIntoView({ behavior: "smooth" });
    });

    // 프리셋 6종
    document.querySelectorAll("#presetRow .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.dataset.preset);
        applyFiltersAndRender();
      });
    });

    // 페르소나 4종
    document.querySelectorAll("#personaGrid .persona-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPersona(btn.dataset.persona);
        applyFiltersAndRender();
      });
    });

    // 유심비 토글
    document.querySelectorAll("#usimToggle button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.usimFee = Number(btn.dataset.usim || 0);
        track("usim_click", { usim_fee: state.usimFee });
        syncControls();
        renderSummaryCards();
        applyFiltersAndRender();
      });
    });

    // 필터 셀렉트/체크박스/검색
    ["fNet", "fGen", "fDataType", "fCarrier", "fSort"].forEach((id) => {
      document.getElementById(id).addEventListener("change", (e) => {
        if (id === "fNet") state.net = e.target.value;
        if (id === "fGen") state.gen = e.target.value;
        if (id === "fDataType") state.dataType = e.target.value;
        if (id === "fCarrier") state.carrier = e.target.value;
        if (id === "fSort") state.sort = e.target.value;
        applyFiltersAndRender();
      });
    });
    document.getElementById("fSubOnly").addEventListener("change", (e) => { state.subOnly = e.target.checked; applyFiltersAndRender(); });
    document.getElementById("fVerifiedOnly").addEventListener("change", (e) => { state.verifiedOnly = e.target.checked; applyFiltersAndRender(); });
    document.getElementById("fSearch").addEventListener("input", (e) => { state.search = e.target.value; applyFiltersAndRender(); });
    document.getElementById("resetFilterBtn").addEventListener("click", resetFilters);

    document.getElementById("loadMoreBtn").addEventListener("click", () => {
      state.visibleCount += state.pageSize;
      renderPlanCards();
    });

    // 모달 닫기 (버튼 / 배경 클릭 / ESC 키)
    document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
    document.getElementById("planModal").addEventListener("click", (e) => {
      if (e.target.id === "planModal") closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });

    // 계산기 탭
    document.querySelectorAll("#calcTabs .tab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#calcTabs .tab-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        renderCalculator(b.dataset.calc);
      });
    });

    // 내 회선 등록
    document.getElementById("lineForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const lines = loadLines();
      lines.push({
        carrier: document.getElementById("lCarrier").value.trim(),
        plan: document.getElementById("lPlan").value.trim(),
        endDate: document.getElementById("lEnd").value,
        promo: Number(document.getElementById("lPromo").value || 0),
        reg: Number(document.getElementById("lReg").value || 0)
      });
      saveLines(lines);
      renderLines();
      e.target.reset();
    });

    // 할인 종료 이메일 알림 구독 (/api/alert-subscribe)
    document.getElementById("alertForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("alertMsg");
      msg.textContent = "등록 중...";
      try {
        const res = await fetch("/api/alert-subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: document.getElementById("aEmail").value.trim(),
            plan_name: document.getElementById("aPlan").value.trim(),
            end_date: document.getElementById("aEnd").value,
            notify_days_before: 7
          })
        });
        const data = await res.json();
        msg.textContent = res.ok ? "7일 전 이메일 알림이 등록되었습니다!" : (data.error || "등록 실패");
      } catch (_) {
        msg.textContent = "서버 연결을 확인해 주세요.";
      }
    });

    // Google OAuth 클라우드 동기화 (/api/sync)
    document.getElementById("googleSyncBtn").addEventListener("click", async () => {
      const clientId = document.body.dataset.googleClientId;
      if (!clientId) {
        alert("Google OAuth Client ID가 아직 설정되지 않았습니다.\nwrangler.toml 및 index.html의 data-google-client-id를 입력하면 /api/sync 클라우드 동기화가 활성화됩니다.");
        return;
      }
      const token = sessionStorage.getItem("yp_google_id_token");
      if (!token) {
        alert("Google 로그인 후 발급된 ID Token을 통해 /api/sync와 연동됩니다.");
        return;
      }
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ lines: loadLines() })
      });
      alert(res.ok ? "내 회선 데이터가 클라우드에 안전하게 동기화되었습니다." : "동기화 인증에 실패했습니다.");
    });

    // 48개 통신사 도감 필터
    ["cNetFilter", "cSubFilter", "cSearch"].forEach((id) => {
      document.getElementById(id).addEventListener(id === "cSearch" ? "input" : "change", renderCarriers);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const deepLinkPlanId = readUrlParams();
    bindEvents();
    renderPhones();
    renderCalculator("c1");
    renderLines();
    initVisitCounter();
    loadData(deepLinkPlanId);
  });
})();
