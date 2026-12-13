const FAV_KEY = 'yogeumpick_favorites_v1';
const LINES_KEY = 'yogeumpick_my_lines_v1';

const fmtWon = (n) => (typeof n === 'number' && !Number.isNaN(n) ? `${n.toLocaleString('ko-KR')}원` : '공식 페이지 확인');
const fmtKst = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
};
const getFavs = () => { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch { return new Set(); } };
const saveFavs = (set) => { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(set))); scheduleCloudSync(); };
const esc = (str) => String(str ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

function renderPlanCard(p, favs) {
  const isFav = favs.has(p.id);
  const dtBadge = p.dt === 'LIFETIME_LABEL'
    ? '<span class="badge badge-life">평생할인</span>'
    : (p.dt === 'FIXED_TERM' ? '<span class="badge badge-promo">기간할인</span>' : '');
  const promoLine = (p.dm && p.af !== null)
    ? `${p.dm}개월 할인 후 월 ${fmtWon(p.af)}`
    : (p.dt === 'LIFETIME_LABEL' ? '할인 종료 없는 평생할인 표기 상품' : '할인 기간 별도 표기 없음(공식 확인)');
  const cost12Line = p.c12 !== null ? `12개월 예상 총액 ${fmtWon(p.c12)}` : '';
  const calcUrl = `/calculator/?fee=${p.fee ?? ''}&dm=${p.dm ?? 0}&af=${p.af ?? (p.fee ?? '')}&name=${encodeURIComponent(`${p.brand} ${p.name}`)}`;

  return `
    <article class="plan-card">
      <div class="plan-top">
        <div>
          <div class="plan-brand">${esc(p.brand)}</div>
          <h2 class="plan-name">${esc(p.name)}</h2>
        </div>
        <div class="badges">
          <span class="badge badge-mno">${esc(p.mno)}</span>
          ${dtBadge}
          ${p.diff
            ? '<span class="badge badge-warn">변동 감지</span>'
            : '<span class="badge badge-ok">공식 일치</span>'}
        </div>
      </div>
      <div class="price-box">
        <div class="price-main">${fmtWon(p.fee)} <span>/ 월 (사은품 미차감)</span></div>
        <div class="price-sub">${esc(promoLine)}${cost12Line ? ` · ${cost12Line}` : ''}</div>
      </div>
      <div class="spec-list">
        <div class="spec-item"><strong>데이터</strong>${esc(p.dl)}</div>
        <div class="spec-item"><strong>통화</strong>${esc(p.vl)}</div>
        <div class="spec-item"><strong>문자</strong>${esc(p.sl)}</div>
      </div>
      <div class="card-actions">
        <button type="button" class="btn btn-fav ${isFav ? 'active' : ''}" data-fav="${esc(p.id)}">${isFav ? '♥ 찜함' : '♡ 찜'}</button>
        <a class="btn" href="${calcUrl}">계산기</a>
        ${p.url ? `<a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">공식 확인 ↗</a>` : ''}
      </div>
    </article>
  `;
}

// ==========================================
// 1. 메인 요금제 비교 페이지 (/)
// ==========================================
async function initComparePage() {
  const grid = document.getElementById('plan-grid');
  if (!grid) return;

  const qInput = document.getElementById('f-query');
  const mnoSel = document.getElementById('f-mno');
  const dataSel = document.getElementById('f-data');
  const qosSel = document.getElementById('f-qos');
  const maxFeeSel = document.getElementById('f-maxfee');
  const sortSel = document.getElementById('f-sort');
  const exactOnlyCb = document.getElementById('f-exact-only');
  const favOnlyCb = document.getElementById('f-fav-only');
  const countEl = document.getElementById('result-count');
  const loadMoreBtn = document.getElementById('btn-load-more');
  const tabBtns = document.querySelectorAll('[data-dt-tab]');

  let allPlans = [];
  let filtered = [];
  let shown = 24;
  let activeDt = 'ALL';
  const favs = getFavs();

  const params = new URLSearchParams(window.location.search);
  if (params.get('brand') && qInput) qInput.value = params.get('brand');
  if (params.get('tab')) activeDt = params.get('tab');

  try {
    const res = await fetch('/data/plans-live.json');
    const data = await res.json();
    allPlans = data.items || [];
    const s = data.summary || {};
    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setText('stat-published', `${(s.published_total || 0).toLocaleString('ko-KR')}개`);
    setText('stat-exact', `공식 일치 ${(s.exact_match_total || 0).toLocaleString('ko-KR')} · 변동감지 ${(s.fee_diff_total || 0).toLocaleString('ko-KR')}`);
    setText('stat-lifetime', `${(s.lifetime_total || 0).toLocaleString('ko-KR')}개 / ${(s.fixed_term_total || 0).toLocaleString('ko-KR')}개`);
    setText('stat-carriers', `${s.active_carriers || 0}개 통신사`);
    setText('stat-isolated', `오류 격리 ${s.isolated_carriers || 0}개사 (${(s.isolated_total || 0).toLocaleString('ko-KR')}건)`);
    setText('stat-updated', fmtKst(data.generated_at_utc));
  } catch {
    grid.innerHTML = '<div class="panel">요금제 데이터를 불러오지 못했습니다.</div>';
    return;
  }

  function syncTabUi() {
    tabBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-dt-tab') === activeDt));
  }

  function applyFilters(resetPage = true) {
    const q = (qInput?.value || '').trim().toLowerCase();
    const mno = mnoSel?.value || 'ALL';
    const dataFilter = dataSel?.value || 'ALL';
    const qosMin = Number(qosSel?.value || 0);
    const maxFee = Number(maxFeeSel?.value || 0);
    const sortBy = sortSel?.value || 'fee_asc';
    const exactOnly = Boolean(exactOnlyCb?.checked);
    const favOnly = Boolean(favOnlyCb?.checked);

    filtered = allPlans.filter((p) => {
      if (activeDt === 'LIFETIME' && p.dt !== 'LIFETIME_LABEL') return false;
      if (activeDt === 'PROMO' && p.dt !== 'FIXED_TERM') return false;
      if (activeDt === 'UNDER3000' && !(typeof p.fee === 'number' && p.fee <= 3000)) return false;

      if (exactOnly && p.diff) return false;
      if (favOnly && !favs.has(p.id)) return false;
      if (mno !== 'ALL' && p.mno !== mno) return false;
      if (maxFee > 0 && (p.fee === null || p.fee > maxFee)) return false;
      if (qosMin > 0 && !(typeof p.qos === 'number' && p.qos >= qosMin)) return false;

      if (dataFilter === '100GB' && !(typeof p.dgb === 'number' && p.dgb >= 100)) return false;
      if (dataFilter === '10GB' && !(typeof p.dgb === 'number' && p.dgb >= 10)) return false;
      if (dataFilter === '5GB' && !(typeof p.dgb === 'number' && p.dgb >= 5 && p.dgb < 10)) return false;
      if (dataFilter === 'UNDER5GB' && !(typeof p.dgb === 'number' && p.dgb > 0 && p.dgb < 5)) return false;

      if (q) {
        const hay = `${p.brand} ${p.name} ${p.mno} ${p.dl}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'c12_asc') return (a.c12 ?? 99999999) - (b.c12 ?? 99999999);
      if (sortBy === 'data_desc') return (b.dgb ?? -1) - (a.dgb ?? -1);
      return (a.fee ?? 99999999) - (b.fee ?? 99999999);
    });

    if (resetPage) shown = 24;
    render();
  }

  function render() {
    if (countEl) countEl.textContent = `검색 결과 ${filtered.length.toLocaleString('ko-KR')}개 (찜 ${favs.size}개)`;
    if (!filtered.length) {
      grid.innerHTML = '<div class="panel">조건에 맞는 요금제가 없습니다. 필터를 완화해 다시 검색해 보세요.</div>';
      if (loadMoreBtn) loadMoreBtn.style.display = 'none';
      return;
    }
    grid.innerHTML = filtered.slice(0, shown).map((p) => renderPlanCard(p, favs)).join('');
    if (loadMoreBtn) {
      loadMoreBtn.style.display = shown < filtered.length ? 'inline-flex' : 'none';
      loadMoreBtn.textContent = `더 보기 (${shown} / ${filtered.length})`;
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeDt = btn.getAttribute('data-dt-tab');
      syncTabUi();
      applyFilters(true);
    });
  });

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fav]');
    if (!btn) return;
    const id = btn.getAttribute('data-fav');
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    saveFavs(favs);
    render();
  });

  [qInput, mnoSel, dataSel, qosSel, maxFeeSel, sortSel, exactOnlyCb, favOnlyCb].forEach((el) => {
    if (!el) return;
    el.addEventListener(el.tagName === 'INPUT' && el.type === 'search' ? 'input' : 'change', () => applyFilters(true));
  });
  loadMoreBtn?.addEventListener('click', () => { shown += 24; render(); });

  syncTabUi();
  applyFilters(true);
}

