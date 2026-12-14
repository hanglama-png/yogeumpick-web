(() => {
  const CLIENT_ID = document.querySelector('meta[name="google-oauth-client-id"]')?.content || "";
  const STORAGE_KEY = "yogeumpick_local_sync_v5";
  const TOKEN_KEY = "yogeumpick_id_token";
  const PAGE_SIZE = 36;
  const MAJOR_SUBSIDIARIES = ["sk세븐모바일", "kt엠모바일", "kt스카이라이프", "u+유모바일", "lg헬로모바일"];

  let state = {
    plans: [],
    carriersMeta: [],
    tab: "all",
    network: "all",
    generation: "all",
    carrierFilter: "all",
    dataRange: "all",
    voiceFilter: "all",
    maxPrice: 0,
    speed: 0,
    search: "",
    sort: "price_asc",
    view: "card",
    quickData: 15,
    quickPeriod: 12,
    visibleCount: PAGE_SIZE,
    compareIds: [],
    carrierNet: "all",
    carrierSearch: "",
    sync: JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"lines":[],"favorites":[]}')
  };

  function showToast(msg) {
    const el = document.getElementById("toastMsg");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(window.__ypToastTimer);
    window.__ypToastTimer = setTimeout(() => el.classList.add("hidden"), 2400);
  }

  function normKey(s = "") {
    return String(s).toLowerCase().replace(/[^가-힣a-z0-9]/g, "");
  }

  function findCarrierMeta(carrierName = "") {
    const key = normKey(carrierName);
    if (!key) return null;
    for (const c of state.carriersMeta) {
      if (normKey(c.name) === key) return c;
      const parts = String(c.aliases || "").split("|").map(normKey);
      if (parts.some((p) => p && (p === key || key.includes(p) || p.includes(key)))) return c;
    }
    return null;
  }

  function renderCarrierLogoHtml(carrierName = "", network = "", large = false) {
    const meta = findCarrierMeta(carrierName);
    const netUp = String(network).toUpperCase();
    const bg = netUp.includes("SK") ? "#E11D48" : netUp.includes("KT") ? "#DC2626" : (netUp.includes("LG") || netUp.includes("U+")) ? "#DB2777" : "#2154DB";
    const shortName = String(carrierName || "알뜰폰").slice(0, 5);
    if (meta && meta.logo) {
      const localSrc = meta.logo;
      const remoteSrc = "https://www.mvnopick.com" + meta.logo;
      return `
        <span class="carrier-logo-box ${large ? "carrier-logo-lg" : ""}" title="${carrierName}">
          <img class="carrier-logo-img" src="${localSrc}" alt="${carrierName} 로고" loading="lazy"
            onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${remoteSrc}';}else{this.parentElement.outerHTML='<span class=\'carrier-wordmark\' style=\'background:${bg}\'>${shortName}</span>';}">
        </span>`;
    }
    return `<span class="carrier-wordmark" style="background:${bg}">${shortName}</span>`;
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
    return Number(plan.data_gb || 0) + Number(plan.daily_gb || 0) * 30;
  }

  function isMajorSubsidiary(carrier = "") {
    const low = String(carrier).toLowerCase();
    return MAJOR_SUBSIDIARIES.some((m) => low.includes(m));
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
      if (!tryInit()) alert("Google 로그인 로딩이 지연되었습니다. 잠시 후 다시 시도해 주세요.");
      else window.google.accounts.id.prompt();
    });
    let tries = 0;
    const timer = setInterval(() => { tries += 1; if (tryInit() || tries > 15) clearInterval(timer); }, 400);
    if (sessionStorage.getItem(TOKEN_KEY)) pullFromD1();
  }

  function populateCarrierDropdown() {
    const sel = document.getElementById("carrierFilterSelect");
    if (!sel) return;
    const counts = new Map();
    for (const p of state.plans) counts.set(p.carrier, (counts.get(p.carrier) || 0) + 1);
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    sel.innerHTML = `<option value="all">모든 통신사 (${sorted.length}곳)</option>` +
      sorted.map(([name, cnt]) => `<option value="${name}">${name} (${cnt})</option>`).join("");
    if (state.carrierFilter !== "all") sel.value = state.carrierFilter;
  }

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
    if (condEl) condEl.textContent = `${minGb > 0 ? minGb + "GB 이상" : "전체 용량"} · ${period}개월 월평균 중앙값`;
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

  /* 인기 구간별 실시간 최저가 스포트라이트 */
  function renderSpotlights() {
    const el = document.getElementById("spotlightGrid");
    if (!el || !state.plans.length) return;
    const pickBest = (fn) => state.plans.filter((p) => p.monthly_price !== null && fn(p)).sort((a, b) => calcPeriodAvg(a, 12) - calcPeriodAvg(b, 12))[0];
    const picks = [
      { label: "가볍게 · 7GB+ & 1Mbps+", plan: pickBest((p) => effectiveDataGb(p) >= 7 && p.qos_kbps >= 1000) },
      { label: "출퇴근 국룰 · 15GB+ & 3Mbps+", plan: pickBest((p) => effectiveDataGb(p) >= 15 && p.qos_kbps >= 3000) },
      { label: "대용량 고화질 · 70GB+ & 5Mbps", plan: pickBest((p) => effectiveDataGb(p) >= 70 && p.qos_kbps >= 5000) }
    ].filter((x) => x.plan);

    el.innerHTML = picks.map(({ label, plan }) => `
      <article class="spotlight-card" data-detail-id="${plan.id}">
        <span class="spot-kicker">${label}</span>
        <div class="carrier-identity">
          ${renderCarrierLogoHtml(plan.carrier, plan.network)}
          <span class="net-pill ${getNetClass(plan.network)}">${plan.network}</span>
        </div>
        <div class="spot-title">${plan.name}</div>
        <div style="font-size:0.8rem;color:var(--muted);">${plan.data_summary}${plan.after_speed ? " · " + plan.after_speed : ""}</div>
        <div class="spot-bottom">
          <span class="spot-price">월 ${formatWon(plan.monthly_price)}</span>
          <span style="font-size:0.78rem;color:var(--text-sub);font-weight:700;">12개월 평균 ${formatWon(calcPeriodAvg(plan, 12))} →</span>
        </div>
      </article>`).join("");

    el.querySelectorAll("[data-detail-id]").forEach((card) => {
      card.addEventListener("click", () => openDetailModal(card.getAttribute("data-detail-id")));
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
      if (state.tab === "major" && !isMajorSubsidiary(p.carrier)) return false;
      if (state.tab === "fav" && !state.sync.favorites.includes(p.id)) return false;

      if (state.network !== "all" && p.network !== state.network) return false;
      if (state.generation !== "all" && p.generation !== state.generation) return false;
      if (state.carrierFilter !== "all" && p.carrier !== state.carrierFilter) return false;
      if (state.maxPrice > 0 && price > state.maxPrice) return false;

      if (state.voiceFilter === "unlimited" && !String(p.voice_text || "").includes("기본")) return false;
      if (state.voiceFilter === "100") {
        const vt = String(p.voice_text || "");
        const m = vt.match(/([0-9]+)/);
        if (!vt.includes("기본") && (!m || Number(m[1]) < 100)) return false;
      }

      const gb = effectiveDataGb(p);
      if (state.dataRange === "lte7" && (gb <= 0 || gb > 7)) return false;
      if (state.dataRange === "7to30" && (gb <= 7 || gb > 30)) return false;
      if (state.dataRange === "gt30" && gb <= 30) return false;
      if (state.dataRange === "gte3" && gb < 3) return false;
      if (state.dataRange === "gte15" && gb < 15) return false;
      if (state.dataRange === "gte100" && gb < 100) return false;

      if (state.speed > 0 && Number(p.qos_kbps || 0) < state.speed) return false;

      if (q) {
        const hay = `${p.name} ${p.carrier} ${p.network} ${p.data_summary} ${p.after_speed}`.toLowerCase();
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
      listEl.innerHTML = `<div class="card"><p style="margin:0;color:var(--muted);">선택하신 조건에 맞는 요금제가 없습니다. '조건 초기화'를 눌러 범위를 넓혀 보세요.</p></div>`;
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
              <th>상세 · 신청</th>
            </tr>
          </thead>
          <tbody>
            ${slice.map((p) => {
              const avg12 = calcPeriodAvg(p, 12);
              const compared = state.compareIds.includes(p.id);
              const condText = p.is_lifetime ? "평생할인" : (p.promo_months ? `${p.promo_months}개월 후 ${formatWon(p.regular_price)}` : "기간할인");
              return `
                <tr>
                  <td>
                    <div class="carrier-identity">
                      ${renderCarrierLogoHtml(p.carrier, p.network)}
                      <span class="net-pill ${getNetClass(p.network)}">${p.network}</span>
                    </div>
                  </td>
                  <td><button type="button" class="btn-link" data-detail="${p.id}" style="color:var(--text);text-align:left;">${p.name}</button></td>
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
                ${renderCarrierLogoHtml(p.carrier, p.network)}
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
              <button type="button" class="btn-icon ${fav ? "saved" : ""}" data-fav="${p.id}" title="찜하기">${fav ? "★" : "☆"}</button>
              <button type="button" class="btn-icon ${compared ? "compared" : ""}" data-cmp="${p.id}">${compared ? "비교중" : "⇄ 비교"}</button>
              <button type="button" class="btn-icon" data-detail="${p.id}">총액 상세</button>
              <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply">공식 ↗</a>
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
        if (idx >= 0) { state.sync.favorites.splice(idx, 1); showToast("찜 목록에서 제거했습니다."); }
        else { state.sync.favorites.push(id); showToast("찜 목록에 저장했습니다."); }
        pushToD1();
        renderPlans();
      });
    });
    listEl.querySelectorAll("[data-cmp]").forEach((btn) => {
      btn.addEventListener("click", () => toggleCompare(btn.getAttribute("data-cmp")));
    });
    listEl.querySelectorAll("[data-detail]").forEach((btn) => {
      btn.addEventListener("click", () => openDetailModal(btn.getAttribute("data-detail")));
    });
  }

  /* 요금제 상세·총액 분석 모달 */
  function openDetailModal(id) {
    const p = state.plans.find((x) => x.id === id);
    const modal = document.getElementById("detailModal");
    const body = document.getElementById("detailModalBody");
    if (!p || !modal || !body) return;
    const meta = findCarrierMeta(p.carrier);
    const a6 = calcPeriodAvg(p, 6);
    const a12 = calcPeriodAvg(p, 12);
    const a24 = calcPeriodAvg(p, 24);
    const hike = (!p.is_lifetime && p.regular_price > p.monthly_price) ? (p.regular_price - p.monthly_price) : 0;

    body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <div class="carrier-identity">
          ${renderCarrierLogoHtml(p.carrier, p.network, true)}
          <strong>${p.carrier}</strong>
          <span class="net-pill ${getNetClass(p.network)}">${p.network}</span>
          ${p.generation ? `<span class="gen-pill">${p.generation}</span>` : ""}
        </div>
        ${meta?.phone ? `<a href="tel:${meta.phone.replace(/[^0-9]/g, "")}" class="phone-call-link">고객센터 ${meta.phone}</a>` : ""}
      </div>
      <h3 style="margin:6px 0 12px;font-size:1.18rem;">${p.name}</h3>
      <div class="spec-box" style="margin-bottom:14px;">
        <div class="spec-main">
          <span class="data-strong">${p.data_summary}</span>
          ${formatSpeedBadge(p) ? `<span class="speed-tag">${formatSpeedBadge(p)}</span>` : ""}
        </div>
        <div class="spec-sub">
          <span>${[p.voice_text, p.sms_text].filter(Boolean).join(" · ") || "통화·문자 상세 확인"}</span>
          ${p.observed_date ? `<span>수집일 ${p.observed_date}</span>` : ""}
        </div>
      </div>

      ${hike > 0 ? `<div class="hike-alert">주의: ${p.promo_months ? p.promo_months + "개월 할인 종료 후" : "할인 종료 후"} 월 요금이 +${hike.toLocaleString()}원 인상되어 월 ${formatWon(p.regular_price)}이 청구됩니다.</div>` : ""}

      <table class="article-table" style="margin:12px 0;">
        <thead><tr><th>유지 기간</th><th>월평균 납부액</th><th>기간 총액</th></tr></thead>
        <tbody>
          <tr><td>6개월 유지</td><td><strong>월 ${formatWon(a6)}</strong></td><td>${(a6 * 6).toLocaleString()}원</td></tr>
          <tr><td>12개월 유지</td><td><strong style="color:var(--primary);">월 ${formatWon(a12)}</strong></td><td><strong>${(a12 * 12).toLocaleString()}원</strong></td></tr>
          <tr><td>24개월 유지</td><td><strong>월 ${formatWon(a24)}</strong></td><td>${(a24 * 24).toLocaleString()}원</td></tr>
        </tbody>
      </table>

      <ul class="check-list">
        <li>✓ 유심·eSIM 발급비와 배송비는 통신사 공식 신청 화면에서 별도 확인하세요.</li>
        <li>✓ 사은품·제휴카드 할인은 월 청구액에서 미리 차감하지 않았습니다.</li>
        <li>✓ 신규/번호이동 자격 및 최소 유지기간(90~100일)을 가입 전 확인하세요.</li>
      </ul>

      <div style="display:flex;gap:8px;margin-top:18px;">
        <button type="button" class="btn-icon" id="modalToggleCmpBtn">⇄ 비교함에 담기</button>
        <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply" style="padding:11px;">통신사 공식 페이지에서 가입 확인 ↗</a>
      </div>`;

    document.getElementById("modalToggleCmpBtn")?.addEventListener("click", () => {
      toggleCompare(p.id);
      modal.classList.add("hidden");
    });
    modal.classList.remove("hidden");
  }

  function toggleCompare(id) {
    const idx = state.compareIds.indexOf(id);
    if (idx >= 0) {
      state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 3) { showToast("비교함은 최대 3개까지 담을 수 있습니다."); return; }
      state.compareIds.push(id);
      showToast("비교함에 담았습니다.");
    }
    updateCompareUI();
    renderPlans();
  }

  function updateCompareUI() {
    const cnt = state.compareIds.length;
    ["headerCompareCount", "compareBarCount", "mobileCompareCount"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(cnt);
    });
    document.getElementById("compareBar")?.classList.toggle("hidden", cnt === 0);
    const chips = document.getElementById("compareBarItems");
    if (chips) {
      chips.innerHTML = state.compareIds.map((id) => {
        const p = state.plans.find((x) => x.id === id);
        if (!p) return "";
        return `<span class="cmp-chip">${p.carrier} · ${p.name.slice(0, 13)} <button type="button" data-rm-cmp="${id}">×</button></span>`;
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
      body.innerHTML = "<p>비교함에 담긴 요금제가 없습니다. 요금제 카드에서 <strong>⇄ 비교</strong> 버튼을 눌러 최대 3개까지 담아 보세요.</p>";
    } else {
      const rows = [
        ["통신사 · 망", (p) => `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${renderCarrierLogoHtml(p.carrier, p.network)}<span class="net-pill ${getNetClass(p.network)}">${p.network}</span></div>`],
        ["월 표시요금", (p) => `<strong style="color:var(--primary);font-size:1.05rem;">월 ${formatWon(p.monthly_price)}</strong>`],
        ["할인 조건", (p) => p.is_lifetime ? "평생할인" : (p.promo_months ? `${p.promo_months}개월 후 월 ${formatWon(p.regular_price)}` : "기간할인")],
        ["6개월 월평균 (총액)", (p) => { const a = calcPeriodAvg(p, 6); return `월 ${formatWon(a)} (${(a * 6).toLocaleString()}원)`; }],
        ["12개월 월평균 (총액)", (p) => { const a = calcPeriodAvg(p, 12); return `<strong>월 ${formatWon(a)}</strong> (${(a * 12).toLocaleString()}원)`; }],
        ["24개월 월평균 (총액)", (p) => { const a = calcPeriodAvg(p, 24); return `월 ${formatWon(a)} (${(a * 24).toLocaleString()}원)`; }],
        ["데이터", (p) => p.data_summary],
        ["소진 후 속도", (p) => formatSpeedBadge(p) || "표기 없음"],
        ["통화 · 문자", (p) => [p.voice_text, p.sms_text].filter(Boolean).join(" · ") || "상세 확인"],
        ["공식 신청", (p) => `<a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply" style="display:inline-block;padding:6px 12px;">공식 페이지 ↗</a>`]
      ];
      body.innerHTML = `
        <table class="article-table" style="margin:0;">
          <thead><tr><th>항목</th>${items.map((p) => `<th>${p.name}</th>`).join("")}</tr></thead>
          <tbody>${rows.map(([label, fn]) => `<tr><th>${label}</th>${items.map((p) => `<td>${fn(p)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>`;
    }
    modal.classList.remove("hidden");
  }

  function renderDealsTop12() {
    const el = document.getElementById("dealsTop12");
    if (!el) return;
    const sorted = state.plans.filter((p) => p.monthly_price !== null).sort((a, b) => a.monthly_price - b.monthly_price).slice(0, 12);
    if (!sorted.length) { el.innerHTML = "<p>실시간 특가 요금제를 불러오는 중입니다.</p>"; return; }
    el.innerHTML = sorted.map((p, i) => {
      const avg12 = calcPeriodAvg(p, 12);
      return `
      <article class="card">
        <div class="card-top">
          <div class="carrier-identity">${renderCarrierLogoHtml(p.carrier, p.network)}<span class="carrier-name">${p.carrier}</span></div>
          <span class="net-pill ${getNetClass(p.network)}">TOP ${i + 1} · ${p.network}</span>
        </div>
        <h3 class="plan-title">${p.name}</h3>
        <div class="spec-box">
          <div class="spec-main"><span class="data-strong">${p.data_summary}</span>${formatSpeedBadge(p) ? `<span class="speed-tag">${formatSpeedBadge(p)}</span>` : ""}</div>
        </div>
        <div class="price-block">
          <div class="price-row"><span class="price">월 ${formatWon(p.monthly_price)}</span><span class="discount-badge ${p.is_lifetime ? "life" : "promo"}">${p.is_lifetime ? "평생할인" : "기간할인"}</span></div>
          <div class="price-meta"><span>12개월 평균 <strong>월 ${formatWon(avg12)}</strong></span></div>
        </div>
        <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-apply" style="margin-top:auto;">공식 상품 보기 ↗</a>
      </article>`;
    }).join("");
  }

  function renderCarriers() {
    const el = document.getElementById("carrierGrid");
    if (!el) return;
    const planStats = new Map();
    for (const p of state.plans) {
      const k = normKey(p.carrier);
      const cur = planStats.get(k) || { count: 0, minPrice: Infinity, rawName: p.carrier };
      cur.count += 1;
      if (p.monthly_price !== null) cur.minPrice = Math.min(cur.minPrice, p.monthly_price);
      planStats.set(k, cur);
    }

    const q = state.carrierSearch.trim().toLowerCase();
    const list = state.carriersMeta.filter((c) => {
      if (state.carrierNet !== "all" && !(c.networks || []).includes(state.carrierNet)) return false;
      if (q && !`${c.name} ${c.aliases} ${c.phone}`.toLowerCase().includes(q)) return false;
      return true;
    }).map((c) => {
      const st = planStats.get(normKey(c.name)) || { count: 0, minPrice: Infinity, rawName: c.name };
      return { ...c, count: st.count, minPrice: st.minPrice, rawName: st.rawName };
    }).sort((a, b) => b.count - a.count);

    if (!list.length) { el.innerHTML = "<p>검색 조건에 맞는 통신사가 없습니다.</p>"; return; }
    el.innerHTML = list.map((c) => {
      const nets = (c.networks || []).map((n) => `<span class="net-pill ${getNetClass(n)}">${n}</span>`).join(" ");
      return `
      <article class="card">
        <div class="card-top">
          <div class="carrier-identity">
            ${renderCarrierLogoHtml(c.name, (c.networks || [])[0] || "", true)}
            <strong style="font-size:1rem;">${c.name}</strong>
          </div>
          <div class="badges-right">${nets}</div>
        </div>
        <div class="spec-box">
          <div class="spec-main">
            <span>수록 요금제 <strong>${c.count}개</strong></span>
            <span class="speed-tag">${c.minPrice === Infinity ? "수집 예정" : "최저 월 " + c.minPrice.toLocaleString() + "원"}</span>
          </div>
          ${c.phone ? `<div class="carrier-phone-row"><span>고객센터</span><a href="tel:${c.phone.replace(/[^0-9]/g, "")}" class="phone-call-link">📞 ${c.phone}</a></div>` : ""}
        </div>
        ${c.count > 0 ? `<a href="/?carrier=${encodeURIComponent(c.rawName)}" class="btn-apply" style="margin-top:auto;">이 통신사 요금제 ${c.count}개 보기 →</a>` : `<span style="font-size:0.8rem;color:var(--muted);margin-top:auto;">공식 안내 등록 통신사</span>`}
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
          <div><strong>${l.name}</strong><div style="font-size:0.8rem;color:var(--muted);">종료일 ${l.endDate}${l.fee ? ` · 월 ${Number(l.fee).toLocaleString()}원` : ""}</div></div>
          <div style="display:flex;align-items:center;gap:8px;">${dday ? `<span class="dday-pill">${dday}</span>` : ""}<button type="button" class="btn-link" data-del-line="${idx}" style="color:#ef4444;">삭제</button></div>
        </div>`;
    }).join("");
    listEl.querySelectorAll("[data-del-line]").forEach((btn) => {
      btn.addEventListener("click", () => { state.sync.lines.splice(Number(btn.getAttribute("data-del-line")), 1); pushToD1(); renderMyLines(); });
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
      document.getElementById("portingResult").textContent =
        `개통일 기준 90일 뒤인 ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}부터 일반 번호이동이 가능합니다.`;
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
      showToast("회선을 저장했습니다.");
    });
    renderMyLines();
  }

  function applyUrlParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("carrier")) state.carrierFilter = params.get("carrier");
    if (params.get("net")) state.network = params.get("net");
    if (params.get("tab")) state.tab = params.get("tab");
    if (params.get("sort")) state.sort = params.get("sort");
  }

  function syncFilterButtonsUI() {
    document.querySelectorAll("[data-tab]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-tab") === state.tab));
    document.querySelectorAll("[data-net]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-net") === state.network));
    document.querySelectorAll("[data-gen]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-gen") === state.generation));
    document.querySelectorAll("[data-drange]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-drange") === state.dataRange));
    document.querySelectorAll("[data-voice]").forEach((x) => x.classList.toggle("active", x.getAttribute("data-voice") === state.voiceFilter));
    document.querySelectorAll("[data-maxp]").forEach((x) => x.classList.toggle("active", Number(x.getAttribute("data-maxp")) === state.maxPrice));
    document.querySelectorAll("[data-speed]").forEach((x) => x.classList.toggle("active", Number(x.getAttribute("data-speed")) === state.speed));
    const sel = document.getElementById("carrierFilterSelect");
    if (sel) sel.value = state.carrierFilter;
    const sortEl = document.getElementById("sortSelect");
    if (sortEl) sortEl.value = state.sort;
  }

  async function loadAllData() {
    applyUrlParams();
    let plans = [];
    try {
      const [pRes, cRes] = await Promise.all([
        fetch("/data/plans-live.json"),
        fetch("/data/carriers-meta.json")
      ]);
      if (pRes.ok) {
        const d = await pRes.json();
        if (Array.isArray(d.plans)) plans = d.plans;
      }
      if (cRes.ok) {
        const cm = await cRes.json();
        if (Array.isArray(cm)) state.carriersMeta = cm;
      }
    } catch (_) {}

    if (!plans.length) {
      try {
        const res2 = await fetch("/api/plans-live");
        if (res2.ok) {
          const d2 = await res2.json();
          if (Array.isArray(d2.plans)) plans = d2.plans;
        }
      } catch (_) {}
    }

    state.plans = plans;
    populateCarrierDropdown();
    syncFilterButtonsUI();
    updateHeroSummary();
    renderSpotlights();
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
      syncFilterButtonsUI();
      renderPlans();
      document.getElementById("explorerSection")?.scrollIntoView({ behavior: "smooth" });
    });

    /* 모요 스타일 원클릭 프리셋 */
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-preset]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        const key = btn.getAttribute("data-preset");
        state.tab = "all"; state.network = "all"; state.generation = "all"; state.carrierFilter = "all";
        state.dataRange = "all"; state.voiceFilter = "all"; state.maxPrice = 0; state.speed = 0; state.visibleCount = PAGE_SIZE;
        if (key === "light") { state.dataRange = "lte7"; state.maxPrice = 5000; state.sort = "price_asc"; }
        else if (key === "commute") { state.dataRange = "gte15"; state.speed = 3000; state.sort = "avg12_asc"; }
        else if (key === "heavy") { state.dataRange = "gt30"; state.speed = 3000; state.sort = "avg12_asc"; }
        else if (key === "life10k") { state.tab = "lifetime"; state.maxPrice = 10000; state.sort = "price_asc"; }
        else if (key === "ultra") { state.tab = "ultra"; state.sort = "price_asc"; }
        else if (key === "major") { state.tab = "major"; state.sort = "avg12_asc"; }
        syncFilterButtonsUI();
        renderPlans();
        document.getElementById("explorerSection")?.scrollIntoView({ behavior: "smooth" });
      });
    });

    const bindGroup = (attr, prop, isNum = false) => {
      document.querySelectorAll(`[${attr}]`).forEach((b) => {
        b.addEventListener("click", () => {
          document.querySelectorAll(`[${attr}]`).forEach((x) => x.classList.remove("active"));
          b.classList.add("active");
          state[prop] = isNum ? Number(b.getAttribute(attr) || 0) : b.getAttribute(attr);
          state.visibleCount = PAGE_SIZE;
          renderPlans();
        });
      });
    };
    bindGroup("data-tab", "tab");
    bindGroup("data-net", "network");
    bindGroup("data-gen", "generation");
    bindGroup("data-drange", "dataRange");
    bindGroup("data-voice", "voiceFilter");
    bindGroup("data-maxp", "maxPrice", true);
    bindGroup("data-speed", "speed", true);

    document.getElementById("carrierFilterSelect")?.addEventListener("change", (e) => {
      state.carrierFilter = e.target.value;
      state.visibleCount = PAGE_SIZE;
      renderPlans();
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
      state.tab = "all"; state.network = "all"; state.generation = "all"; state.carrierFilter = "all";
      state.dataRange = "all"; state.voiceFilter = "all"; state.maxPrice = 0; state.speed = 0; state.search = ""; state.visibleCount = PAGE_SIZE;
      const inp = document.getElementById("planSearchInput");
      if (inp) inp.value = "";
      document.querySelectorAll("[data-preset]").forEach((x) => x.classList.remove("active"));
      syncFilterButtonsUI();
      renderPlans();
      showToast("필터를 초기화했습니다.");
    });
    document.getElementById("shareFilterBtn")?.addEventListener("click", () => {
      const p = new URLSearchParams();
      if (state.carrierFilter !== "all") p.set("carrier", state.carrierFilter);
      if (state.network !== "all") p.set("net", state.network);
      if (state.tab !== "all") p.set("tab", state.tab);
      if (state.sort !== "price_asc") p.set("sort", state.sort);
      const url = `${location.origin}${location.pathname}${p.toString() ? "?" + p.toString() : ""}`;
      navigator.clipboard?.writeText(url).then(() => showToast("현재 조건 링크를 복사했습니다.")).catch(() => showToast(url));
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
    document.getElementById("carrierSearchInput")?.addEventListener("input", (e) => {
      state.carrierSearch = e.target.value;
      renderCarriers();
    });

    ["headerCompareBtn", "openCompareModalBtn", "mobileCompareBtn"].forEach((id) => {
      document.getElementById(id)?.addEventListener("click", openCompareModal);
    });
    document.getElementById("closeCompareModalBtn")?.addEventListener("click", () => document.getElementById("compareModal")?.classList.add("hidden"));
    document.getElementById("compareModal")?.addEventListener("click", (e) => { if (e.target.id === "compareModal") e.target.classList.add("hidden"); });
    document.getElementById("closeDetailModalBtn")?.addEventListener("click", () => document.getElementById("detailModal")?.classList.add("hidden"));
    document.getElementById("detailModal")?.addEventListener("click", (e) => { if (e.target.id === "detailModal") e.target.classList.add("hidden"); });
    document.getElementById("clearCompareBtn")?.addEventListener("click", () => { state.compareIds = []; updateCompareUI(); renderPlans(); });

    initGoogleAuth();
    initCalculators();
    loadAllData();
  });
})();
