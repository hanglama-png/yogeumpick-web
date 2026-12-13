import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PLANS = path.join(ROOT, 'public/data/plans-live.json');
const OUT_STATUS = path.join(ROOT, 'public/data/sync-status.json');

const PLANS_FILE = process.env.PLANS_FILE || '';
const CHECKS_FILE = process.env.CHECKS_FILE || '';
const PLANS_SOURCE_URL = process.env.PLANS_SOURCE_URL || 'https://www.mvnopick.com/plans.public.json';
const CHECKS_SOURCE_URL = process.env.CHECKS_SOURCE_URL || 'https://www.mvnopick.com/plan-checks.json';
const USER_AGENT = 'YogeumPick-AutoSync/1.0 (+https://mvnopick.com)';

async function loadJson(filePath, url) {
  if (filePath) {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  }
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} while fetching ${url}`);
  }
  return res.json();
}

function calcCost12m(fee, discountMonths, afterFee) {
  if (typeof fee !== 'number' || Number.isNaN(fee)) return null;
  if (typeof discountMonths === 'number' && discountMonths > 0 && discountMonths < 12 && typeof afterFee === 'number') {
    return fee * discountMonths + afterFee * (12 - discountMonths);
  }
  return fee * 12;
}

function formatDataLabel(plan) {
  const parts = [];
  if (typeof plan.data_gb === 'number') {
    parts.push(`${plan.data_gb % 1 === 0 ? plan.data_gb : plan.data_gb.toFixed(1)}GB`);
  } else if (typeof plan.data_mb === 'number' && plan.data_mb > 0) {
    parts.push(`${plan.data_mb}MB`);
  }
  if (typeof plan.daily_data_gb === 'number' && plan.daily_data_gb > 0) {
    parts.push(`매일 ${plan.daily_data_gb}GB`);
  }
  if (typeof plan.qos_kbps === 'number' && plan.qos_kbps > 0) {
    const mbps = plan.qos_kbps >= 1000 ? `${(plan.qos_kbps / 1000).toFixed(plan.qos_kbps % 1000 === 0 ? 0 : 1)}Mbps` : `${plan.qos_kbps}Kbps`;
    parts.push(`소진 후 ${mbps}`);
  }
  return parts.length ? parts.join(' + ') : '상세 페이지 확인';
}

function formatVoiceLabel(plan) {
  if (plan.voice_unlimited) return '기본제공';
  if (typeof plan.voice_minutes === 'number') return `${plan.voice_minutes}분`;
  return '확인 필요';
}

function formatSmsLabel(plan) {
  if (plan.sms_unlimited) return '기본제공';
  if (typeof plan.sms_count === 'number') return `${plan.sms_count}건`;
  return '확인 필요';
}

async function main() {
  const [plansRaw, checksRaw] = await Promise.all([
    loadJson(PLANS_FILE, PLANS_SOURCE_URL),
    loadJson(CHECKS_FILE, CHECKS_SOURCE_URL),
  ]);

  const plans = Array.isArray(plansRaw) ? plansRaw : (plansRaw.items || plansRaw.plans || []);
  const checks = (checksRaw && typeof checksRaw === 'object' && !Array.isArray(checksRaw))
    ? (checksRaw.checks || checksRaw)
    : {};

  const published = [];
  const carrierStats = new Map();
  const isolatedReasons = {};
  let exactMatchCount = 0;
  let feeDiffCount = 0;
  let isolatedCount = 0;

  for (const p of plans) {
    // B2B 합성 데이터 혼입 원천 차단
    if (p.synthetic === true || p.channel === 'B2B') continue;

    const brand = (p.brand || '기타').trim();
    if (!carrierStats.has(brand)) {
      carrierStats.set(brand, {
        brand,
        total: 0,
        published: 0,
        exact_match: 0,
        fee_diff_observed: 0,
        isolated: 0,
        isolated_statuses: {},
      });
    }
    const stat = carrierStats.get(brand);
    stat.total += 1;

    const check = checks[p.id] || {};
    const status = check.status || 'no_check';

    // 공식 페이지 상품 일치(product_matched)만 게시, 오류 통신사·상품은 자동 격리
    if (status !== 'product_matched') {
      isolatedCount += 1;
      stat.isolated += 1;
      isolatedReasons[status] = (isolatedReasons[status] || 0) + 1;
      stat.isolated_statuses[status] = (stat.isolated_statuses[status] || 0) + 1;
      continue;
    }

    const feeDiff = Boolean(check.display_fee_difference_observed);
    if (feeDiff) {
      feeDiffCount += 1;
      stat.fee_diff_observed += 1;
    } else {
      exactMatchCount += 1;
      stat.exact_match += 1;
    }
    stat.published += 1;

    const fee = typeof p.monthly_display_fee_won === 'number' ? p.monthly_display_fee_won : null;
    const discountMonths = typeof p.discount_months === 'number' ? p.discount_months : null;
    const afterFee = typeof p.after_discount_fee_won === 'number' ? p.after_discount_fee_won : null;

    published.push({
      id: p.id,
      brand,
      name: p.name,
      mno: p.mno || '미확인',
      fee,
      dm: discountMonths,
      af: afterFee,
      c12: calcCost12m(fee, discountMonths, afterFee),
      dgb: typeof p.data_gb === 'number' ? p.data_gb : null,
      qos: typeof p.qos_kbps === 'number' ? p.qos_kbps : null,
      dl: formatDataLabel(p),
      vl: formatVoiceLabel(p),
      sl: formatSmsLabel(p),
      url: p.official_url || '',
      chk: check.attempted_at_utc || p.observed_at_utc || null,
      diff: feeDiff,
    });
  }

  // 기본 정렬: 공식 일치 우선 -> 월 요금 낮은순
  published.sort((a, b) => {
    if (a.diff !== b.diff) return a.diff ? 1 : -1;
    const fa = a.fee ?? 9999999;
    const fb = b.fee ?? 9999999;
    return fa - fb;
  });

  const nowIso = new Date().toISOString();
  const carrierList = Array.from(carrierStats.values()).sort((a, b) => b.published - a.published || b.total - a.total);
  const activeCarriers = carrierList.filter((c) => c.published > 0);
  const isolatedCarriers = carrierList.filter((c) => c.published === 0);

  const livePayload = {
    schema_version: '2.0',
    generated_at_utc: nowIso,
    canonical_origin: 'https://mvnopick.com',
    channel: 'B2C',
    rewards_deducted: false,
    policy_note: '사은품·상품권·제휴카드 할인 금액은 월 표시요금에서 차감하지 않습니다.',
    summary: {
      catalog_total: plans.length,
      published_total: published.length,
      exact_match_total: exactMatchCount,
      fee_diff_total: feeDiffCount,
      isolated_total: isolatedCount,
      active_carriers: activeCarriers.length,
      isolated_carriers: isolatedCarriers.length,
    },
    items: published,
  };

  const statusPayload = {
    generated_at_utc: nowIso,
    canonical_origin: 'https://mvnopick.com',
    rewards_deducted: false,
    summary: livePayload.summary,
    isolated_reasons: isolatedReasons,
    active_carriers: activeCarriers,
    isolated_carriers: isolatedCarriers,
  };

  await fs.mkdir(path.dirname(OUT_PLANS), { recursive: true });
  await fs.writeFile(OUT_PLANS, JSON.stringify(livePayload), 'utf-8');
  await fs.writeFile(OUT_STATUS, JSON.stringify(statusPayload, null, 2), 'utf-8');

  console.log(`[build-live-plans] Done: published=${published.length} (exact=${exactMatchCount}, fee_diff=${feeDiffCount}), isolated=${isolatedCount}, active_carriers=${activeCarriers.length}, isolated_carriers=${isolatedCarriers.length}`);
}

main().catch((err) => {
  console.error('[build-live-plans] Failed:', err);
  process.exit(1);
});