// ==========================================
// 2. 평생·쌀먹 특가 & 쌀먹·90일 MNP 계산기 (/deals/)
// ==========================================
async function initDealsPage() {
  const ultraGrid = document.getElementById('deals-ultra-grid');
  if (!ultraGrid) return;

  const lifeGrid = document.getElementById('deals-life-grid');
  const favs = getFavs();

  // 쌀먹·메뚜기 실전 계산기 + KTOA 90일 제한 해제일
  const sForm = document.getElementById('ssalmeok-form');
  const sStart = document.getElementById('sm-start');
  if (sStart && !sStart.value) sStart.value = new Date().toISOString().slice(0, 10);

  function updateSsalmeok() {
    const fee = Math.max(0, Number(document.getElementById('sm-fee').value || 0));
    const months = Math.max(1, Number(document.getElementById('sm-months').value || 6));
    const sim = Math.max(0, Number(document.getElementById('sm-sim').value || 0));
    const reward = Math.max(0, Number(document.getElementById('sm-reward').value || 0));
    const startStr = sStart.value;

    const realBill = fee * months + sim;
    const netAfterReward = realBill - reward;
    const avgReal = Math.round(realBill / months);
    const avgNet = Math.round(netAfterReward / months);

    let dateHtml = '';
    if (startStr) {
      const d0 = new Date(`${startStr}T00:00:00`);
      const addDays = (days) => { const d = new Date(d0); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };
      const endPromo = new Date(d0); endPromo.setMonth(endPromo.getMonth() + months);
      dateHtml = `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid #bfdbfe;font-size:0.9rem;">
          <div>• KTOA 중립기관 예외 이동 가능(개통+15일): <strong>${addDays(15)}</strong></div>
          <div>• 자유 번호이동 가능(개통+91일, 3개월 제한 해제): <strong>${addDays(91)}</strong></div>
          <div>• 유지 기간 종료 예정일(${months}개월): <strong>${endPromo.toISOString().slice(0, 10)}</strong></div>
        </div>
      `;
    }

    document.getElementById('ssalmeok-out').innerHTML = `
      <div><strong>① 실제 청구 총액 (사은품 미차감): ${fmtWon(realBill)}</strong> (월 평균 ${fmtWon(avgReal)})</div>
      <div style="margin-top:6px;">② 참고 — 사은품(${fmtWon(reward)}) 정상 수령 시 체감 순부담:
        <strong style="color:${netAfterReward <= 0 ? '#047857' : '#1d4ed8'};">
          ${netAfterReward <= 0 ? `${fmtWon(Math.abs(netAfterReward))} 순이득` : `${fmtWon(netAfterReward)} (월 ${fmtWon(avgNet)})`}
        </strong>
      </div>
      ${dateHtml}
    `;
  }
  sForm?.addEventListener('input', updateSsalmeok);
  updateSsalmeok();

  try {
    const res = await fetch('/data/plans-live.json');
    const items = (await res.json()).items || [];

    const ultra = items.filter((p) => !p.diff && typeof p.fee === 'number' && p.fee <= 3000)
      .sort((a, b) => a.fee - b.fee || (b.dgb ?? 0) - (a.dgb ?? 0)).slice(0, 12);
    const lifetime = items.filter((p) => !p.diff && p.dt === 'LIFETIME_LABEL' && typeof p.fee === 'number' && p.fee <= 15000)
      .sort((a, b) => a.fee - b.fee).slice(0, 12);

    ultraGrid.innerHTML = ultra.map((p) => renderPlanCard(p, favs)).join('');
    if (lifeGrid) lifeGrid.innerHTML = lifetime.map((p) => renderPlanCard(p, favs)).join('');
  } catch {
    ultraGrid.innerHTML = '<div class="panel">특가 데이터를 불러오지 못했습니다.</div>';
  }
}

