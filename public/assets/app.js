(() => {
  const CLIENT_ID = document.querySelector('meta[name="google-oauth-client-id"]')?.content || "";
  const STORAGE_KEY = "yogeumpick_local_sync_v4";
  const TOKEN_KEY = "yogeumpick_id_token";

  let state = {
    plans: [],
    tab: "all",
    speed: "all",
    sync: JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"lines":[],"favorites":[]}')
  };

  function getNetworkClass(net = "") {
    const s = String(net).toUpperCase();
    if (s.includes("SK")) return "net-skt";
    if (s.includes("KT")) return "net-kt";
    if (s.includes("LG") || s.includes("U+")) return "net-lgu";
    return "net-etc";
  }

  function formatSpeedLabel(plan) {
    const raw = String(plan.after_speed || "").toLowerCase();
    if (raw.includes("5m")) return "다 쓴 뒤 5Mbps (고화질 영상)";
    if (raw.includes("3m")) return "다 쓴 뒤 3Mbps (유튜브 무난)";
    if (raw.includes("1m")) return "다 쓴 뒤 1Mbps (일반 화질·웹)";
    if (raw.includes("400")) return "다 쓴 뒤 400kbps (카톡·지도)";
    return "기본 데이터 제공";
  }

  async function pullFromD1() {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) return;
    try {
      const res = await fetch("/api/sync", { headers: { Authorization: "Bearer " + token } });
      if (!res.ok) return;
      const json = await res.json();
      if (json.data) {
        state.sync = json.data;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sync));
        renderPlans();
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
    const logoutBtn = document.getElementById("logoutBtn");
    logoutBtn?.addEventListener("click", () => {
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
      if (!tryInit()) {
        alert("광고 차단기 또는 브라우저 설정으로 Google 로그인 창이 잠시 지연되었습니다. 잠시 후 다시 눌러주세요.");
      } else {
        window.google.accounts.id.prompt();
      }
    });

    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (tryInit() || tries > 15) clearInterval(timer);
    }, 400);

    if (sessionStorage.getItem(TOKEN_KEY)) pullFromD1();
  }

  function renderPlans() {
    const listEl = document.getElementById("planList");
    if (!listEl) return;

    const filtered = state.plans.filter((p) => {
      const price = Number(p.monthly_price || 0);
      if (state.tab === "lifetime" && !p.is_lifetime) return false;
      if (state.tab === "promo" && p.is_lifetime) return false;
      if (state.tab === "ultra" && price > 3000) return false;

      if (state.speed !== "all") {
        const sp = String(p.after_speed || "").toLowerCase();
        if (!sp.includes(state.speed)) return false;
      }
      return true;
    }).sort((a, b) => Number(a.monthly_price || 0) - Number(b.monthly_price || 0)).slice(0, 60);

    if (!filtered.length) {
      listEl.innerHTML = `<div class="card"><p>선택하신 조건에 맞는 요금제가 없습니다. 다른 탭이나 속도를 선택해 보세요.</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.map((p) => {
      const fav = state.sync.favorites.includes(p.id);
      const price = Number(p.monthly_price || 0).toLocaleString();
      const afterText = p.is_lifetime
        ? "평생 할인 유지"
        : (p.promo_months ? `${p.promo_months}개월 후 월 ${Number(p.regular_price || p.monthly_price).toLocaleString()}원` : "기간 한정 할인");
      return `
        <article class="card">
          <div class="badge-row">
            <span class="carrier-badge ${getNetworkClass(p.network)}">${p.network} · ${p.carrier}</span>
            <span class="tag-pill">${formatSpeedLabel(p)}</span>
          </div>
          <h3>${p.name}</h3>
          <div>
            <div class="price">월 ${price}원</div>
            <div class="sub-price">${afterText}</div>
          </div>
          <p style="margin:0;color:#475569;font-size:0.9rem;">${p.data_summary}</p>
          <div style="display:flex;gap:8px;margin-top:auto;">
            <button type="button" class="chip-btn" data-fav="${p.id}">${fav ? "★ 찜 완료" : "☆ 찜하기"}</button>
            <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="tab-btn active" style="text-decoration:none;text-align:center;flex:1;">자세히 보기</a>
          </div>
        </article>`;
    }).join("");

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
  }

  function renderDealsTop12() {
    const el = document.getElementById("dealsTop12");
    if (!el) return;
    const sorted = [...state.plans]
      .sort((a, b) => Number(a.monthly_price || 999999) - Number(b.monthly_price || 999999))
      .slice(0, 12);
    if (!sorted.length) {
      el.innerHTML = "<p>실시간 특가 요금제를 불러오는 중입니다.</p>";
      return;
    }
    el.innerHTML = sorted.map((p, i) => `
      <article class="card">
        <div class="badge-row">
          <span class="tag-pill">TOP ${i + 1}</span>
          <span class="carrier-badge ${getNetworkClass(p.network)}">${p.network} · ${p.carrier}</span>
        </div>
        <h3>${p.name}</h3>
        <div class="price">월 ${Number(p.monthly_price || 0).toLocaleString()}원</div>
        <p style="margin:0;color:#475569;">${p.is_lifetime ? "평생할인" : "기간할인"} · ${formatSpeedLabel(p)}</p>
        <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="btn-link" style="margin-top:auto;">상품 확인하기 →</a>
      </article>`).join("");
  }

  function renderCarriers() {
    const el = document.getElementById("carrierGrid");
    if (!el) return;
    const map = new Map();
    for (const p of state.plans) {
      const key = `${p.network}__${p.carrier}`;
      const cur = map.get(key) || { network: p.network, carrier: p.carrier, count: 0, minPrice: Infinity };
      cur.count += 1;
      cur.minPrice = Math.min(cur.minPrice, Number(p.monthly_price || Infinity));
      map.set(key, cur);
    }
    const list = [...map.values()].sort((a, b) => b.count - a.count);
    if (!list.length) {
      el.innerHTML = "<p>통신사별 요금제 현황을 불러오는 중입니다.</p>";
      return;
    }
    el.innerHTML = list.map((c) => `
      <article class="card">
        <span class="carrier-badge ${getNetworkClass(c.network)}" style="width:fit-content;">${c.network}</span>
        <h3>${c.carrier}</h3>
        <p style="margin:0;color:#475569;">확인된 요금제 <strong>${c.count}개</strong> · 최저 월 <strong>${c.minPrice === Infinity ? "-" : c.minPrice.toLocaleString() + "원"}</strong></p>
      </article>`).join("");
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

    // 정적 파일이 비어 있으면 Worker 실시간 엔드포인트(/api/plans-live)로 자동 폴백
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
    renderPlans();
    renderDealsTop12();
    renderCarriers();
  }

  function initCalculators() {
    document.getElementById("runSsalmeokBtn")?.addEventListener("click", () => {
      const monthly = Number(document.getElementById("calcMonthly").value || 0);
      const months = Number(document.getElementById("calcMonths").value || 7);
      const usim = Number(document.getElementById("calcUsim").value || 0);
      const total = monthly * months + usim;
      const avg = months > 0 ? Math.round(total / months) : 0;
      document.getElementById("ssalmeokResult").textContent =
        `${months}개월 총 납부액 ${total.toLocaleString()}원 (유심비 포함 월 평균 ${avg.toLocaleString()}원)`;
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
        `개통일 기준 90일 뒤인 ${y}-${m}-${day}부터 다른 통신사로 번호이동이 가능합니다.`;
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-tab]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.tab = b.getAttribute("data-tab");
        renderPlans();
      });
    });
    document.querySelectorAll("[data-speed]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-speed]").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.speed = b.getAttribute("data-speed");
        renderPlans();
      });
    });
    initGoogleAuth();
    initCalculators();
    loadPlans();
  });
})();
