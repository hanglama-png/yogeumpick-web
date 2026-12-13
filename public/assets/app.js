const FAV_KEY = 'yogeumpick_favorites_v1';
const LINES_KEY = 'yogeumpick_my_lines_v1';

const fmtWon = (n) => (typeof n === 'number' && !Number.isNaN(n) ? `${n.toLocaleString('ko-KR')}원` : '공식 페이지 확인');

const fmtKst = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

function getFavs() {
  try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); }
  catch { return new Set(); }
}

function saveFavs(set) {
  localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(set)));
}

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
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
  const maxFeeSel = document.getElementById('f-maxfee');
  const sortSel = document.getElementById('f-sort');
  const exactOnlyCb = document.getElementById('f-exact-only');
  const favOnlyCb = document.getElementById('f-fav-only');
  const countEl = document.getElementById('result-count');
  const loadMoreBtn = document.getElementById('btn-load-more');

  let allPlans = [];
  let filtered = [];
  let shown = 24;
  const favs = getFavs();

  // URL 쿼리(?brand=...) 지원
  const params = new URLSearchParams(window.location.search);
  if (params.get('brand') && qInput) {
    qInput.value = params.get('brand');
  }

  try {
    const res = await fetch('/data/plans-live.json');
    const data = await res.json();
    allPlans = data.items || [];

    const s = data.summary || {};
    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setText('stat-published', `${(s.published_total || 0).toLocaleString('ko-KR')}개`);
    setText('stat-exact', `공식 일치 ${(s.exact_match_total || 0).toLocaleString('ko-KR')} · 변동감지 ${(s.fee_diff_total || 0).toLocaleString('ko-KR')}`);
    setText('stat-carriers', `${s.active_carriers || 0}개 통신사`);
    setText('stat-isolated', `오류 격리 ${s.isolated_carriers || 0}개사 (${(s.isolated_total || 0).toLocaleString('ko-KR')}건)`);
    setText('stat-updated', fmtKst(data.generated_at_utc));
  } catch (err) {
    grid.innerHTML = '<div class="panel">요금제 데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</div>';
    return;
  }

  function applyFilters(resetPage = true) {
    const q = (qInput?.value || '').trim().toLowerCase();
    const mno = mnoSel?.value || 'ALL';
    const dataFilter = dataSel?.value || 'ALL';
    const maxFee = Number(maxFeeSel?.value || 0);
    const sortBy = sortSel?.value || 'fee_asc';
    const exactOnly = Boolean(exactOnlyCb?.checked);
    const favOnly = Boolean(favOnlyCb?.checked);

    filtered = allPlans.filter((p) => {
      if (exactOnly && p.diff) return false;
      if (favOnly && !favs.has(p.id)) return false;
      if (mno !== 'ALL' && p.mno !== mno) return false;
      if (maxFee > 0 && (p.fee === null || p.fee > maxFee)) return false;

      if (dataFilter === 'UNLIMITED_QOS' && !(p.qos && p.qos > 0)) return false;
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
    if (countEl) {
      countEl.textContent = `검색 결과 ${filtered.length.toLocaleString('ko-KR')}개 (찜 ${favs.size}개)`;
    }
    if (filtered.length === 0) {
      grid.innerHTML = '<div class="panel">조건에 맞는 요금제가 없습니다. 필터를 완화해 다시 검색해 보세요.</div>';
      if (loadMoreBtn) loadMoreBtn.style.display = 'none';
      return;
    }

    const slice = filtered.slice(0, shown);
    grid.innerHTML = slice.map((p) => {
      const isFav = favs.has(p.id);
      const promoLine = (p.dm && p.af !== null)
        ? `${p.dm}개월 할인 후 월 ${fmtWon(p.af)}`
        : '할인 기간 별도 표기 없음(공식 페이지 확인)';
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
              ${p.diff
                ? '<span class="badge badge-warn" title="상품 페이지는 존재하나 표시요금 변동이 감지되었습니다">변동 감지</span>'
                : '<span class="badge badge-ok" title="공식 페이지와 표시요금 일치 확인">공식 일치</span>'}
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
    }).join('');

    if (loadMoreBtn) {
      loadMoreBtn.style.display = shown < filtered.length ? 'inline-flex' : 'none';
      loadMoreBtn.textContent = `더 보기 (${shown} / ${filtered.length})`;
    }
  }

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fav]');
    if (!btn) return;
    const id = btn.getAttribute('data-fav');
    if (favs.has(id)) favs.delete(id);
    else favs.add(id);
    saveFavs(favs);
    render();
  });

  [qInput, mnoSel, dataSel, maxFeeSel, sortSel, exactOnlyCb, favOnlyCb].forEach((el) => {
    if (!el) return;
    el.addEventListener(el.tagName === 'INPUT' && el.type === 'search' ? 'input' : 'change', () => applyFilters(true));
  });

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      shown += 24;
      render();
    });
  }

  applyFilters(true);
}