// ==========================================
// 3. 계산기 & 내 회선 로컬 관리 (/calculator/)
// ==========================================
async function initCalculatorPage() {
  const costForm = document.getElementById('calc-cost-form');
  if (!costForm) return;

  const params = new URLSearchParams(window.location.search);
  if (params.get('fee')) document.getElementById('c-fee').value = params.get('fee');
  if (params.get('dm')) document.getElementById('c-dm').value = params.get('dm');
  if (params.get('af')) document.getElementById('c-af').value = params.get('af');
  const prefillLabel = document.getElementById('c-prefill-name');
  if (params.get('name') && prefillLabel) prefillLabel.textContent = `선택한 요금제: ${params.get('name')}`;

  function updateCost() {
    const fee = Math.max(0, Number(document.getElementById('c-fee').value || 0));
    const dm = Math.max(0, Number(document.getElementById('c-dm').value || 0));
    const af = Math.max(0, Number(document.getElementById('c-af').value || fee));
    const sim = Math.max(0, Number(document.getElementById('c-sim').value || 0));
    const total12 = fee * Math.min(dm, 12) + af * (12 - Math.min(dm, 12)) + sim;
    const total24 = fee * Math.min(dm, 24) + af * (24 - Math.min(dm, 24)) + sim;
    document.getElementById('calc-cost-out').innerHTML = `
      <div>12개월 총 실부담: <strong>${fmtWon(total12)}</strong> (월 평균 ${fmtWon(Math.round(total12 / 12))})</div>
      <div style="margin-top:6px;">24개월 총 실부담: <strong>${fmtWon(total24)}</strong> (월 평균 ${fmtWon(Math.round(total24 / 24))})</div>
      <div style="font-size:0.82rem;color:#475569;margin-top:6px;">※ 사은품·상품권 금액은 차감하지 않은 실제 청구 기준입니다.</div>
    `;
  }
  costForm.addEventListener('input', updateCost);
  updateCost();

  const promoForm = document.getElementById('calc-promo-form');
  const startInput = document.getElementById('p-start');
  if (startInput && !startInput.value) startInput.value = new Date().toISOString().slice(0, 10);
  function updatePromo() {
    const startVal = startInput.value;
    const months = Math.max(1, Number(document.getElementById('p-months').value || 7));
    if (!startVal) return;
    const d = new Date(`${startVal}T00:00:00`);
    const end = new Date(d); end.setMonth(end.getMonth() + months);
    const switchDate = new Date(end); switchDate.setDate(switchDate.getDate() - 7);
    const mnpFree = new Date(d); mnpFree.setDate(mnpFree.getDate() + 91);
    const diffDays = Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const fmtDate = (dt) => dt.toISOString().slice(0, 10);
    document.getElementById('calc-promo-out').innerHTML = `
      <div>프로모션 종료 예정일: <strong>${fmtDate(end)}</strong> (${diffDays >= 0 ? `D-${diffDays}` : `${Math.abs(diffDays)}일 경과`})</div>
      <div style="margin-top:6px;">추천 갈아타기 준비일(7일 전): <strong>${fmtDate(switchDate)}</strong></div>
      <div style="margin-top:6px;">KTOA 90일 제한 자동 해제일: <strong>${fmtDate(mnpFree)}</strong></div>
    `;
  }
  promoForm.addEventListener('input', updatePromo);
  updatePromo();

  let livePlans = [];
  try { livePlans = (await (await fetch('/data/plans-live.json')).json()).items || []; } catch {}
  const fitForm = document.getElementById('calc-fit-form');
  function updateFit() {
    const needGb = Number(document.getElementById('fit-gb').value || 7);
    const wantMno = document.getElementById('fit-mno').value || 'ALL';
    const wantQos = document.getElementById('fit-qos').checked;
    const out = document.getElementById('calc-fit-out');
    const matches = livePlans
      .filter((p) => !p.diff && typeof p.fee === 'number')
      .filter((p) => wantMno === 'ALL' || p.mno === wantMno)
      .filter((p) => typeof p.dgb === 'number' && p.dgb >= needGb)
      .filter((p) => !wantQos || (p.qos && p.qos > 0))
      .sort((a, b) => (a.c12 ?? a.fee * 12) - (b.c12 ?? b.fee * 12))
      .slice(0, 5);
    if (!matches.length) { out.innerHTML = '조건에 맞는 공식 일치 요금제가 없습니다.'; return; }
    out.innerHTML = '<ol style="margin:0;padding-left:18px;">' + matches.map((p) =>
      `<li style="margin-bottom:6px;"><strong>${esc(p.brand)}</strong> ${esc(p.name)} (${esc(p.mno)}) — 월 <strong>${fmtWon(p.fee)}</strong> · ${esc(p.dl)} ${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">[공식 ↗]</a>` : ''}</li>`
    ).join('') + '</ol>';
  }
  fitForm.addEventListener('input', updateFit);
  fitForm.addEventListener('change', updateFit);
  updateFit();

  const lineForm = document.getElementById('my-line-form');
  const lineList = document.getElementById('my-lines-list');
  const exportBtn = document.getElementById('btn-export-lines');
  const importInput = document.getElementById('input-import-lines');
  const loadLines = () => { try { return JSON.parse(localStorage.getItem(LINES_KEY) || '[]'); } catch { return []; } };
  const saveLines = (arr) => { localStorage.setItem(LINES_KEY, JSON.stringify(arr)); scheduleCloudSync(); };
  function renderLines() {
    const lines = loadLines();
    if (!lines.length) { lineList.innerHTML = '<p style="color:#475569;margin:8px 0 0;">저장된 내 회선이 없습니다.</p>'; return; }
    lineList.innerHTML = '<div class="table-wrap"><table><thead><tr><th>회선 / 통신사</th><th>요금제</th><th class="num">월 요금</th><th>개통일</th><th>할인 종료</th><th>관리</th></tr></thead><tbody>'
      + lines.map((l, idx) => {
        const end = new Date(`${l.start}T00:00:00`); end.setMonth(end.getMonth() + Number(l.months || 0));
        return `<tr><td><strong>${esc(l.carrier)}</strong></td><td>${esc(l.plan)}</td><td class="num">${fmtWon(Number(l.fee))}</td><td>${esc(l.start)}</td><td>${l.months > 0 ? end.toISOString().slice(0, 10) : '평생/미지정'}</td><td><button type="button" class="btn" data-del-line="${idx}">삭제</button></td></tr>`;
      }).join('') + '</tbody></table></div>';
  }
  lineForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const lines = loadLines();
    lines.push({
      carrier: document.getElementById('ml-carrier').value.trim(),
      plan: document.getElementById('ml-plan').value.trim(),
      fee: Number(document.getElementById('ml-fee').value || 0),
      start: document.getElementById('ml-start').value,
      months: Number(document.getElementById('ml-months').value || 0),
    });
    saveLines(lines); lineForm.reset(); renderLines();
  });
  lineList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del-line]');
    if (!btn) return;
    const lines = loadLines(); lines.splice(Number(btn.getAttribute('data-del-line')), 1); saveLines(lines); renderLines();
  });
  exportBtn?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(loadLines(), null, 2)], { type: 'application/json' }));
    a.download = `yogeumpick-my-lines-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });
  importInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try { const parsed = JSON.parse(await file.text()); if (Array.isArray(parsed)) { saveLines(parsed); renderLines(); } }
    catch { alert('올바른 JSON 백업 파일이 아닙니다.'); }
  });
  window.addEventListener('yogeumpick:synced', renderLines);
  renderLines();
}

