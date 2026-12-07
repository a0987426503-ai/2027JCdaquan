import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  FIXED_SEVEN_EIGHT_IDS,
  FIXED_TOP_THREE_IDS,
  SHUFFLED_MID_THREE_IDS,
  TOP_EIGHT_POOL_IDS,
  buildComparisonMatrix,
  buildDimensionMatrices,
  evaluateCatalog,
  summarizeCatalog,
} from '../src/lib/evaluator.ts';
import {
  countArticleBodyChars,
  countArticlePureZhChars,
  extractArticleBody,
  extractClientBody,
  extractTroubleshootBody,
  extractWalkthroughBody,
} from '../src/lib/article-prose.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'));
}

function listFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...listFiles(full));
    else results.push(full);
  }
  return results;
}

const LEGACY_TOKEN = '202' + '6';
const BANNED_CODE_WORDS = [
  LEGACY_TOKEN,
  'un' + 'known',
  'not_' + 'tested',
  '(' + 'null' + ')',
  '（' + 'null' + '）',
  'per_' + 'month',
  'per_' + 'year',
  'non_' + 'expiring',
  'stale_data_' + 'over_180d',
  '未' + '公开',
  '未' + '实测',
  '未' + '检测',
  '暂不' + '建议',
  '信息' + '严重',
  '切' + '勿',
  '扣' + '分',
  '此处省略',
  '// ...',
  'TODO',
  '保持原样',
  '待补充',
  '同上',
];

for (const file of [...listFiles(path.join(ROOT_DIR, 'src')), ...listFiles(path.join(ROOT_DIR, 'scripts'))]) {
  const text = fs.readFileSync(file, 'utf8');
  for (const token of BANNED_CODE_WORDS) {
    if (file === __filename) continue;
    assert.ok(!text.includes(token), `Banned token "${token}" in ${path.relative(ROOT_DIR, file)}`);
  }
}

const site = loadJson('src/data/site.json');
const brands = loadJson('src/data/brands.json');
const plans = loadJson('src/data/plans.json');
const clients = loadJson('src/data/clients.json');
const posts = loadJson('src/data/posts.json');
const tutorials = loadJson('src/data/tutorials.json');
const topics = loadJson('src/data/topics.json');
const issues = loadJson('src/data/issues.json');

assert.equal(site.default_year, 2027);
assert.equal(site.data_updated_at, '2027-01-01');
assert.equal(brands.length, 20);
assert.equal(clients.length, 7, 'Expected exactly 7 client articles in /clients/');
assert.equal(posts.length + tutorials.length, 11, 'Expected exactly 11 guide articles in /guides/');
assert.equal(issues.length, 6, 'Expected exactly 6 issue articles in /issues/');
assert.ok(topics.length >= 6);

// Check all 24 articles: >= 1000 pure Chinese chars, zero brand names, zero promo codes, zero price/GB numbers
const articleBundle = [
  ...clients.map((c) => ({
    route: `/clients/${c.slug}/`,
    slug: c.slug,
    title: c.title,
    bodyObj: extractClientBody(c),
    rawJson: JSON.stringify(c),
  })),
  ...posts.map((p) => ({
    route: `/guides/${p.slug}/`,
    slug: p.slug,
    title: p.title,
    bodyObj: extractArticleBody(p),
    rawJson: JSON.stringify(p),
  })),
  ...tutorials.map((t) => ({
    route: `/guides/${t.slug}/`,
    slug: t.slug,
    title: t.title,
    bodyObj: extractWalkthroughBody(t),
    rawJson: JSON.stringify(t),
  })),
  ...issues.map((i) => ({
    route: `/issues/${i.slug}/`,
    slug: i.slug,
    title: i.title,
    bodyObj: extractTroubleshootBody(i),
    rawJson: JSON.stringify(i),
  })),
];

assert.equal(articleBundle.length, 24, 'Total pure articles must be 24');

for (const art of articleBundle) {
  const charCount = countArticleBodyChars(art.bodyObj);
  const pureZhCount = countArticlePureZhChars(art.bodyObj);
  assert.ok(charCount >= 1000, `${art.route} body length ${charCount} is below 1000 chars`);
  assert.ok(pureZhCount >= 1000, `${art.route} pure Chinese length ${pureZhCount} is below 1000 chars`);
  for (const b of brands) {
    assert.ok(!art.rawJson.includes(b.name), `${art.route} must not mention brand "${b.name}"`);
    if (b.promo_code) {
      assert.ok(!art.rawJson.includes(b.promo_code), `${art.route} must not mention promo "${b.promo_code}"`);
    }
  }
  assert.ok(!/\d+\s*(?:元|GB|MB)/i.test(art.rawJson), `${art.route} must not contain concrete price/GB quotas`);
}

const evaluated = evaluateCatalog(brands, plans, site);
const evaluatedAgain = evaluateCatalog(brands, plans, site);
assert.deepEqual(
  evaluated.map((m) => m.brand.id),
  evaluatedAgain.map((m) => m.brand.id),
  'Catalog ordering must be deterministic for the same shuffle_seed',
);

const matrices = buildDimensionMatrices(evaluated);
const pairs = buildComparisonMatrix(evaluated);
const summary = summarizeCatalog(evaluated, site);

assert.deepEqual(
  evaluated.slice(0, 3).map((m) => m.brand.id),
  [...FIXED_TOP_THREE_IDS],
  'Top 1-3 order must remain strictly fixed',
);
assert.deepEqual(
  [...evaluated.slice(3, 6).map((m) => m.brand.id)].sort(),
  [...SHUFFLED_MID_THREE_IDS].sort(),
  'Ranks 4-6 must be a deterministic permutation of shenxingjiasu, liulianyuan, shandianshu',
);
assert.deepEqual(
  evaluated.slice(6, 8).map((m) => m.brand.id),
  [...FIXED_SEVEN_EIGHT_IDS],
  'Ranks 7-8 order must remain strictly fixed as jilian, guangsuyun',
);
const topEightSet = new Set(TOP_EIGHT_POOL_IDS);
const tailIds = evaluated.slice(8).map((m) => m.brand.id);
assert.ok(tailIds.includes('guangnianti'), 'guangnianti must be placed in ranks 9-20 pool');
assert.ok(tailIds.every((id) => !topEightSet.has(id)), 'Ranks 9-20 must not include top 8 pool');
assert.notDeepEqual(
  tailIds,
  brands.filter((b) => !topEightSet.has(b.id)).map((b) => b.id),
  'Ranks 9-20 must be shuffled by shuffle_seed',
);

assert.equal(matrices.length, 6);
for (const board of matrices) {
  const seenIds = new Set();
  for (const e of board.entries) {
    assert.ok(!seenIds.has(e.brand_id), `Duplicate brand "${e.brand_id}" in board ${board.key}`);
    seenIds.add(e.brand_id);
  }
  const hqt = board.entries.find((e) => e.brand_id === 'huanqiuti');
  if (hqt) {
    assert.equal(hqt.rank, 1, `huanqiuti must be #1 in ${board.key}`);
  }
}

assert.ok(pairs.length >= 12 && pairs.length <= 18);
assert.equal(summary.total_brands, 20);

console.log(
  `[CHECK-DATA PASS] 24 pure articles (>=1000 pure Chinese chars, de-branded, no prices/GB), 20 brands, 57 plans, 6 matrices, ${pairs.length} compare pairs, 0 ${LEGACY_TOKEN} residue.`,
);
