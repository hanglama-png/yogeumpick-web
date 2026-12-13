import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

async function walkHtml(dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walkHtml(full, out);
    else if (e.name.endsWith('.html')) out.push(full);
  }
  return out;
}

async function main() {
  const errors = [];

  // 1. Verify _redirects
  const redirects = await fs.readFile(path.join(PUBLIC_DIR, '_redirects'), 'utf-8');
  if (!redirects.includes('https://www.mvnopick.com/* https://mvnopick.com/:splat 301!')) {
    errors.push('_redirects에 www -> 비-www 301 리디렉션 규칙이 누락되었습니다.');
  }

  // 2. Verify canonical URLs in all HTML files
  const htmlFiles = await walkHtml(PUBLIC_DIR);
  for (const f of htmlFiles) {
    const html = await fs.readFile(f, 'utf-8');
    const rel = path.relative(PUBLIC_DIR, f);
    if (!html.includes('<link rel="canonical" href="https://mvnopick.com/')) {
      errors.push(`${rel}: canonical URL이 https://mvnopick.com/ 형식이 아닙니다.`);
    }
    if (html.includes('rel="canonical" href="https://www.mvnopick.com')) {
      errors.push(`${rel}: canonical URL에 www가 포함되어 있습니다.`);
    }
  }

  // 3. Verify plans-live.json
  const liveRaw = await fs.readFile(path.join(PUBLIC_DIR, 'data/plans-live.json'), 'utf-8');
  const live = JSON.parse(liveRaw);
  if (live.rewards_deducted !== false) {
    errors.push('plans-live.json: rewards_deducted가 false로 고정되어 있지 않습니다.');
  }
  if (live.channel !== 'B2C') {
    errors.push('plans-live.json: channel이 B2C가 아닙니다.');
  }
  if (!Array.isArray(live.items) || live.items.length === 0) {
    errors.push('plans-live.json: 게시 요금제가 0건입니다.');
  }

  if (errors.length > 0) {
    console.error('[validate-site] FAILED:\n - ' + errors.join('\n - '));
    process.exit(1);
  }
  console.log(`[validate-site] OK: ${htmlFiles.length} HTML pages, ${live.items.length} live B2C plans, canonical=https://mvnopick.com, rewards_deducted=false`);
}

main().catch((err) => {
  console.error('[validate-site] Error:', err);
  process.exit(1);
});