// ==========================================
// 4. 통신사별 현황 (/carriers/)
// ==========================================
async function initCarriersPage() {
  const activeBody = document.getElementById('carriers-active-body');
  const isolatedBody = document.getElementById('carriers-isolated-body');
  if (!activeBody || !isolatedBody) return;
  try {
    const data = await (await fetch('/data/sync-status.json')).json();
    const upd = document.getElementById('carriers-updated');
    if (upd) upd.textContent = `최근 자동 점검: ${fmtKst(data.generated_at_utc)}`;
    activeBody.innerHTML = (data.active_carriers || []).map((c) => `
      <tr>
        <td><strong>${esc(c.brand)}</strong></td>
        <td class="num">${c.published.toLocaleString('ko-KR')}개</td>
        <td class="num">${c.exact_match.toLocaleString('ko-KR')}개</td>
        <td class="num">${c.fee_diff_observed.toLocaleString('ko-KR')}개</td>
        <td><span class="badge badge-ok">자동 게시 중</span></td>
        <td><a href="/?brand=${encodeURIComponent(c.brand)}">요금제 보기 →</a></td>
      </tr>
    `).join('');
    isolatedBody.innerHTML = (data.isolated_carriers || []).map((c) => `
      <tr>
        <td><strong>${esc(c.brand)}</strong></td>
        <td class="num">${c.isolated.toLocaleString('ko-KR')}개</td>
        <td><span class="badge badge-err">자동 격리</span></td>
        <td><code>${esc(Object.entries(c.isolated_statuses || {}).map(([k, v]) => `${k} (${v})`).join(', '))}</code></td>
      </tr>
    `).join('');
  } catch {
    activeBody.innerHTML = '<tr><td colspan="6">현황 데이터를 불러오지 못했습니다.</td></tr>';
  }
}

