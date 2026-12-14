(() => {
  const CLIENT_ID = document.querySelector('meta[name="google-oauth-client-id"]')?.content || "";
  const STORAGE_KEY = "yogeumpick_local_sync_v5";
  const TOKEN_KEY = "yogeumpick_id_token";
  const PAGE_SIZE = 36;

  let state = {
    plans: [],
    tab: "all",
    network: "all",
    dataRange: "all",
    speed: 0,
    search: "",
    sort: "price_asc",
    view: "card",
    quickData: 15,
    quickPeriod: 12,
    visibleCount: PAGE_SIZE,
    compareIds: [],
    carrierNet: "all",
    sync: JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"lines":[],"favorites":[]}')
  };

  const CARRIER_BRANDS = [
    { match: ["세븐모바일", "7모바일", "sk7"], code: "7M", bg: "#E11D48" },
    { match: ["m모바일", "엠모바일", "ktm"], code: "KTm", bg: "#DC2626" },
    { match: ["유모바일", "u+유모바일", "알뜰모바일"], code: "U+", bg: "#DB2777" },
    { match: ["헬로모바일", "lg헬로"], code: "Hello", bg: "#EF4444" },
    { match: ["리브모바일", "liiv", "kb"], code: "KB", bg: "#D97706" },
    { match: ["토스모바일", "toss"], code: "Toss", bg: "#2563EB" },
    { match: ["프리티", "freet"], code: "freeT", bg: "#0284C7" },
    { match: ["모빙", "mobing"], code: "Mob", bg: "#7C3AED" },
    { match: ["이야기", "eyagi"], code: "이야기", bg: "#059669" },
    { match: ["티플러스", "tplus"], code: "T+", bg: "#EA580C" },
    { match: ["에이모바일", "a모바일", "amobile"], code: "A+", bg: "#0D9488" },
    { match: ["스마텔", "smartel"], code: "SM", bg: "#4F46E5" },
    { match: ["아이즈", "eyes"], code: "EY", bg: "#0369A1" },
    { match: ["스카이라이프", "skylife"], code: "SKY", bg: "#B91C1C" },
    { match: ["인스", "ins"], code: "INS", bg: "#6D28D9" },
    { match: ["핀다이렉트", "pindirect"], code: "PIN", bg: "#BE185D" },
    { match: ["슈가", "sugar"], code: "SG", bg: "#EC4899" },
    { match: ["조이텔", "joy"], code: "JOY", bg: "#16A34A" },
    { match: ["kg모바일", "kg"], code: "KG", bg: "#7E22CE" },
    { match: ["우리won", "우리"], code: "WR", bg: "#1D4ED8" }
  ];

  function getCarrierBrand(carrier = "", network = "") {
    const low = String(carrier).toLowerCase();
    for (const b of CARRIER_BRANDS) {
      if (b.match.some((m) => low.includes(m))) return b;
    }
    const netUp = String(network).toUpperCase();
    const bg = netUp.includes("SK") ? "#E11D48" : netUp.includes("KT") ? "#DC2626" : (netUp.includes("LG") || netUp.includes("U+")) ? "#DB2777" : "#334155";
    const code = String(carrier || "MV").replace(/[^가-힣A-Za-z0-9]/g, "").slice(0, 2) || "MV";
    return { code, bg };
  }

  function getNetClass(network = "") {
    const u = String(network).toUpperCase();
    if (u.includes("SK")) return "skt";
    if (u.includes("KT")) return "kt";
    if (u.includes("LG") || u.includes("U+")) return "lgu";
    return "";
  }

  function calcPeriodAvg(plan, months) {
    const m = Number(plan.monthly_price);
    if (!Number.isFinite(m)) return null;
    const reg = Number(plan.regular_price);
    const pm = Number(plan.promo_months || 0);
    if (plan.is_lifetime || pm <= 0 || !Number.isFinite(reg) || reg <= 0) return m;
    const promoM = Math.min(pm, months);
    const regM = Math.max(0, months - promoM);
    return Math.round((m * promoM + reg * regM) / months);
  }

  function formatWon(n) {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return "가격 확인 필요";
    return Number(n).toLocaleString() + "원";
  }

  function formatSpeedBadge(plan) {
    const kbps = Number(plan.qos_kbps || 0);
    if (kbps >= 5000) return `소진 후 ${kbps / 1000}Mbps (고화질)`;
    if (kbps >= 3000) return "소진 후 3Mbps (유튜브 무난)";
    if (kbps >= 1000) return "소진 후 1Mbps (일반 화질)";
    if (kbps >= 400) return "소진 후 400kbps (카톡·지도)";
    if (plan.after_speed) return `소진 후 ${plan.after_speed}`;
    return "";
  }

  function effectiveDataGb(plan) {
    const base = Number(plan.data_gb || 0);
    const daily = Number(plan.daily_gb || 0);
    return base + daily * 30;
  }

  async function pullFromD1() {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return;
    try {
      const res = await fetch("/api/sync", { headers: { Authorization: "Bearer " + token } });
      if (!res.ok) return;
      const json = await res.json();
      if (json.data) {
        state.sync = { lines: json.data.lines || [], favorites: json.data.favorites || [] };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sync));
        renderPlans();
        renderMyLines();
      }
      const chip = document.getElementById("userChip");
      const label = document.getElementById("userEmailLabel");
      const fb = document.getElementById("fallbackLoginBtn");
      if (chip && label) {
        label.textContent = json.email || "로그인됨";
        chip.classList.remove("hidden");
        fb?.classList.add("hidden");
      }
    } catch (_) {}
  }

  async function pushToD1() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sync));
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return;
    try {
      await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(state.sync)
      });
    } catch (_) {}
  }

  function initGoogleAuth() {
    const fb = document.getElementById("fallbackLoginBtn");
    document.getElementById("logoutBtn")?.addEventListener("click", () => {
      sessionStorage.removeItem(TOKEN_KEY);
      document.getElementById("userChip")?.classList.add("hidden");
      fb?.classList.remove("hidden");
    });

    const tryInit = () => {
      if (!window.google?.accounts?.id || !CLIENT_ID) return false;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: (resp) => {
          if (resp.credential) {
            sessionStorage.setItem(TOKEN_KEY, resp.credential);
            pullFromD1();
          }
        }
      });
      const slot = document.getElementById("g_id_signin_slot");
      if (slot && !sessionStorage.getItem(TOKEN_KEY)) {
        window.google.accounts.id.renderButton(slot, { theme: "outline", size: "medium", shape: "pill" });
        fb?.classList.add("hidden");
      }
      return true;
    };

    fb?.addEventListener("click", () => {
      if (!tryInit()) alert("Google 로그인 스크립트 로딩이 지연되었습니다. 잠시 후 다시 시도해 주세요.");
      else window.google.accounts.id.prompt();
    });

    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (tryInit() || tries > 15) clearInterval(timer);
    }, 400);

    if (sessionStorage.getItem(TOKEN_KEY)) pullFromD1();
  }

  /* 히어로 실시간 중앙값·기간별 요약 계산 */
  function updateHeroSummary() {
    const condEl = document.getElementById("summaryCondition");
    const countBadge = document.getElementById("summaryMatchCount");
    const medianEl = document.getElementById("summaryMedian");
    const totalEl = document.getElementById("summaryTotal");
    const avg6El = document.getElementById("periodAvg6");
    const avg12El = document.getElementById("periodAvg12");
    const avg24El = document.getElementById("periodAvg24");
    const totalCountEl = document.getElementById("statTotalCount");
    const carrierCountEl = document.getElementById("statCarrierCount");
    if (!medianEl) return;

    const minGb = Number(state.quickData || 0);
    const period = Number(state.quickPeriod || 12);
    const pool = state.plans.filter((p) => p.monthly_price !== null && effectiveDataGb(p) >= minGb);

    const carriers = new Set(state.plans.map((p) => p.carrier));
    if (totalCountEl) totalCountEl.textContent = state.plans.length.toLocaleString() + "개";
    if (carrierCountEl) carrierCountEl.textContent = carriers.size + "곳";
    if (condEl) condEl.textContent = `${minGb > 0 ? minGb + "GB 이상" : "전체 용량"} · ${period}개월 사용 시 월평균 중앙값`;
    if (countBadge) countBadge.textContent = `${pool.length.toLocaleString()}건 집계`;

    const medianOf = (arr) => {
      if (!arr.length) return null;
      const s = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
    };

    const m6 = medianOf(pool.map((p) => calcPeriodAvg(p, 6)).filter((v) => v !== null));
    const m12 = medianOf(pool.map((p) => calcPeriodAvg(p, 12)).filter((v) => v !== null));
    const m24 = medianOf(pool.map((p) => calcPeriodAvg(p, 24)).filter((v) => v !== null));
    const activeMed = period === 6 ? m6 : period === 24 ? m24 : m12;

    medianEl.textContent = activeMed !== null ? `월 ${activeMed.toLocaleString()}원` : "집계 중";
    totalEl.textContent = activeMed !== null ? `${period}개월 예상 총액 ${(activeMed * period).toLocaleString()}원 (유심비·사은품 제외)` : "";
    if (avg6El) avg6El.textContent = m6 !== null ? `월 ${m6.toLocaleString()}원` : "-";
    if (avg12El) avg12El.textContent = m12 !== null ? `월 ${m12.toLocaleString()}원` : "-";
    if (avg24El) avg24El.textContent = m24 !== null ? `월 ${m24.toLocaleString()}원` : "-";

    document.querySelectorAll(".period-box").forEach((box) => {
      box.classList.toggle("active", Number(box.getAttribute("data-pbox")) === period);
    });
  }

  function getFilteredPlans() {
    const q = state.search.trim().toLowerCase();
    const list = state.plans.filter((p) => {
      if (p.monthly_price === null) return false;
      const price = Number(p.monthly_price);
      if (state.tab === "lifetime" && !p.is_lifetime) return false;
      if (state.tab === "promo" && p.is_lifetime) return false;
      if (state.tab === "ultra" && price > 3000) return false;
      if (state.tab === "under10k" && price > 10000) return false;
      if (state.tab === "fav" && !state.sync.favorites.includes(p.id)) return false;

      if (state.network !== "all" && p.network !== state.network) return false;

      const gb = effectiveDataGb(p);
      if (state.dataRange === "lte7" && (gb <= 0 || gb > 7)) return false;
      if (state.dataRange === "7to30" && (gb <= 7 || gb > 30)) return false;
      if (state.dataRange === "gt30" && gb <= 30) return false;
      if (state.dataRange === "gte3" && gb < 3) return false;
      if (state.dataRange === "gte15" && gb < 15) return false;
      if (state.dataRange === "gte100" && gb < 100) return false;

      if (state.speed > 0 && Number(p.qos_kbps || 0) < state.speed) return false;

      if (q) {
        const hay = `${p.name} ${p.carrier} ${p.network} ${p.data_summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (state.sort === "avg12_asc") return (calcPeriodAvg(a, 12) ?? 999999) - (calcPeriodAvg(b, 12) ?? 999999);
      if (state.sort === "data_desc") return effectiveDataGb(b) - effectiveDataGb(a);
      if (state.sort === "per_gb_asc") {
        const ga = effectiveDataGb(a) > 0 ? a.monthly_price / effectiveDataGb(a) : 999999;
        const gb = effectiveDataGb(b) > 0 ? b.monthly_price / effectiveDataGb(b) : 999999;
        return ga - gb;
      }
      return a.monthly_price - b.monthly_price;
    });
    return list;
  }

  function renderPlans() {
    const listEl = document.getElementById("planList");
    const countEl = document.getElementById("resultsCount");
    const moreWrap = document.getElementById("loadMoreWrap");
    if (!listEl) return;

    const allFiltered = getFilteredPlans();
    if (countEl) countEl.innerHTML = `조건에 맞는 요금제 <strong>${allFiltered.length.toLocaleString()}개</strong>`;

    const slice = allFiltered.slice(0, state.visibleCount);
    if (!slice.length) {
      listEl.className = "plan-grid";
      listEl.innerHTML = `<div class="card"><p style="margin:0;color:var(--muted);">선택하신 조건에 맞는 요금제가 없습니다. 필터를 초기화하거나 조건을 넓혀 보세요.</p></div>`;
      moreWrap?.classList.add("hidden");
      return;
    }

    if (state.view === "table") {
      listEl.className = "table-wrap";
      listEl.innerHTML = `
        <table class="plan-table">
          <thead>
            <tr>
              <th>통신사 · 망</th>
              <th>요금제명</th>
              <th>데이터 · 소진 후 속도</th>
              <th>통화 · 문자</th>
              <th>월 표시요금</th>
              <th>할인 조건</th>
              <th>12개월 월평균</th>
              <th>비교 · 신청</th>
            </tr>
          </thead>
          <tbody>
            ${slice.map((p) => {
              const avg12 = calcPeriodAvg(p, 12);
              const compared = state.compareIds.includes(p.id);
              const condText = p.is_lifetime ? "평생할인" : (p.promo_months ? `${p.promo_months}개월 후 ${formatWon(p.regular_price)}` : "기간할인");
              return `
                <tr>
                  <td><strong>${p.carrier}</strong> <span class="net-pill ${getNetClass(p.network)}">${p.network}</span></td>
                  <td><strong>${p.name}</strong></td>
                  <td>${p.data_summary}${p.after_speed ? ` <span class="speed-tag">${p.after_speed}</span>` : ""}</td>
                  <td>${[p.voice_text, p.sms_text].filter(Boolean).join(" · ") || "상세 확인"}</td>
                  <td class="td-price">월 ${formatWon(p.monthly_price)}</td>
                  <td>${condText}</td>
                  <td><strong>월 ${formatWon(avg12)}</strong></td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn-icon ${compared ? "compared" : ""}" data-cmp="${p.id}">⇄</button>
                    <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-link" style="margin-left:8px;">공식 ↗</a>
                  </td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>`;
    } else {
      listEl.className = "plan-grid";
      listEl.innerHTML = slice.map((p) => {
        const fav = state.sync.favorites.includes(p.id);
        const compared = state.compareIds.includes(p.id);
        const brand = getCarrierBrand(p.carrier, p.network);
        const speedLabel = formatSpeedBadge(p);
        const avg12 = calcPeriodAvg(p, 12);
        const voiceSms = [p.voice_text, p.sms_text].filter(Boolean).join(" · ") || "통화·문자 상세 페이지 확인";
        const afterText = p.is_lifetime
          ? "평생 할인 유지"
          : (p.promo_months ? `${p.promo_months}개월 후 월 ${formatWon(p.regular_price)}` : "할인 종료 후 요금 별도 확인");
        return `
          <article class="card">
            <div class="card-top">
              <div class="carrier-identity">
                <span class="carrier-emblem" style="background:${brand.bg}">${brand.code}</span>
                <span class="carrier-name">${p.carrier}</span>
              </div>
              <div class="badges-right">
                <span class="net-pill ${getNetClass(p.network)}">${p.network}</span>
                ${p.generation ? `<span class="gen-pill">${p.generation}</span>` : ""}
              </div>
            </div>
            <h3 class="plan-title">${p.name}</h3>
            <div class="spec-box">
              <div class="spec-main">
                <span class="data-strong">${p.data_summary}</span>
                ${speedLabel ? `<span class="speed-tag">${speedLabel}</span>` : ""}
              </div>
              <div class="spec-sub">
                <span>${voiceSms}</span>
              </div>
            </div>
            <div class="price-block">
              <div class="price-row">
                <span class="price">월 ${formatWon(p.monthly_price)}</span>
                <span class="discount-badge ${p.is_lifetime ? "life" : "promo"}">${p.is_lifetime ? "평생할인" : (p.promo_months ? `${p.promo_months}개월 할인` : "기간할인")}</span>
              </div>
              <div class="price-meta">
                <span>${afterText}</span>
                <span>12개월 평균 <strong>월 ${formatWon(avg12)}</strong></span>
              </div>
            </div>
            <div class="card-actions">
              <button type="button" class="btn-icon ${fav ? "saved" : ""}" data-fav="${p.id}">${fav ? "★" : "☆"}</button>
              <button type="button" class="btn-icon ${compared ? "compared" : ""}" data-cmp="${p.id}">${compared ? "비교중" : "⇄ 비교"}</button>
              <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply">공식 상품 보기 ↗</a>
            </div>
          </article>`;
      }).join("");
    }

    if (moreWrap) {
      if (allFiltered.length > state.visibleCount) {
        moreWrap.classList.remove("hidden");
        const remain = allFiltered.length - state.visibleCount;
        const btn = document.getElementById("loadMoreBtn");
        if (btn) btn.textContent = `요금제 더 보기 (${remain.toLocaleString()}개 남음)`;
      } else {
        moreWrap.classList.add("hidden");
      }
    }

    listEl.querySelectorAll("[data-fav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-fav");
        const idx = state.sync.favorites.indexOf(id);
        if (idx >= 0) state.sync.favorites.splice(idx, 1);
        else state.sync.favorites.push(id);
        pushToD1();
        renderPlans();
      });
    });

    listEl.querySelectorAll("[data-cmp]").forEach((btn) => {
      btn.addEventListener("click", () => toggleCompare(btn.getAttribute("data-cmp")));
    });
  }

  /* 비교함 (최대 3개) */
  function toggleCompare(id) {
    const idx = state.compareIds.indexOf(id);
    if (idx >= 0) {
      state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 3) {
        alert("비교함은 최대 3개까지 담을 수 있습니다.");
        return;
      }
      state.compareIds.push(id);
    }
    updateCompareUI();
    renderPlans();
  }

  function updateCompareUI() {
    const cnt = state.compareIds.length;
    const hCnt = document.getElementById("headerCompareCount");
    const bCnt = document.getElementById("compareBarCount");
    const bar = document.getElementById("compareBar");
    const chips = document.getElementById("compareBarItems");
    if (hCnt) hCnt.textContent = String(cnt);
    if (bCnt) bCnt.textContent = String(cnt);
    if (bar) bar.classList.toggle("hidden", cnt === 0);
    if (chips) {
      chips.innerHTML = state.compareIds.map((id) => {
        const p = state.plans.find((x) => x.id === id);
        if (!p) return "";
        return `<span class="cmp-chip">${p.carrier} · ${p.name.slice(0, 14)} <button type="button" data-rm-cmp="${id}">×</button></span>`;
      }).join("");
      chips.querySelectorAll("[data-rm-cmp]").forEach((b) => {
        b.addEventListener("click", () => toggleCompare(b.getAttribute("data-rm-cmp")));
      });
    }
  }

  function openCompareModal() {
    const modal = document.getElementById("compareModal");
    const body = document.getElementById("compareModalBody");
    if (!modal || !body) return;
    const items = state.compareIds.map((id) => state.plans.find((p) => p.id === id)).filter(Boolean);
    if (!items.length) {
      body.innerHTML = "<p>비교함에 담긴 요금제가 없습니다. 각 요금제 카드에서 <strong>⇄ 비교</strong> 버튼을 눌러 최대 3개까지 담아 보세요.</p>";
    } else {
      const rows = [
        ["통신사 · 망", (p) => `${p.carrier} (${p.network}${p.generation ? " · " + p.generation : ""})`],
        ["월 표시요금", (p) => `<strong style="color:var(--primary);font-size:1.05rem;">월 ${formatWon(p.monthly_price)}</strong>`],
        ["할인 조건", (p) => p.is_lifetime ? "평생할인" : (p.promo_months ? `${p.promo_months}개월 후 월 ${formatWon(p.regular_price)}` : "기간할인")],
        ["6개월 월평균 (총액)", (p) => { const a = calcPeriodAvg(p, 6); return `월 ${formatWon(a)} (총 ${(a * 6).toLocaleString()}원)`; }],
        ["12개월 월평균 (총액)", (p) => { const a = calcPeriodAvg(p, 12); return `<strong>월 ${formatWon(a)}</strong> (총 ${(a * 12).toLocaleString()}원)`; }],
        ["24개월 월평균 (총액)", (p) => { const a = calcPeriodAvg(p, 24); return `월 ${formatWon(a)} (총 ${(a * 24).toLocaleString()}원)`; }],
        ["데이터", (p) => p.data_summary],
        ["소진 후 속도", (p) => formatSpeedBadge(p) || "표기 없음"],
        ["통화 · 문자", (p) => [p.voice_text, p.sms_text].filter(Boolean).join(" · ") || "상세 확인"],
        ["공식 신청", (p) => `<a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply" style="display:inline-block;padding:6px 12px;">공식 페이지 ↗</a>`]
      ];
      body.innerHTML = `
        <table class="article-table" style="margin:0;">
          <thead><tr><th>항목</th>${items.map((p) => `<th>${p.name}</th>`).join("")}</tr></thead>
          <tbody>
            ${rows.map(([label, fn]) => `<tr><th>${label}</th>${items.map((p) => `<td>${fn(p)}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>`;
    }
    modal.classList.remove("hidden");
  }

  function renderDealsTop12() {
    const el = document.getElementById("dealsTop12");
    if (!el) return;
    const sorted = state.plans.filter((p) => p.monthly_price !== null).sort((a, b) => a.monthly_price - b.monthly_price).slice(0, 12);
    if (!sorted.length) {
      el.innerHTML = "<p>실시간 특가 요금제를 불러오는 중입니다.</p>";
      return;
    }
    el.innerHTML = sorted.map((p, i) => {
      const brand = getCarrierBrand(p.carrier, p.network);
      const avg12 = calcPeriodAvg(p, 12);
      return `
      <article class="card">
        <div class="card-top">
          <div class="carrier-identity">
            <span class="carrier-emblem" style="background:${brand.bg}">${brand.code}</span>
            <span class="carrier-name">${p.carrier}</span>
          </div>
          <span class="net-pill ${getNetClass(p.network)}">TOP ${i + 1} · ${p.network}</span>
        </div>
        <h3 class="plan-title">${p.name}</h3>
        <div class="spec-box">
          <div class="spec-main">
            <span class="data-strong">${p.data_summary}</span>
            ${formatSpeedBadge(p) ? `<span class="speed-tag">${formatSpeedBadge(p)}</span>` : ""}
          </div>
        </div>
        <div class="price-block">
          <div class="price-row">
            <span class="price">월 ${formatWon(p.monthly_price)}</span>
            <span class="discount-badge ${p.is_lifetime ? "life" : "promo"}">${p.is_lifetime ? "평생할인" : "기간할인"}</span>
          </div>
          <div class="price-meta"><span>12개월 평균 <strong>월 ${formatWon(avg12)}</strong></span></div>
        </div>
        <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply" style="margin-top:auto;">공식 상품 보기 ↗</a>
      </article>`;
    }).join("");
  }

  function renderCarriers() {
    const el = document.getElementById("carrierGrid");
    if (!el) return;
    const map = new Map();
    for (const p of state.plans) {
      if (state.carrierNet !== "all" && p.network !== state.carrierNet) continue;
      const key = `${p.network}__${p.carrier}`;
      const cur = map.get(key) || { network: p.network, carrier: p.carrier, count: 0, minPrice: Infinity };
      cur.count += 1;
      if (p.monthly_price !== null) cur.minPrice = Math.min(cur.minPrice, p.monthly_price);
      map.set(key, cur);
    }
    const list = [...map.values()].sort((a, b) => b.count - a.count);
    if (!list.length) {
      el.innerHTML = "<p>해당 통신망의 통신사 정보를 불러오는 중입니다.</p>";
      return;
    }
    el.innerHTML = list.map((c) => {
      const brand = getCarrierBrand(c.carrier, c.network);
      return `
      <article class="card">
        <div class="card-top">
          <div class="carrier-identity">
            <span class="carrier-emblem" style="background:${brand.bg}">${brand.code}</span>
            <strong style="font-size:1.02rem;">${c.carrier}</strong>
          </div>
          <span class="net-pill ${getNetClass(c.network)}">${c.network}</span>
        </div>
        <div class="spec-box">
          <div class="spec-main">
            <span>등록 요금제 <strong>${c.count}개</strong></span>
            <span class="speed-tag">최저 월 ${c.minPrice === Infinity ? "-" : c.minPrice.toLocaleString() + "원"}</span>
          </div>
        </div>
      </article>`;
    }).join("");
  }

  function renderMyLines() {
    const listEl = document.getElementById("myLinesList");
    if (!listEl) return;
    const lines = state.sync.lines || [];
    if (!lines.length) {
      listEl.innerHTML = `<p style="margin:0;font-size:0.86rem;color:var(--muted);">등록된 회선이 없습니다. 할인 종료일을 기록하면 남은 D-Day를 계산해 드립니다.</p>`;
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    listEl.innerHTML = lines.map((l, idx) => {
      const end = new Date(l.endDate);
      const diff = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
      const dday = Number.isNaN(diff) ? "" : (diff > 0 ? `D-${diff}` : diff === 0 ? "D-Day" : `D+${Math.abs(diff)}`);
      return `
        <div class="line-item">
          <div>
            <strong>${l.name}</strong>
            <div style="font-size:0.8rem;color:var(--muted);">종료일 ${l.endDate}${l.fee ? ` · 월 ${Number(l.fee).toLocaleString()}원` : ""}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            ${dday ? `<span class="dday-pill">${dday}</span>` : ""}
            <button type="button" class="btn-link" data-del-line="${idx}" style="color:#ef4444;">삭제</button>
          </div>
        </div>`;
    }).join("");
    listEl.querySelectorAll("[data-del-line]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sync.lines.splice(Number(btn.getAttribute("data-del-line")), 1);
        pushToD1();
        renderMyLines();
      });
    });
  }

  function initCalculators() {
    document.getElementById("runSsalmeokBtn")?.addEventListener("click", () => {
      const monthly = Number(document.getElementById("calcMonthly").value || 0);
      const promoM = Number(document.getElementById("calcPromoMonths").value || 7);
      const afterFee = Number(document.getElementById("calcAfterFee").value || monthly);
      const holdM = Number(document.getElementById("calcMonths").value || 7);
      const usim = Number(document.getElementById("calcUsim").value || 0);
      const gift = Number(document.getElementById("calcGift").value || 0);
      const rate = Number(document.getElementById("calcGiftRate").value || 100) / 100;

      const pM = Math.min(promoM, holdM);
      const rM = Math.max(0, holdM - pM);
      const commTotal = monthly * pM + afterFee * rM + usim;
      const realGift = Math.round(gift * rate);
      const net = realGift - commTotal;
      const avgMonthly = holdM > 0 ? Math.round(commTotal / holdM) : 0;

      document.getElementById("ssalmeokResult").innerHTML =
        `${holdM}개월 순수 납부액 <strong>${commTotal.toLocaleString()}원</strong> (월평균 ${avgMonthly.toLocaleString()}원)<br>` +
        `사은품 실가치(${realGift.toLocaleString()}원) 반영 시 예상 순실익: <strong>${net >= 0 ? "+" : ""}${net.toLocaleString()}원</strong>`;
    });

    document.getElementById("runSavingsBtn")?.addEventListener("click", () => {
      const curFee = Number(document.getElementById("curMonthlyFee").value || 0);
      const newFee = Number(document.getElementById("newMonthlyFee").value || 0);
      const months = Number(document.getElementById("saveMonths").value || 12);
      const saved = (curFee - newFee) * months;
      document.getElementById("savingsResult").innerHTML =
        `${months}개월 동안 매달 <strong>${(curFee - newFee).toLocaleString()}원</strong>, 총 <strong>${saved.toLocaleString()}원</strong>을 아낄 수 있습니다.`;
    });

    document.getElementById("runPortingBtn")?.addEventListener("click", () => {
      const val = document.getElementById("openDate").value;
      if (!val) return;
      const d = new Date(val);
      d.setDate(d.getDate() + 90);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      document.getElementById("portingResult").textContent =
        `개통일 기준 90일 뒤인 ${y}-${m}-${day}부터 일반 번호이동이 가능합니다.`;
    });

    document.getElementById("addLineBtn")?.addEventListener("click", () => {
      const name = document.getElementById("lineName").value.trim();
      const endDate = document.getElementById("lineEndDate").value;
      const fee = document.getElementById("lineFee").value;
      if (!name || !endDate) { alert("회선명과 할인 종료일을 입력해 주세요."); return; }
      state.sync.lines = state.sync.lines || [];
      state.sync.lines.push({ name, endDate, fee });
      document.getElementById("lineName").value = "";
      pushToD1();
      renderMyLines();
    });
    renderMyLines();
  }

  async function loadPlans() {
    let plans = [];
    try {
      const res = await fetch("/data/plans-live.json");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.plans) && data.plans.length) plans = data.plans;
      }
    } catch (_) {}

    if (!plans.length) {
      try {
        const res2 = await fetch("/api/plans-live");
        if (res2.ok) {
          const data2 = await res2.json();
          if (Array.isArray(data2.plans)) plans = data2.plans;
        }
      } catch (_) {}
    }

    state.plans = plans;
    updateHeroSummary();
    renderPlans();
    renderDealsTop12();
    renderCarriers();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-qdata]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-qdata]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.quickData = Number(b.getAttribute("data-qdata"));
        updateHeroSummary();
      });
    });
    document.querySelectorAll("[data-qperiod]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-qperiod]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.quickPeriod = Number(b.getAttribute("data-qperiod"));
        updateHeroSummary();
      });
    });
    document.getElementById("applyQuickFilterBtn")?.addEventListener("click", () => {
      const map = { 0: "all", 3: "gte3", 7: "7to30", 15: "gte15", 100: "gte100" };
      state.dataRange = map[state.quickData] || "all";
      state.sort = "avg12_asc";
      state.visibleCount = PAGE_SIZE;
      const sortEl = document.getElementById("sortSelect");
      if (sortEl) sortEl.value = "avg12_asc";
      document.querySelectorAll("[data-drange]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-drange") === state.dataRange));
      renderPlans();
      document.getElementById("explorerSection")?.scrollIntoView({ behavior: "smooth" });
    });

    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-tab]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.tab = b.getAttribute("data-tab");
        state.visibleCount = PAGE_SIZE;
        renderPlans();
      });
    });
    document.querySelectorAll("[data-net]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-net]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.network = b.getAttribute("data-net");
        state.visibleCount = PAGE_SIZE;
        renderPlans();
      });
    });
    document.querySelectorAll("[data-drange]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-drange]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.dataRange = b.getAttribute("data-drange");
        state.visibleCount = PAGE_SIZE;
        renderPlans();
      });
    });
    document.querySelectorAll("[data-speed]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-speed]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.speed = Number(b.getAttribute("data-speed") || 0);
        state.visibleCount = PAGE_SIZE;
        renderPlans();
      });
    });
    document.getElementById("planSearchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      state.visibleCount = PAGE_SIZE;
      renderPlans();
    });
    document.getElementById("sortSelect")?.addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderPlans();
    });
    document.querySelectorAll("[data-view]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-view]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.view = b.getAttribute("data-view");
        renderPlans();
      });
    });
    document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
      state.tab = "all"; state.network = "all"; state.dataRange = "all"; state.speed = 0; state.search = ""; state.visibleCount = PAGE_SIZE;
      const inp = document.getElementById("planSearchInput");
      if (inp) inp.value = "";
      document.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-tab") === "all"));
      document.querySelectorAll("[data-net]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-net") === "all"));
      document.querySelectorAll("[data-drange]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-drange") === "all"));
      document.querySelectorAll("[data-speed]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-speed") === "0"));
      renderPlans();
    });
    document.getElementById("loadMoreBtn")?.addEventListener("click", () => {
      state.visibleCount += PAGE_SIZE;
      renderPlans();
    });
    document.querySelectorAll("[data-cnet]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-cnet]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.carrierNet = b.getAttribute("data-cnet");
        renderCarriers();
      });
    });

    document.getElementById("headerCompareBtn")?.addEventListener("click", openCompareModal);
    document.getElementById("openCompareModalBtn")?.addEventListener("click", openCompareModal);
    document.getElementById("closeCompareModalBtn")?.addEventListener("click", () => document.getElementById("compareModal")?.classList.add("hidden"));
    document.getElementById("compareModal")?.addEventListener("click", (e) => {
      if (e.target.id === "compareModal") e.target.classList.add("hidden");
    });
    document.getElementById("clearCompareBtn")?.addEventListener("click", () => {
      state.compareIds = [];
      updateCompareUI();
      renderPlans();
    });

    initGoogleAuth();
    initCalculators();
    loadPlans();
  });
})();
