(function () {
  "use strict";

  const SUBSIDIARY_MAP = {
    "SK세븐모바일": { label: "SK 자회사", cls: "sub-skt" },
    "KT엠모바일": { label: "KT 자회사", cls: "sub-kt" },
    "KT스카이라이프": { label: "KT 자회사", cls: "sub-kt" },
    "U+유모바일": { label: "LG 자회사", cls: "sub-lgu" },
    "LG헬로모바일": { label: "LG 자회사", cls: "sub-lgu" },
  };

  const state = {
    plans: [],
    carriers: {},
    filtered: [],
    pageSize: 24,
    shown: 24,
    view: "card",
    preset: "recommended",
    heroGb: 15,
    heroMonths: 12,
    savedIds: JSON.parse(localStorage.getItem("yp_saved_ids") || "[]"),
    compareIds: JSON.parse(localStorage.getItem("yp_compare_ids") || "[]"),
    myLines: JSON.parse(localStorage.getItem("yp_my_lines") || "[]"),
  };

  const fmtWon = (n) => `${Math.round(Number(n || 0)).toLocaleString("ko-KR")}원`;
  const esc = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  // 깨진 로고 URL을 www.mvnopick.com으로 자동 보정
  function resolveCarrierLogo(rawUrl) {
    if (!rawUrl) return "";
    if (rawUrl.startsWith("/assets/carriers/")) {
      return "https://www.mvnopick.com" + rawUrl;
    }
    if (rawUrl.startsWith("https://mvnopick.com/assets/carriers/")) {
      return rawUrl.replace("https://mvnopick.com", "https://www.mvnopick.com");
    }
    return rawUrl;
  }

  function calcTotalCost(plan, months) {
    const p = plan.price;
    const after = plan.afterPrice;
    const promo = plan.discountMonths;
    if (!promo || promo <= 0 || after <= p) {
      return p * months;
    }
    const promoM = Math.min(months, promo);
    const restM = Math.max(0, months - promoM);
    return promoM * p + restM * after;
  }

  function normalizePlan(raw, idx) {
    const price = Number(
      raw.monthly_price ?? raw.price ?? raw.monthly_display_fee_won ?? 0
    );
    const afterRaw = Number(
      raw.after_price ?? raw.after_discount_fee_won ?? price
    );
    const afterPrice = afterRaw > 0 ? afterRaw : price;
    const discountMonths = Number(raw.discount_months ?? 0);
    const dataGb = Number(raw.data_gb ?? 0);
    const dailyGb = Number(raw.daily_data_gb ?? 0);
    const qosKbps = Number(raw.qos_kbps ?? 0);
    const brand = String(raw.brand || raw.carrier || "알뜰폰").trim();
    const mnoRaw = String(raw.mno || raw.network || "").toUpperCase();
    const network = mnoRaw.includes("SK")
      ? "SKT"
      : mnoRaw.includes("KT")
      ? "KT"
      : mnoRaw.includes("LG") || mnoRaw.includes("U+")
      ? "LGU+"
      : "기타";

    const name = String(raw.name || raw.plan_name || "알뜰폰 요금제").trim();
    const gen =
      String(raw.gen || raw.generation || "").toUpperCase() === "5G" ||
      /(^|[^0-9])5G([^B]|$)/i.test(name)
        ? "5G"
        : "LTE";

    const voiceUnlimited =
      raw.voice_unlimited === true ||
      String(raw.voice_text || raw.voice || "").includes("무제한") ||
      String(raw.voice_text || raw.voice || "").includes("기본");
    const voiceText =
      raw.voice_text ||
      (voiceUnlimited
        ? "통화 무제한"
        : raw.voice_minutes
        ? `통화 ${raw.voice_minutes}분`
        : "통화 확인");
    const smsText =
      raw.sms_text ||
      (raw.sms_unlimited
        ? "문자 무제한"
        : raw.sms_count
        ? `문자 ${raw.sms_count}건`
        : "문자 확인");

    const plan = {
      id: String(raw.id || `${brand}-${idx}`),
      name,
      brand,
      network,
      gen,
      price,
      afterPrice,
      discountMonths,
      isLifetime: !discountMonths || discountMonths <= 0 || afterPrice <= price,
      dataGb,
      dailyGb,
      totalMonthlyGb: dataGb + dailyGb * 30,
      qosKbps,
      voiceUnlimited,
      voiceText,
      smsText,
      officialUrl: raw.official_url || raw.url || "https://www.mvnopick.com",
    };

    plan.total6m = calcTotalCost(plan, 6);
    plan.total12m = calcTotalCost(plan, 12);
    plan.total24m = calcTotalCost(plan, 24);
    plan.avg12m = Math.round(plan.total12m / 12);
    return plan;
  }

  function getUsageHint(plan) {
    const eff = plan.totalMonthlyGb;
    if (eff >= 100 || plan.qosKbps >= 5000) return "영상·헤비유저 추천";
    if (eff >= 15 || plan.qosKbps >= 3000) return "출퇴근 유튜브·SNS 추천";
    if (eff >= 7 || plan.qosKbps >= 1000) return "카톡·웹서핑 일상용";
    return "서브회선·실속 통화용";
  }

  function formatDataLabel(plan) {
    let txt = plan.dataGb > 0 ? `월 ${plan.dataGb}GB` : "데이터 확인";
    if (plan.dailyGb > 0) txt += ` + 매일 ${plan.dailyGb}GB`;
    if (plan.qosKbps >= 1000) txt += ` + ${plan.qosKbps / 1000}Mbps`;
    else if (plan.qosKbps > 0) txt += ` + ${plan.qosKbps}kbps`;
    return txt;
  }

  function renderCarrierBrand(brand) {
    const meta = state.carriers[brand] || {};
    const logoUrl = resolveCarrierLogo(meta.logo || meta.logo_url || "");
    const sub = SUBSIDIARY_MAP[brand];
    const subBadge = sub
      ? `<span class="sub-badge ${sub.cls}">${sub.label}</span>`
      : "";
    const imgHtml = logoUrl
      ? `<img src="${esc(logoUrl)}" alt="${esc(brand)}" class="carrier-logo"
              onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex';">`
      : "";
    const fbStyle = logoUrl ? "display:none" : "display:inline-flex";
    const fbHtml = `<span class="carrier-fallback" style="${fbStyle}">${esc(brand.slice(0, 2))}</span>`;
    return `${imgHtml}${fbHtml}<span class="carrier-name">${esc(brand)}</span>${subBadge}`;
  }

  function updateHeroStats() {
    const minGb = state.heroGb;
    const months = state.heroMonths;
    const matched = state.plans.filter(
      (p) => p.price > 0 && p.totalMonthlyGb >= minGb
    );
    const subEl = document.getElementById("heroStatSub");
    const mEl = document.getElementById("heroMedianMonthly");
    const tEl = document.getElementById("heroMedianTotal");

    if (!matched.length) {
      subEl.textContent = `${minGb}GB 이상 · ${months}개월 데이터 없음`;
      mEl.textContent = "-";
      tEl.textContent = "";
      return;
    }

    const totals = matched
      .map((p) => calcTotalCost(p, months))
      .sort((a, b) => a - b);
    const mid = totals[Math.floor(totals.length / 2)];
    const monthly = Math.round(mid / months);

    subEl.textContent = `${minGb}GB 이상 · ${months}개월 실평균 중앙값 (${matched.length}개 분석)`;
    mEl.textContent = `월 ${fmtWon(monthly)}`;
    tEl.textContent = `총 ${fmtWon(mid)}`;
  }

  function renderSpotlights() {
    const tiers = [
      { id: "light7", title: "7GB+", hint: "카톡·웹서핑 일상용", minGb: 7, maxGb: 14.9 },
      { id: "daily15", title: "15GB+", hint: "출퇴근 영상·SNS", minGb: 15, maxGb: 70.9 },
      { id: "heavy71", title: "71GB+", hint: "매일 2GB+ 넉넉하게", minGb: 71, maxGb: 99.9 },
      { id: "heavy100", title: "100GB+", hint: "데이터 걱정 없는 무제한", minGb: 100, maxGb: 9999 },
    ];
    const grid = document.getElementById("spotlightGrid");
    if (!grid) return;

    grid.innerHTML = tiers
      .map((t) => {
        const list = state.plans
          .filter((p) => p.price > 0 && p.totalMonthlyGb >= t.minGb && p.totalMonthlyGb <= t.maxGb)
          .sort((a, b) => a.avg12m - b.avg12m);
        const best = list[0];
        if (!best) return "";
        return `
          <button type="button" class="spotlight-card" data-min="${t.minGb}">
            <div class="spotlight-tier">${t.title}</div>
            <div class="spotlight-hint">${t.hint}</div>
            <div class="spotlight-price">월 ${fmtWon(best.price)}</div>
            <div class="spotlight-avg">12개월 평균 월 ${fmtWon(best.avg12m)} · ${esc(best.brand)}</div>
          </button>`;
      })
      .join("");

    grid.querySelectorAll(".spotlight-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        const min = Number(btn.dataset.min);
        if (min >= 100) applyPreset("heavy100");
        else if (min >= 15) applyPreset("daily15");
        else applyPreset("light7");
        document.getElementById("explorer")?.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  function applyPreset(presetName) {
    state.preset = presetName;
    document.querySelectorAll("#presetBar .preset-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.preset === presetName);
    });
    if (presetName === "fiveg") {
      document.getElementById("genSelect").value = "5G";
    } else {
      document.getElementById("genSelect").value = "ALL";
    }
    state.shown = state.pageSize;
    applyFiltersAndRender();
  }

  function applyFiltersAndRender() {
    const q = (document.getElementById("searchInput").value || "").trim().toLowerCase();
    const net = document.getElementById("networkSelect").value;
    const carrier = document.getElementById("carrierSelect").value;
    const gen = document.getElementById("genSelect").value;
    const minQos = Number(document.getElementById("qosSelect").value || 0);
    const sortBy = document.getElementById("sortSelect").value;
    const subOnly = document.getElementById("subsidiaryOnly").checked;
    const voiceOnly = document.getElementById("voiceUnlimitedOnly").checked;
    const lifeOnly = document.getElementById("lifetimeOnly").checked;

    let list = state.plans.filter((p) => p.price > 0);

    if (state.preset === "light7") list = list.filter((p) => p.totalMonthlyGb >= 7 && p.totalMonthlyGb < 15);
    else if (state.preset === "daily15") list = list.filter((p) => p.totalMonthlyGb >= 15 && p.totalMonthlyGb < 100);
    else if (state.preset === "heavy100") list = list.filter((p) => p.totalMonthlyGb >= 100);
    else if (state.preset === "fiveg") list = list.filter((p) => p.gen === "5G");
    else if (state.preset === "sub1000") list = list.filter((p) => p.price <= 1000);

    if (q) list = list.filter((p) => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q));
    if (net !== "ALL") list = list.filter((p) => p.network === net);
    if (carrier !== "ALL") list = list.filter((p) => p.brand === carrier);
    if (gen !== "ALL") list = list.filter((p) => p.gen === gen);
    if (minQos > 0) list = list.filter((p) => p.qosKbps >= minQos);
    if (subOnly) list = list.filter((p) => Boolean(SUBSIDIARY_MAP[p.brand]));
    if (voiceOnly) list = list.filter((p) => p.voiceUnlimited);
    if (lifeOnly) list = list.filter((p) => p.isLifetime);

    if (sortBy === "recommended") {
      list.sort((a, b) => {
        const aPop = a.totalMonthlyGb >= 7 ? 0 : 1;
        const bPop = b.totalMonthlyGb >= 7 ? 0 : 1;
        if (aPop !== bPop) return aPop - bPop;
        return a.avg12m - b.avg12m;
      });
    } else if (sortBy === "avg12m") {
      list.sort((a, b) => a.avg12m - b.avg12m);
    } else if (sortBy === "price") {
      list.sort((a, b) => a.price - b.price || a.avg12m - b.avg12m);
    } else if (sortBy === "data") {
      list.sort((a, b) => b.totalMonthlyGb - a.totalMonthlyGb || a.avg12m - b.avg12m);
    } else if (sortBy === "lifetime") {
      list.sort((a, b) => (a.isLifetime ? 0 : 1) - (b.isLifetime ? 0 : 1) || a.avg12m - b.avg12m);
    }

    state.filtered = list;
    document.getElementById("resultCountText").textContent = `총 ${list.length.toLocaleString("ko-KR")}개의 요금제`;
    renderPlans();
  }

  function renderPlans() {
    const slice = state.filtered.slice(0, state.shown);
    const cardEl = document.getElementById("planListContainer");
    const tableEl = document.getElementById("planTableContainer");
    const moreBtn = document.getElementById("loadMoreBtn");

    moreBtn.style.display = state.filtered.length > state.shown ? "inline-flex" : "none";

    if (state.view === "card") {
      cardEl.style.display = "grid";
      tableEl.style.display = "none";
      if (!slice.length) {
        cardEl.innerHTML = `<div class="plan-card">조건에 맞는 요금제가 없습니다. 필터를 초기화해 보세요.</div>`;
        return;
      }
      cardEl.innerHTML = slice
        .map((p) => {
          const isSaved = state.savedIds.includes(p.id);
          const isComp = state.compareIds.includes(p.id);
          const netCls = p.network === "SKT" ? "net-skt" : p.network === "KT" ? "net-kt" : "net-lgu";
          const afterTxt = p.isLifetime
            ? "평생 할인 유지"
            : `${p.discountMonths}개월 후 월 ${fmtWon(p.afterPrice)}`;
          return `
            <article class="plan-card">
              <div>
                <div class="plan-top">
                  <div class="carrier-wrap">${renderCarrierBrand(p.brand)}</div>
                  <div class="card-icon-actions">
                    <button type="button" class="icon-btn ${isSaved ? "active" : ""}" data-save="${esc(p.id)}" title="찜하기">${isSaved ? "★" : "☆"}</button>
                    <button type="button" class="icon-btn ${isComp ? "active" : ""}" data-compare="${esc(p.id)}" title="비교함 담기">⇄</button>
                  </div>
                </div>
                <h3 class="plan-name">${esc(p.name)}</h3>
                <div class="plan-spec-box">
                  <div class="plan-data-line">
                    <span class="plan-data-main">${esc(formatDataLabel(p))}</span>
                    <span class="plan-usage-hint">${getUsageHint(p)}</span>
                  </div>
                  <div class="plan-sub-specs">
                    <span class="net-pill ${netCls}">${esc(p.network)}</span>
                    <span class="net-pill">${esc(p.gen)}</span>
                    <span>${esc(p.voiceText)} · ${esc(p.smsText)}</span>
                  </div>
                </div>
                <div class="plan-price-row">
                  <div>
                    <div class="plan-price-main">월 ${fmtWon(p.price)}</div>
                    <div class="plan-after-text">${afterTxt}</div>
                  </div>
                  <span class="avg12m-highlight">12개월 평균 월 ${fmtWon(p.avg12m)}</span>
                </div>
              </div>
              <div class="plan-actions">
                <button type="button" class="btn btn-outline btn-sm" data-detail="${esc(p.id)}">총액 상세</button>
                <a href="${esc(p.officialUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-official="${esc(p.id)}">공식 ↗</a>
              </div>
            </article>`;
        })
        .join("");
    } else {
      cardEl.style.display = "none";
      tableEl.style.display = "block";
      tableEl.innerHTML = `
        <table class="plan-table">
          <thead>
            <tr>
              <th>통신사</th><th>요금제명</th><th>데이터</th><th>망/세대</th><th>월 할인가</th><th>12개월 평균</th><th>상세</th>
            </tr>
          </thead>
          <tbody>
            ${slice
              .map(
                (p) => `
              <tr>
                <td>${esc(p.brand)}</td>
                <td><strong>${esc(p.name)}</strong></td>
                <td>${esc(formatDataLabel(p))}</td>
                <td>${esc(p.network)} · ${esc(p.gen)}</td>
                <td><strong>${fmtWon(p.price)}</strong></td>
                <td><span class="avg12m-highlight">${fmtWon(p.avg12m)}</span></td>
                <td><a href="${esc(p.officialUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-official="${esc(p.id)}">공식 ↗</a></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    }
    bindPlanActions();
  }

  function bindPlanActions() {
    document.querySelectorAll("[data-save]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.save;
        const idx = state.savedIds.indexOf(id);
        if (idx >= 0) state.savedIds.splice(idx, 1);
        else state.savedIds.push(id);
        localStorage.setItem("yp_saved_ids", JSON.stringify(state.savedIds));
        updateBadges();
        renderPlans();
      };
    });

    document.querySelectorAll("[data-compare]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.compare;
        const idx = state.compareIds.indexOf(id);
        if (idx >= 0) state.compareIds.splice(idx, 1);
        else {
          if (state.compareIds.length >= 3) {
            alert("비교함에는 최대 3개까지 담을 수 있습니다.");
            return;
          }
          state.compareIds.push(id);
          if (window.trackEvent) window.trackEvent("plan_compare_add", { plan_id: id });
        }
        localStorage.setItem("yp_compare_ids", JSON.stringify(state.compareIds));
        updateBadges();
        renderPlans();
      };
    });

    document.querySelectorAll("[data-detail]").forEach((btn) => {
      btn.onclick = () => {
        const p = state.plans.find((x) => x.id === btn.dataset.detail);
        if (!p) return;
        if (window.trackEvent) window.trackEvent("plan_detail_open", { brand: p.brand, plan: p.name });
        openModal(
          `${p.brand} · ${p.name}`,
          `
          <p><strong>${esc(formatDataLabel(p))}</strong> (${esc(p.network)} · ${esc(p.gen)} · ${esc(p.voiceText)})</p>
          <div class="cost-grid">
            <div class="cost-box">6개월 총액<strong>${fmtWon(p.total6m)}</strong><span>월평균 ${fmtWon(p.total6m / 6)}</span></div>
            <div class="cost-box">12개월 총액<strong>${fmtWon(p.total12m)}</strong><span>월평균 ${fmtWon(p.avg12m)}</span></div>
            <div class="cost-box">24개월 총액<strong>${fmtWon(p.total24m)}</strong><span>월평균 ${fmtWon(p.total24m / 24)}</span></div>
          </div>
          <p style="font-size:13px;color:#475569;">
            ${p.isLifetime ? "할인 종료 없이 동일 요금이 유지되는 상품입니다." : `할인 기간(${p.discountMonths}개월) 종료 후에는 월 ${fmtWon(p.afterPrice)}으로 인상됩니다.`}
          </p>
          <a href="${esc(p.officialUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="width:100%;margin-top:10px;">공식 페이지에서 가입 조건 확인 ↗</a>
          `
        );
      };
    });

    document.querySelectorAll("[data-official]").forEach((a) => {
      a.onclick = () => {
        const p = state.plans.find((x) => x.id === a.dataset.official);
        if (p && window.trackEvent) {
          window.trackEvent("plan_official_click", { brand: p.brand, plan: p.name, price: p.price });
        }
      };
    });
  }

  function updateBadges() {
    document.getElementById("savedCountBadge").textContent = state.savedIds.length;
    document.getElementById("compareCountBadge").textContent = state.compareIds.length;
    const bar = document.getElementById("compareBar");
    if (state.compareIds.length > 0) {
      bar.style.display = "block";
      document.getElementById("compareBarText").textContent = `비교함에 ${state.compareIds.length}개 선택됨 (최대 3개)`;
    } else {
      bar.style.display = "none";
    }
  }

  function openModal(title, html) {
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = html;
    document.getElementById("modalBackdrop").style.display = "flex";
  }

  function openCompareModal() {
    const items = state.compareIds.map((id) => state.plans.find((p) => p.id === id)).filter(Boolean);
    if (!items.length) {
      openModal("비교함", "<p>비교함에 담긴 요금제가 없습니다. 카드 우측 상단의 ⇄ 버튼을 눌러 최대 3개까지 담아 보세요.</p>");
      return;
    }
    openModal(
      "요금제 한눈에 비교",
      `<div class="table-wrap"><table class="plan-table">
        <thead><tr><th>항목</th>${items.map((p) => `<th>${esc(p.brand)}<br/>${esc(p.name)}</th>`).join("")}</tr></thead>
        <tbody>
          <tr><td>데이터</td>${items.map((p) => `<td>${esc(formatDataLabel(p))}</td>`).join("")}</tr>
          <tr><td>망 / 세대</td>${items.map((p) => `<td>${esc(p.network)} · ${esc(p.gen)}</td>`).join("")}</tr>
          <tr><td>월 할인가</td>${items.map((p) => `<td><strong>${fmtWon(p.price)}</strong></td>`).join("")}</tr>
          <tr><td>할인 종료 후</td>${items.map((p) => `<td>${p.isLifetime ? "평생할인" : `${p.discountMonths}개월 후 ${fmtWon(p.afterPrice)}`}</td>`).join("")}</tr>
          <tr><td>12개월 실평균</td>${items.map((p) => `<td><span class="avg12m-highlight">${fmtWon(p.avg12m)}</span></td>`).join("")}</tr>
          <tr><td>24개월 총액</td>${items.map((p) => `<td>${fmtWon(p.total24m)}</td>`).join("")}</tr>
        </tbody>
      </table></div>`
    );
  }

  function renderMyLines() {
    const wrap = document.getElementById("myLinesList");
    if (!state.myLines.length) {
      wrap.innerHTML = `<div class="myline-item"><span>등록된 회선이 없습니다. 위에서 할인 종료일을 추가해 보세요.</span></div>`;
      return;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    wrap.innerHTML = state.myLines
      .map((line, i) => {
        const end = new Date(line.endDate + "T00:00:00");
        const diff = Math.ceil((end - today) / 86400000);
        const dday = diff >= 0 ? `D-${diff}` : `종료 ${Math.abs(diff)}일 경과`;
        return `
          <div class="myline-item">
            <div>
              <strong>${esc(line.name)}</strong>
              <div style="font-size:12.5px;color:#64748b;">월 ${fmtWon(line.fee)} · 종료일 ${esc(line.endDate)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="dday-badge">${dday}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-del-line="${i}">삭제</button>
            </div>
          </div>`;
      })
      .join("");

    wrap.querySelectorAll("[data-del-line]").forEach((btn) => {
      btn.onclick = () => {
        state.myLines.splice(Number(btn.dataset.delLine), 1);
        localStorage.setItem("yp_my_lines", JSON.stringify(state.myLines));
        renderMyLines();
      };
    });
  }

  // 푸터 Cloudflare D1 방문자 카운터
  async function initVisitCounter() {
    const todayEl = document.getElementById("visitToday");
    const totalEl = document.getElementById("visitTotal");
    if (!todayEl || !totalEl) return;

    const kstKey = "yp_visit_" + new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const alreadyCounted = sessionStorage.getItem(kstKey) === "1";

    try {
      const res = await fetch("/api/visit", { method: alreadyCounted ? "GET" : "POST" });
      const data = await res.json();
      if (!alreadyCounted) sessionStorage.setItem(kstKey, "1");
      todayEl.textContent = Number(data.today || 0).toLocaleString("ko-KR");
      totalEl.textContent = Number(data.total || 0).toLocaleString("ko-KR");
    } catch (e) {
      todayEl.textContent = "-";
      totalEl.textContent = "-";
    }
  }

  async function init() {
    initVisitCounter();
    renderMyLines();
    updateBadges();

    // Load carriers meta
    try {
      const cRes = await fetch("/data/carriers-meta.json");
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData)) {
          cData.forEach((c) => { if (c.name) state.carriers[c.name] = c; });
        } else if (cData && typeof cData === "object") {
          state.carriers = cData.carriers || cData;
        }
      }
    } catch (_) {}

    // Load plans live data
    let rawJson = null;
    try {
      const pRes = await fetch("/data/plans-live.json");
      if (pRes.ok) rawJson = await pRes.json();
    } catch (_) {}

    const rawList = Array.isArray(rawJson) ? rawJson : rawJson?.plans || rawJson?.items || [];
    state.plans = rawList.map(normalizePlan).filter((p) => p.price > 0);

    // Populate carrier filter
    const brands = [...new Set(state.plans.map((p) => p.brand))].sort((a, b) => a.localeCompare(b, "ko"));
    const carrierSel = document.getElementById("carrierSelect");
    brands.forEach((b) => {
      const opt = document.createElement("option");
      opt.value = b;
      opt.textContent = b;
      carrierSel.appendChild(opt);
    });

    document.getElementById("metaPlanCount").textContent = state.plans.length.toLocaleString("ko-KR");
    document.getElementById("metaCarrierCount").textContent = brands.length;
    document.getElementById("metaUpdatedAt").textContent =
      (rawJson && (rawJson.updated_at || rawJson.generated_at || "").slice(0, 10)) ||
      new Date().toISOString().slice(0, 10);

    updateHeroStats();
    renderSpotlights();
    applyFiltersAndRender();

    // Hero chip events
    document.querySelectorAll("#heroDataChips .chip").forEach((c) => {
      c.onclick = () => {
        document.querySelectorAll("#heroDataChips .chip").forEach((x) => x.classList.remove("active"));
        c.classList.add("active");
        state.heroGb = Number(c.dataset.gb);
        updateHeroStats();
      };
    });
    document.querySelectorAll("#heroPeriodChips .chip").forEach((c) => {
      c.onclick = () => {
        document.querySelectorAll("#heroPeriodChips .chip").forEach((x) => x.classList.remove("active"));
        c.classList.add("active");
        state.heroMonths = Number(c.dataset.months);
        updateHeroStats();
      };
    });
    document.getElementById("heroApplyBtn").onclick = () => {
      if (state.heroGb >= 100) applyPreset("heavy100");
      else if (state.heroGb >= 15) applyPreset("daily15");
      else applyPreset("light7");
      document.getElementById("explorer")?.scrollIntoView({ behavior: "smooth" });
    };

    // Preset & Filter events
    document.querySelectorAll("#presetBar .preset-chip").forEach((c) => {
      c.onclick = () => applyPreset(c.dataset.preset);
    });
    ["searchInput", "networkSelect", "carrierSelect", "genSelect", "qosSelect", "sortSelect", "subsidiaryOnly", "voiceUnlimitedOnly", "lifetimeOnly"].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener(el.tagName === "INPUT" && el.type === "search" ? "input" : "change", () => {
        state.shown = state.pageSize;
        applyFiltersAndRender();
      });
    });

    document.getElementById("resetFiltersBtn").onclick = () => {
      document.getElementById("searchInput").value = "";
      document.getElementById("networkSelect").value = "ALL";
      document.getElementById("carrierSelect").value = "ALL";
      document.getElementById("genSelect").value = "ALL";
      document.getElementById("qosSelect").value = "0";
      document.getElementById("sortSelect").value = "recommended";
      document.getElementById("subsidiaryOnly").checked = false;
      document.getElementById("voiceUnlimitedOnly").checked = false;
      document.getElementById("lifetimeOnly").checked = false;
      applyPreset("recommended");
    };

    document.getElementById("loadMoreBtn").onclick = () => {
      state.shown += state.pageSize;
      renderPlans();
    };

    document.getElementById("viewCardBtn").onclick = () => {
      state.view = "card";
      document.getElementById("viewCardBtn").className = "btn btn-sm btn-primary";
      document.getElementById("viewTableBtn").className = "btn btn-sm btn-ghost";
      renderPlans();
    };
    document.getElementById("viewTableBtn").onclick = () => {
      state.view = "table";
      document.getElementById("viewTableBtn").className = "btn btn-sm btn-primary";
      document.getElementById("viewCardBtn").className = "btn btn-sm btn-ghost";
      renderPlans();
    };

    // Calculators
    document.getElementById("runSavingCalcBtn").onclick = () => {
      const cur = Number(document.getElementById("calcCurrentFee").value || 0);
      const nw = Number(document.getElementById("calcNewFee").value || 0);
      const pm = Number(document.getElementById("calcPromoMonths").value || 0);
      const af = Number(document.getElementById("calcAfterFee").value || nw);
      const cm = Number(document.getElementById("calcCompareMonths").value || 12);
      const curTotal = cur * cm;
      const newTotal = Math.min(cm, pm) * nw + Math.max(0, cm - pm) * af;
      const diff = curTotal - newTotal;
      document.getElementById("savingCalcOutput").innerHTML =
        `${cm}개월 기준 총 <strong>${fmtWon(diff)}</strong> 절약 (월평균 ${fmtWon(diff / cm)} 절감)`;
      if (window.trackEvent) window.trackEvent("calculator_run", { type: "saving" });
    };

    document.getElementById("runBenefitCalcBtn").onclick = () => {
      const fee = Number(document.getElementById("benTotalFee").value || 0);
      const init = Number(document.getElementById("benInitCost").value || 0);
      const gift = Number(document.getElementById("benGiftValue").value || 0);
      const rate = Number(document.getElementById("benUseRate").value || 100) / 100;
      const net = Math.round(gift * rate - fee - init);
      document.getElementById("benefitCalcOutput").innerHTML =
        `실사용 가치 반영 예상 순실익: <strong>${net >= 0 ? "+" : ""}${fmtWon(net)}</strong>`;
      if (window.trackEvent) window.trackEvent("calculator_run", { type: "benefit" });
    };

    // My Lines
    document.getElementById("myLineForm").onsubmit = (e) => {
      e.preventDefault();
      state.myLines.push({
        name: document.getElementById("lineNameInput").value.trim(),
        fee: Number(document.getElementById("lineFeeInput").value || 0),
        endDate: document.getElementById("lineEndDateInput").value,
      });
      localStorage.setItem("yp_my_lines", JSON.stringify(state.myLines));
      e.target.reset();
      renderMyLines();
    };

    // Modals
    document.getElementById("modalCloseBtn").onclick = () => {
      document.getElementById("modalBackdrop").style.display = "none";
    };
    document.getElementById("modalBackdrop").onclick = (e) => {
      if (e.target.id === "modalBackdrop") e.target.style.display = "none";
    };
    document.getElementById("openCompareBtn").onclick = openCompareModal;
    document.getElementById("showCompareModalBtn").onclick = openCompareModal;
    document.getElementById("clearCompareBtn").onclick = () => {
      state.compareIds = [];
      localStorage.setItem("yp_compare_ids", "[]");
      updateBadges();
      renderPlans();
    };
    document.getElementById("openSavedBtn").onclick = () => {
      const items = state.savedIds.map((id) => state.plans.find((p) => p.id === id)).filter(Boolean);
      openModal(
        `찜한 요금제 (${items.length})`,
        items.length
          ? items.map((p) => `<div style="padding:10px 0;border-bottom:1px solid #e2e8f0;"><strong>${esc(p.brand)} · ${esc(p.name)}</strong> — 월 ${fmtWon(p.price)} (12개월 평균 ${fmtWon(p.avg12m)})</div>`).join("")
          : "<p>찜한 요금제가 없습니다.</p>"
      );
    };
  }

  document.addEventListener("DOMContentLoaded", init);
})();