initComparePage();
initDealsPage();
initCalculatorPage();
initCarriersPage();


// ==========================================
// 5. Google 로그인 & Cloudflare D1 자동 동기화
// ==========================================
const GOOGLE_CLIENT_ID = '922640095405-nl2m6ingvuqhhmh3oml8tdg152mphhhd.apps.googleusercontent.com';
let currentUser = null;
let syncTimer = null;

function readLocalLines() {
  try { return JSON.parse(localStorage.getItem(LINES_KEY) || '[]'); } catch { return []; }
}

function mergeLines(localArr, remoteArr) {
  const seen = new Set();
  const out = [];
  for (const item of [...remoteArr, ...localArr]) {
    const key = `${item.carrier}|${item.plan}|${item.start}|${item.fee}`;
    if (!seen.has(key)) { seen.add(key); out.push(item); }
  }
  return out;
}

function scheduleCloudSync() {
  if (!currentUser) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    try {
      const res = await fetch('/api/sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: readLocalLines(), favs: Array.from(getFavs()) }),
      });
      if (res.ok) {
        const banner = document.getElementById('sync-status-banner');
        if (banner && currentUser) {
          banner.innerHTML = `<span><strong>${esc(currentUser.name)}</strong>님 계정으로 클라우드 동기화 완료 (${new Date().toLocaleTimeString('ko-KR')})</span>`;
        }
      }
    } catch {}
  }, 350);
}