// ==========================================
// 2. 계산기 & 내 회선 로컬 관리 (/calculator/)
// ==========================================
async function initCalculatorPage() {
  const costForm = document.getElementById('calc-cost-form');
  if (!costForm) return;

  // URL 쿼리로 넘어온 요금제 자동 채움
  const params = new URLSearchParams(window.location.search);
  if (params.get('fee')) document.getElementById('c-fee').value = params.get('fee');
  if (params.get('dm')) document.getElementById('c-dm').value = params.get('dm');
  if (params.get('af')) document.getElementById('c-af').value = params.get('af');
  const prefillLabel = document.getElementById('c-prefill-name');
  if (params.get('name') && prefillLabel) {
    prefillLabel.textContent = `선택한 요금제: ${params.get('name')}`;
  }

  // 계산기 1: 12/24개월 총비용
  function updateCost() {
    const fee = Math.max(0, Number(document.getElementById('c-fee').value || 0));
    const dm = Math.max(0, Number(document.getElementById('c-dm').value || 0));
    const af = Math.max(0, Number(document.getElementById('c-af').value || fee));
    const sim = Math.max(0, Number(document.getElementById('c-sim').value || 0));

    const m12Promo = Math.min(dm, 12);
    const total12 = fee * m12Promo + af * (12 - m12Promo) + sim;
    const m24Promo = Math.min(dm, 24);
    const total24 = fee * m24Promo + af * (24 - m24Promo) + sim;

    document.getElementById('calc-cost-out').innerHTML = `
      <div>12개월 총 실부담: <strong>${fmtWon(total12)}</strong> (월 평균 ${fmtWon(Math.round(total12 / 12))})</div>
      <div style="margin-top:6px;">24개월 총 실부담: <strong>${fmtWon(total24)}</strong> (월 평균 ${fmtWon(Math.round(total24 / 24))})</div>
      <div style="font-size:0.82rem;color:#475569;margin-top:6px;">※ 사은품·상품권 금액은 차감하지 않은 실제 청구 기준 계산입니다.</div>
    `;
  }
  costForm.addEventListener('input', updateCost);
  updateCost();

  // 계산기 2: 프로모션 종료일 알림 계산기
  const promoForm = document.getElementById('calc-promo-form');
  const startInput = document.getElementById('p-start');
  if (startInput && !startInput.value) {
    startInput.value = new Date().toISOString().slice(0, 10);
  }
  function updatePromo() {
    const startVal = startInput.value;
    const months = Math.max(1, Number(document.getElementById('p-months').value || 7));
    if (!startVal) return;
    const d = new Date(`${startVal}T00:00:00`);
    const end = new Date(d);
    end.setMonth(end.getMonth() + months);
    const switchDate = new Date(end);
    switchDate.setDate(switchDate.getDate() - 7);
    const diffDays = Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

    const fmtDate = (dt) => dt.toISOString().slice(0, 10);
    document.getElementById('calc-promo-out').innerHTML = `
      <div>프로모션 종료 예정일: <strong>${fmtDate(end)}</strong> (${diffDays >= 0 ? `D-${diffDays}` : `${Math.abs(diffDays)}일 경과`})</div>
      <div style="margin-top:6px;">추천 갈아타기 준비일(7일 전): <strong>${fmtDate(switchDate)}</strong></div>
    `;
  }
  promoForm.addEventListener('input', updatePromo);
  updatePromo();

  // 계산기 3: 데이터 맞춤 Top 5 추천
  let livePlans = [];
  try {
    const r = await fetch('/data/plans-live.json');
    livePlans = (await r.json()).items || [];
  } catch {}

  const fitForm = document.getElementById('calc-fit-form');
  function updateFit() {
    const needGb = Number(document.getElementById('fit-gb').value || 10);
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

    if (!matches.length) {
      out.innerHTML = '조건에 맞는 공식 일치 요금제가 없습니다. 데이터나 통신망 조건을 조정해 보세요.';
      return;
    }
    out.innerHTML = '<ol style="margin:0;padding-left:18px;">' + matches.map((p) =>
      `<li style="margin-bottom:6px;"><strong>${esc(p.brand)}</strong> ${esc(p.name)} (${esc(p.mno)}) — 월 <strong>${fmtWon(p.fee)}</strong> · ${esc(p.dl)} ${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">[공식 ↗]</a>` : ''}</li>`
    ).join('') + '</ol>';
  }
  fitForm.addEventListener('input', updateFit);
  fitForm.addEventListener('change', updateFit);
  updateFit();

  // 내 회선 로컬 관리 (localStorage + JSON 백업/복원)
  const lineForm = document.getElementById('my-line-form');
  const lineList = document.getElementById('my-lines-list');
  const exportBtn = document.getElementById('btn-export-lines');
  const importInput = document.getElementById('input-import-lines');

  function loadLines() {
    try { return JSON.parse(localStorage.getItem(LINES_KEY) || '[]'); }
    catch { return []; }
  }
  function saveLines(arr) {
    localStorage.setItem(LINES_KEY, JSON.stringify(arr));
  }
  function renderLines() {
    const lines = loadLines();
    if (!lines.length) {
      lineList.innerHTML = '<p style="color:#475569;margin:8px 0 0;">저장된 내 회선이 없습니다. 위 양식에 추가하면 이 브라우저에 안전하게 보관됩니다.</p>';
      return;
    }
    lineList.innerHTML = '<div class="table-wrap"><table><thead><tr><th>회선 별칭 / 통신사</th><th>요금제</th><th class="num">월 요금</th><th>개통일</th><th>할인 종료</th><th>관리</th></tr></thead><tbody>'
      + lines.map((l, idx) => {
        const end = new Date(`${l.start}T00:00:00`);
        end.setMonth(end.getMonth() + Number(l.months || 0));
        const endStr = l.months > 0 ? end.toISOString().slice(0, 10) : '무기한/미지정';
        return `<tr>
          <td><strong>${esc(l.carrier)}</strong></td>
          <td>${esc(l.plan)}</td>
          <td class="num">${fmtWon(Number(l.fee))}</td>
          <td>${esc(l.start)}</td>
          <td>${esc(endStr)}</td>
          <td><button type="button" class="btn" data-del-line="${idx}">삭제</button></td>
        </tr>`;
      }).join('')
      + '</tbody></table></div>';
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
    saveLines(lines);
    lineForm.reset();
    renderLines();
  });

  lineList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del-line]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-del-line'));
    const lines = loadLines();
    lines.splice(idx, 1);
    saveLines(lines);
    renderLines();
  });

  exportBtn?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(loadLines(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `yogeumpick-my-lines-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });

  importInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed)) {
        saveLines(parsed);
        renderLines();
      }
    } catch {
      alert('올바른 JSON 백업 파일이 아닙니다.');
    }
  });

  renderLines();
}

// ==========================================
// 3. 통신사별 현황 페이지 (/carriers/)
// ==========================================
async function initCarriersPage() {
  const activeBody = document.getElementById('carriers-active-body');
  const isolatedBody = document.getElementById('carriers-isolated-body');
  if (!activeBody || !isolatedBody) return;

  try {
    const res = await fetch('/data/sync-status.json');
    const data = await res.json();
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

    isolatedBody.innerHTML = (data.isolated_carriers || []).map((c) => {
      const reasons = Object.entries(c.isolated_statuses || {}).map(([k, v]) => `${k} (${v})`).join(', ');
      return `
        <tr>
          <td><strong>${esc(c.brand)}</strong></td>
          <td class="num">${c.isolated.toLocaleString('ko-KR')}개</td>
          <td><span class="badge badge-err">자동 격리</span></td>
          <td><code>${esc(reasons)}</code></td>
        </tr>
      `;
    }).join('');
  } catch {
    activeBody.innerHTML = '<tr><td colspan="6">현황 데이터를 불러오지 못했습니다.</td></tr>';
  }
}

initComparePage();
initCalculatorPage();
initCarriersPage();
