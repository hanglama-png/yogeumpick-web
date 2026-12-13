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
    const raw = String(plan.after_speed || plan.qos || plan.speed_after || "").toLowerCase();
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
      const price = Number(p.monthly_price ?? p.price ?? 0);
      const isLifetime = Boolean(p.is_lifetime || String(p.discount_type || "").includes("평생"));
      if (state.tab === "lifetime" && !isLifetime) return false;
      if (state.tab === "promo" && isLifetime) return false;
      if (state.tab === "ultra" && price > 3000) return false;

      if (state.speed !== "all") {
        const sp = String(p.after_speed || p.qos || p.speed_after || "").toLowerCase();
        if (!sp.includes(state.speed)) return false;
      }
      return true;
    }).slice(0, 60);

    if (!filtered.length) {
      listEl.innerHTML = `<div class="card"><p>조건에 맞는 요금제를 불러오는 중이거나 현재 판매 중인 상품이 없습니다.</p></div>`;
      return;
    }

    listEl.innerHTML = filtered.map((p) => {
      const id = String(p.id || p.plan_id || p.name);
      const fav = state.sync.favorites.includes(id);
      const price = Number(p.monthly_price ?? p.price ?? 0).toLocaleString();
      const carrier = p.carrier || p.mvno_name || "알뜰폰";
      const net = p.network || p.mno || "통신망";
      const link = p.url || p.apply_url || "#";
      return `
        <article class="card">
          <div class="badge-row">
            <span class="carrier-badge ${getNetworkClass(net)}">${net}망 · ${carrier}</span>
            <span class="tag-pill">${formatSpeedLabel(p)}</span>
          </div>
          <h3>${p.name || p.plan_name || "요금제"}</h3>
          <div class="price">월 ${price}원</div>
          <p style="margin:0;color:#475569;font-size:0.9rem;">${p.data_summary || p.data || "데이터 상세 확인"}</p>
          <div style="display:flex;gap:8px;margin-top:auto;">
            <button type="button" class="chip-btn" data-fav="${id}">${fav ? "★ 찜 완료" : "☆ 찜하기"}</button>
            <a href="${link}" target="_blank" rel="noopener noreferrer" class="tab-btn active" style="text-decoration:none;text-align:center;flex:1;">자세히 보기</a>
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

  async function loadPlans() {
    try {
      const res = await fetch("/data/plans-live.json");
      if (!res.ok) return;
      const data = await res.json();
      state.plans = Array.isArray(data.plans) ? data.plans : [];
      renderPlans();
      renderDealsTop12();
    } catch (_) {}
  }

  function renderDealsTop12() {
    const el = document.getElementById("dealsTop12");
    if (!el) return;
    const sorted = [...state.plans]
      .sort((a, b) => Number(a.monthly_price ?? a.price ?? 999999) - Number(b.monthly_price ?? b.price ?? 999999))
      .slice(0, 12);
    if (!sorted.length) {
      el.innerHTML = "<p>실시간 특가 요금제를 집계 중입니다.</p>";
      return;
    }
    el.innerHTML = sorted.map((p, i) => `
      <article class="card">
        <span class="tag-pill">TOP ${i + 1}</span>
        <h3>${p.name || p.plan_name}</h3>
        <div class="price">월 ${Number(p.monthly_price ?? p.price ?? 0).toLocaleString()}원</div>
        <p style="margin:0;color:#475569;">${p.carrier || p.mvno_name || ""} · ${formatSpeedLabel(p)}</p>
      </article>`).join("");
  }

  function initCalculators() {
    const calcBtn = document.getElementById("runSsalmeokBtn");
    calcBtn?.addEventListener("click", () => {
      const monthly = Number(document.getElementById("calcMonthly").value || 0);
      const months = Number(document.getElementById("calcMonths").value || 7);
      const usim = Number(document.getElementById("calcUsim").value || 0);
      const total = monthly * months + usim;
      const avg = months > 0 ? Math.round(total / months) : 0;
      document.getElementById("ssalmeokResult").textContent =
        `${months}개월 총 납부액 ${total.toLocaleString()}원 (유심비 포함 월 평균 ${avg.toLocaleString()}원)`;
    });

    const portBtn = document.getElementById("runPortingBtn");
    portBtn?.addEventListener("click", () => {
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