function renderAuthSlot() {
  const slot = document.getElementById('auth-slot');
  const banner = document.getElementById('sync-status-banner');
  if (!slot) return;

  if (currentUser) {
    slot.innerHTML = `
      <span class="auth-user" title="${esc(currentUser.email)}">${esc(currentUser.name)} · 동기화</span>
      <button type="button" class="btn" id="btn-logout" style="padding:6px 10px;font-size:0.8rem;">로그아웃</button>
    `;
    document.getElementById('btn-logout')?.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      currentUser = null;
      location.reload();
    });
    if (banner) {
      banner.innerHTML = `<span><strong>${esc(currentUser.name)}</strong>(${esc(currentUser.email)})님 계정으로 PC·모바일 자동 동기화가 활성화되어 있습니다.</span>`;
    }
  } else {
    slot.innerHTML = '<div id="g-signin-btn"></div>';
    initGoogleButton();
  }
}

async function handleGoogleCredential(response) {
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential }),
    });
    if (!res.ok) {
      alert('구글 로그인 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    const data = await res.json();
    currentUser = data.user;

    // 로컬과 서버 데이터 병합 후 양쪽 동기화
    const mergedLines = mergeLines(readLocalLines(), data.lines || []);
    const mergedFavs = Array.from(new Set([...Array.from(getFavs()), ...(data.favs || [])]));
    localStorage.setItem(LINES_KEY, JSON.stringify(mergedLines));
    localStorage.setItem(FAV_KEY, JSON.stringify(mergedFavs));

    await fetch('/api/sync', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: mergedLines, favs: mergedFavs }),
    });
    location.reload();
  } catch {
    alert('네트워크 오류가 발생했습니다.');
  }
}

function initGoogleButton(attempt = 0) {
  const container = document.getElementById('g-signin-btn');
  if (!container) return;
  if (window.google?.accounts?.id) {
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredential,
    });
    window.google.accounts.id.renderButton(container, {
      theme: 'outline',
      size: 'medium',
      text: 'signin_with',
      shape: 'pill',
      locale: 'ko',
    });
  } else if (attempt < 20) {
    setTimeout(() => initGoogleButton(attempt + 1), 250);
  }
}

async function initAuth() {
  try {
    const res = await fetch('/api/me');
    if (res.ok) {
      const data = await res.json();
      if (data.loggedIn && data.user) {
        currentUser = data.user;
        const mergedLines = mergeLines(readLocalLines(), data.lines || []);
        const mergedFavs = Array.from(new Set([...Array.from(getFavs()), ...(data.favs || [])]));
        localStorage.setItem(LINES_KEY, JSON.stringify(mergedLines));
        localStorage.setItem(FAV_KEY, JSON.stringify(mergedFavs));
        // 현재 페이지가 계산기/비교 페이지라면 최신 병합 데이터로 다시 그리기
        if (document.getElementById('my-lines-list')) {
          const ev = new Event('yogeumpick:synced');
          window.dispatchEvent(ev);
        }
      }
    }
  } catch {}
  renderAuthSlot();
}

initAuth();
