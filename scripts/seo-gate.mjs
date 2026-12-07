import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FIXED_SEVEN_EIGHT_IDS,
  FIXED_TOP_THREE_IDS,
  SHUFFLED_MID_THREE_IDS,
  TOP_EIGHT_POOL_IDS,
  buildComparisonMatrix,
  buildDimensionMatrices,
  evaluateCatalog,
} from '../src/lib/evaluator.ts';
import {
  countArticleBodyChars,
  countArticlePureZhChars,
  extractArticleBody,
  extractClientBody,
  extractTroubleshootBody,
  extractWalkthroughBody,
} from '../src/lib/article-prose.ts';
import { resolveSiteOrigin } from '../src/lib/site-origin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const LEGACY_TOKEN = '202' + '6';

const BANNED_VISIBLE_TOKENS = [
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
  '不' + '确定性',
];

const LEDGER_BANNED_TOKENS = [
  '全' + '库',
  '在库' + '样本',
  '参数' + '档案',
  '台' + '账',
  '名' + '录',
  '清' + '单',
  '变体' + ' C',
  'SS' + 'OT',
];

const PLACEHOLDER_TOKENS = [
  '此处' + '省略',
  '//' + ' ...',
  'TO' + 'DO',
  '待' + '补充',
  '同' + '上',
  '保持' + '原样',
];

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'));
}

function collectFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.astro') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full));
    else out.push(full);
  }
  return out;
}

function unescapeAttr(val) {
  return val
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

function parseAttrs(tagOpen) {
  const attrs = {};
  const re = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(tagOpen)) !== null) {
    attrs[m[1].toLowerCase()] = unescapeAttr(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function htmlToRoute(filePath) {
  const rel = path.relative(DIST_DIR, filePath).replace(/\\/g, '/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  return `/${rel}`;
}

function routeToFile(routePath) {
  const clean = routePath.split('#')[0].split('?')[0].replace(/^\//, '');
  if (!clean) return path.join(DIST_DIR, 'index.html');
  if (/\.(xml|json|txt|html)$/i.test(clean)) return path.join(DIST_DIR, clean);
  return path.join(DIST_DIR, clean, 'index.html');
}

function addDays(isoDate, delta) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function main() {
  const errors = [];
  const fail = (tag, msg) => errors.push(`[${tag}] ${msg}`);

  if (!fs.existsSync(DIST_DIR)) {
    console.error('[FATAL] dist/ 目录不存在，请先执行 astro build。');
    process.exit(1);
  }

  const indexNowPath = path.join(ROOT_DIR, 'scripts', 'push_indexnow.js');
  if (!fs.existsSync(indexNowPath)) {
    fail('INDEXNOW', '缺少 scripts/push_indexnow.js 推送脚本');
  }

  const site = readJson('src/data/site.json');
  const brands = readJson('src/data/brands.json');
  const plans = readJson('src/data/plans.json');
  const clientsJson = readJson('src/data/clients.json');
  const postsJson = readJson('src/data/posts.json');
  const tutorialsJson = readJson('src/data/tutorials.json');
  const issuesJson = readJson('src/data/issues.json');

  const baseUrl = resolveSiteOrigin();
  const robotsFile = path.join(DIST_DIR, 'robots.txt');
  if (!fs.existsSync(robotsFile)) {
    fail('ROBOTS', '缺少 dist/robots.txt');
  } else {
    const robotsTxt = fs.readFileSync(robotsFile, 'utf8');
    const sitemapLines = robotsTxt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^sitemap:/i.test(l));
    if (sitemapLines.length !== 1 || sitemapLines[0] !== `Sitemap: ${baseUrl}/sitemap.xml`) {
      fail('ROBOTS', `dist/robots.txt 必须仅包含唯一 Sitemap: ${baseUrl}/sitemap.xml（实际: ${sitemapLines.join(', ') || '无'}）`);
    }
  }
  const brandById = new Map(brands.map((b) => [b.id, b]));
  const validPromoCodes = new Set(
    brands.map((b) => b.promo_code).filter((c) => typeof c === 'string' && c.length > 0),
  );

  // 1. Baseline year & date
  if (site.default_year !== 2027) {
    fail('YEAR', `site.default_year 必须为 2027，当前 ${site.default_year}`);
  }
  if (site.data_updated_at !== '2027-01-01') {
    fail('DATE', `site.data_updated_at 必须为 2027-01-01，当前 ${site.data_updated_at}`);
  }

  // 2. Fixed #1-3, deterministic shuffled #4-6, fixed #7-8, guangnianti in #9-20 deterministic pool
  const currentEval = evaluateCatalog(brands, plans, site);
  const repeatEval = evaluateCatalog(brands, plans, site);
  if (
    JSON.stringify(currentEval.map((m) => m.brand.id)) !==
    JSON.stringify(repeatEval.map((m) => m.brand.id))
  ) {
    fail('RANK_DET', '相同 shuffle_seed 下两次演算排序不一致，未满足确定性可复现要求');
  }

  const topThreeActual = currentEval.slice(0, 3).map((m) => m.brand.id);
  if (JSON.stringify(topThreeActual) !== JSON.stringify([...FIXED_TOP_THREE_IDS])) {
    fail('TOP3', `前 3 固定顺位校验失败: ${topThreeActual.join(',')}`);
  }
  const midThreeActual = currentEval.slice(3, 6).map((m) => m.brand.id);
  if (JSON.stringify([...midThreeActual].sort()) !== JSON.stringify([...SHUFFLED_MID_THREE_IDS].sort())) {
    fail('MID456', `第 4~6 名成员校验失败: ${midThreeActual.join(',')}`);
  }
  const sevenEightActual = currentEval.slice(6, 8).map((m) => m.brand.id);
  if (JSON.stringify(sevenEightActual) !== JSON.stringify([...FIXED_SEVEN_EIGHT_IDS])) {
    fail('RANK78', `第 7~8 名固定顺位校验失败: ${sevenEightActual.join(',')}`);
  }
  const guangniantiEval = currentEval.find((m) => m.brand.id === 'guangnianti');
  if (!guangniantiEval || guangniantiEval.display_rank <= 8) {
    fail('GNT_POOL', `光年梯必须移出前 8 并纳入第 9 名及以后池，当前为 #${guangniantiEval?.display_rank}`);
  }
  if (currentEval[0]?.brand.id !== 'huanqiuti') {
    fail('PIN_TOP1', `全站总榜第 1 名必须为 huanqiuti，当前为 ${currentEval[0]?.brand.id}`);
  }

  const matrices = buildDimensionMatrices(currentEval);
  const hqtReport = [];
  for (const board of matrices) {
    const seen = new Set();
    for (const entry of board.entries) {
      if (seen.has(entry.brand_id)) {
        fail('BOARD_DUP', `榜单 ${board.key} 出现重复品牌 ${entry.brand_id}`);
      }
      seen.add(entry.brand_id);
    }
    const hqtEntry = board.entries.find((e) => e.brand_id === 'huanqiuti');
    if (hqtEntry) {
      if (hqtEntry.rank !== 1) {
        fail('PIN_TOP1', `榜单 ${board.title} 中环球梯未排在第 1 位（实际 #${hqtEntry.rank}）`);
      }
      hqtReport.push(`${board.title}: #${hqtEntry.rank} (${hqtEntry.value} ${hqtEntry.unit})`);
    } else {
      hqtReport.push(`${board.title}: 不涉及该条件维度`);
    }
  }

  const comparePairs = buildComparisonMatrix(currentEval);
  if (
    comparePairs.length > 0 &&
    comparePairs[0].brand_a_id !== 'huanqiuti' &&
    comparePairs[0].brand_b_id !== 'huanqiuti'
  ) {
    fail('PIN_TOP1', '对比页列表中未将环球梯（huanqiuti）相关对决置于首位');
  }

  // 3. +181d staleness probe
  const probeDate = addDays(site.data_updated_at, 181);
  const probeEval = evaluateCatalog(brands, plans, site, probeDate);
  for (const item of probeEval) {
    if (!item.risk.reasons.some((r) => r.code === 'aged_over_180d')) {
      fail('STALE_PROBE', `${item.brand.id} 在 +181 天探针检测下未触发巡检提示`);
    }
  }

  // 4. Scan src/, scripts/, public/, and dist/ for legacy year, placeholders, /go/, _redirects, 302 redirects
  const srcFiles = collectFiles(path.join(ROOT_DIR, 'src'));
  const scriptFiles = collectFiles(path.join(ROOT_DIR, 'scripts'));
  const publicFiles = collectFiles(path.join(ROOT_DIR, 'public'));
  const rootConfigFiles = ['astro.config.mjs', 'package.json', 'tsconfig.json']
    .map((n) => path.join(ROOT_DIR, n))
    .filter((p) => fs.existsSync(p));
  const distFiles = collectFiles(DIST_DIR);
  const htmlFiles = distFiles.filter((f) => f.endsWith('.html'));
  const xmlFiles = distFiles.filter((f) => f.endsWith('.xml'));

  let legacyYearHits = 0;
  let redirectHits = 0;
  let placeholderHits = 0;

  for (const f of [...srcFiles, ...scriptFiles, ...publicFiles, ...rootConfigFiles, ...distFiles]) {
    const rel = path.relative(ROOT_DIR, f);
    const content = fs.readFileSync(f, 'utf8');

    if (path.basename(f) === '_redirects' || rel.includes(`${path.sep}go${path.sep}`)) {
      redirectHits += 1;
      fail('REDIRECT_BAN', `发现禁止的跳转文件或 /go/ 路由: ${rel}`);
    }

    if (content.includes(LEGACY_TOKEN)) {
      legacyYearHits += 1;
      fail('LEGACY_YEAR', `${rel} 中检测到禁止年份 ${LEGACY_TOKEN}`);
    }

    if (f !== __filename && !rel.endsWith('check-data.mjs')) {
      for (const ph of PLACEHOLDER_TOKENS) {
        if (content.includes(ph)) {
          placeholderHits += 1;
          fail('PLACEHOLDER', `${rel} 中检测到禁止占位符 "${ph}"`);
        }
      }
    }

    const isDistOrSrc = f.startsWith(DIST_DIR) || f.startsWith(path.join(ROOT_DIR, 'src'));
    if (isDistOrSrc) {
      if (
        content.includes('href="/go/') ||
        content.includes("href='/go/") ||
        /href=["']https?:\/\/[^"']*\/go\//i.test(content) ||
        /http-equiv=["']refresh["']/i.test(content) ||
        /Response\.redirect\s*\(/i.test(content) ||
        /status:\s*302\b/.test(content)
      ) {
        redirectHits += 1;
        fail('REDIRECT_BAN', `${rel} 中存在 /go/ 或 302/refresh 跳转逻辑`);
      }
    }
  }

  let bannedVisibleHits = 0;
  let ledgerWordHits = 0;
  for (const f of distFiles) {
    const content = fs.readFileSync(f, 'utf8');
    for (const banned of BANNED_VISIBLE_TOKENS) {
      if (content.includes(banned)) {
        bannedVisibleHits += 1;
        fail('CODE_WORD', `${path.relative(DIST_DIR, f)} 存在待清理代码词/负面词 "${banned}"`);
      }
    }
    if (f.endsWith('.html')) {
      const visibleText = content
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ');
      if (/\b(?:null|undefined)\b/.test(visibleText)) {
        bannedVisibleHits += 1;
        fail('CODE_WORD', `${path.relative(DIST_DIR, f)} 可见正文出现 null/undefined 字样`);
      }
      for (const lw of LEDGER_BANNED_TOKENS) {
        if (visibleText.includes(lw)) {
          ledgerWordHits += 1;
          fail('LEDGER_WORD', `${path.relative(DIST_DIR, f)} 仍包含台账/生硬工程词 "${lw}"`);
        }
      }
    }
  }

  // 5. Single Sitemap & RSS completeness checks (only dist/sitemap.xml allowed, no sub-sitemaps)
  const sitemapXmlFiles = xmlFiles.filter((f) => path.basename(f).toLowerCase().includes('sitemap'));
  if (sitemapXmlFiles.length !== 1 || path.basename(sitemapXmlFiles[0]) !== 'sitemap.xml') {
    fail(
      'SITEMAP',
      `仅允许存在唯一 dist/sitemap.xml，禁止子地图（当前发现: ${sitemapXmlFiles.map((f) => path.relative(DIST_DIR, f)).join(', ') || '无'}）`,
    );
  }

  const sitemapFile = path.join(DIST_DIR, 'sitemap.xml');
  const sitemapRoutes = new Set();
  const compareSlugs = new Set();

  if (!fs.existsSync(sitemapFile)) {
    fail('SITEMAP', '缺少 dist/sitemap.xml');
  } else {
    const xml = fs.readFileSync(sitemapFile, 'utf8');
    if (/<sitemapindex\b/i.test(xml) || /<sitemap\b/i.test(xml)) {
      fail('SITEMAP', 'dist/sitemap.xml 禁止使用 sitemapindex 或包含子地图');
    }
    if (!/<urlset\b/i.test(xml)) {
      fail('SITEMAP', 'dist/sitemap.xml 必须是扁平 <urlset>');
    }
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => unescapeAttr(m[1].trim()));
    if (locs.length === 0) fail('SITEMAP', 'sitemap.xml 为空');
    if (locs.length < 20) {
      fail('SITEMAP', `sitemap.xml URL 数量过少 (${locs.length} < 20)`);
    }
    const seenLocs = new Set();
    for (const loc of locs) {
      if (seenLocs.has(loc)) {
        fail('SITEMAP', `sitemap.xml 存在重复 URL: ${loc}`);
        continue;
      }
      seenLocs.add(loc);
      if (!loc.startsWith(baseUrl)) {
        fail('SITEMAP', `sitemap.xml 域名不匹配: ${loc}`);
        continue;
      }
      if (loc.endsWith('.xml')) {
        fail('SITEMAP', `sitemap.xml 不得引用子地图 XML: ${loc}`);
        continue;
      }
      const route = loc.slice(baseUrl.length) || '/';
      sitemapRoutes.add(route);
      if (!fs.existsSync(routeToFile(route))) {
        fail('SITEMAP', `sitemap.xml 指向不存在的构建文件: ${route}`);
      }
      if (route.startsWith('/compare/') && route !== '/compare/') {
        const m = /^\/compare\/([^/]+)\/$/.exec(route);
        if (m) {
          const parts = m[1].split('-vs-');
          if (parts.length !== 2 || parts[0] >= parts[1]) {
            fail('COMPARE_DUP', `对比 slug 非字母序: ${m[1]}`);
          }
          const rev = `${parts[1]}-vs-${parts[0]}`;
          if (compareSlugs.has(rev)) {
            fail('COMPARE_DUP', `发现反向重复对比页: ${m[1]} 与 ${rev}`);
          }
          compareSlugs.add(m[1]);
        }
      }
    }
  }

  const feedFile = path.join(DIST_DIR, 'feed.xml');
  const feedLinks = new Set();
  if (!fs.existsSync(feedFile)) {
    fail('FEED', '缺少 dist/feed.xml');
  } else {
    const feedXml = fs.readFileSync(feedFile, 'utf8');
    if (!feedXml.includes('2027')) {
      fail('FEED', 'dist/feed.xml 未包含 2027 年份');
    }
    const itemLinks = [...feedXml.matchAll(/<item>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<\/item>/g)].map(
      (m) => unescapeAttr(m[1].trim()),
    );
    if (itemLinks.length < 18) {
      fail('FEED', `dist/feed.xml 条目数不足: ${itemLinks.length}`);
    }
    for (const url of itemLinks) {
      if (!url.startsWith(baseUrl)) {
        fail('FEED', `dist/feed.xml 包含外域条目: ${url}`);
        continue;
      }
      const route = url.slice(baseUrl.length) || '/';
      if (!fs.existsSync(routeToFile(route))) {
        fail('FEED', `dist/feed.xml 指向不存在页面: ${route}`);
      }
      feedLinks.add(route);
    }
  }

  // Verify rendered HTML tables keep huanqiuti at #1 wherever present
  for (const relCheck of ['index.html', 'providers/index.html', 'ranking/index.html']) {
    const fullCheck = path.join(DIST_DIR, relCheck);
    if (!fs.existsSync(fullCheck)) continue;
    const htmlCheck = fs.readFileSync(fullCheck, 'utf8');
    const tbodies = [...htmlCheck.matchAll(/<tbody[^>]*>([\s\S]*?)<\/tbody>/gi)];
    for (const tb of tbodies) {
      if (tb[1].includes('huanqiuti')) {
        const firstRow = /<tr[^>]*>([\s\S]*?)<\/tr>/i.exec(tb[1]);
        if (!firstRow || !firstRow[1].includes('huanqiuti')) {
          fail('PIN_TOP1', `渲染页面 ${relCheck} 的表格首行未将环球梯（huanqiuti）置于第 1 位`);
        }
      }
    }
  }

  // Verify all 24 articles exist in BOTH sitemap.xml AND feed.xml, with >= 1000 pure Chinese chars
  const articleList = [
    ...clientsJson.map((c) => ({
      slug: c.slug,
      title: c.title,
      route: `/clients/${c.slug}/`,
      count: countArticleBodyChars(extractClientBody(c)),
      pureZh: countArticlePureZhChars(extractClientBody(c)),
    })),
    ...postsJson.map((p) => ({
      slug: p.slug,
      title: p.title,
      route: `/guides/${p.slug}/`,
      count: countArticleBodyChars(extractArticleBody(p)),
      pureZh: countArticlePureZhChars(extractArticleBody(p)),
    })),
    ...tutorialsJson.map((t) => ({
      slug: t.slug,
      title: t.title,
      route: `/guides/${t.slug}/`,
      count: countArticleBodyChars(extractWalkthroughBody(t)),
      pureZh: countArticlePureZhChars(extractWalkthroughBody(t)),
    })),
    ...issuesJson.map((i) => ({
      slug: i.slug,
      title: i.title,
      route: `/issues/${i.slug}/`,
      count: countArticleBodyChars(extractTroubleshootBody(i)),
      pureZh: countArticlePureZhChars(extractTroubleshootBody(i)),
    })),
  ];
  if (articleList.length !== 24) {
    fail('ARTICLE_COUNT', `全站纯干货文章总数必须为 24 篇，当前为 ${articleList.length} 篇`);
  }
  for (const art of articleList) {
    if (art.pureZh < 1000) {
      fail('ARTICLE_LEN', `文章 ${art.route} 纯汉字字数为 ${art.pureZh}，低于 1000 字要求`);
    }
    if (!sitemapRoutes.has(art.route)) {
      fail('ARTICLE_SITEMAP', `文章 ${art.route} 漏进 dist/sitemap.xml`);
    }
    if (!feedLinks.has(art.route)) {
      fail('ARTICLE_RSS', `文章 ${art.route} 漏进 dist/feed.xml`);
    }
  }

  // 6. Per-HTML checks: SEO tags, affiliate links, promo codes, JSON-LD, conversion & disclosure, graph
  const seenTitles = new Map();
  const seenCanonicals = new Map();
  const indexableRoutes = new Set();
  const graph = new Map();
  let totalPortalLinks = 0;

  for (const htmlFile of htmlFiles) {
    const route = htmlToRoute(htmlFile);
    const html = fs.readFileSync(htmlFile, 'utf8');

    const metaTags = [...html.matchAll(/<meta\s+[^>]*>/gi)].map((m) => parseAttrs(m[0]));
    const robotsTag = metaTags.find((a) => a.name?.toLowerCase() === 'robots');
    const isNoIndex = robotsTag?.content?.toLowerCase().includes('noindex') ?? false;

    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
    const title = titleMatch ? titleMatch[1].trim() : '';
    if (!title) fail('SEO_TAG', `${route} 缺失 <title>`);
    const h1Match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    const h1Text = h1Match ? h1Match[1].replace(/<[^>]+>/g, '').trim() : '';
    if (!h1Text) fail('SEO_TAG', `${route} 缺失 <h1>`);

    const descTag = metaTags.find((a) => a.name?.toLowerCase() === 'description');
    if (!descTag?.content?.trim()) fail('SEO_TAG', `${route} 缺失 description`);

    const linkTags = [...html.matchAll(/<link\s+[^>]*>/gi)].map((m) => parseAttrs(m[0]));
    const canonTag = linkTags.find((a) => a.rel?.toLowerCase() === 'canonical');
    const canonical = canonTag?.href?.trim() ?? '';
    const expectedCanon = `${baseUrl}${route}`;
    if (!canonical) {
      fail('SEO_TAG', `${route} 缺失 canonical`);
    } else if (canonical !== expectedCanon) {
      fail('SEO_TAG', `${route} canonical 不匹配: ${canonical} != ${expectedCanon}`);
    }

    if (!isNoIndex) {
      indexableRoutes.add(route);
      if (title) {
        if (seenTitles.has(title)) {
          fail('SEO_TAG', `重复 <title> "${title}": ${seenTitles.get(title)} & ${route}`);
        } else {
          seenTitles.set(title, route);
        }
      }
      if (canonical) {
        if (seenCanonicals.has(canonical)) {
          fail('SEO_TAG', `重复 canonical "${canonical}": ${seenCanonicals.get(canonical)} & ${route}`);
        } else {
          seenCanonicals.set(canonical, route);
        }
      }
      if (!sitemapRoutes.has(route)) {
        fail('SITEMAP_COVERAGE', `可索引页 ${route} 未收录于 dist/sitemap.xml`);
      }
      if (!feedLinks.has(route)) {
        fail('FEED_COVERAGE', `可索引页 ${route} 未收录于 dist/feed.xml`);
      }
    } else {
      if (sitemapRoutes.has(route)) {
        fail('SITEMAP_NOINDEX', `noindex 页面 ${route} 不应出现在 Sitemap`);
      }
      if (feedLinks.has(route)) {
        fail('FEED_NOINDEX', `noindex 页面 ${route} 不应出现在 feed.xml`);
      }
    }

    const pub = metaTags.find((a) => a.property === 'article:published_time')?.content;
    const mod = metaTags.find((a) => a.property === 'article:modified_time')?.content;
    if (pub && mod && Date.parse(mod) < Date.parse(pub)) {
      fail('DATE_ORDER', `${route} modified_time 早于 published_time`);
    }

    const anchors = [...html.matchAll(/<a\s+([^>]*)>/gi)];
    const targets = new Set();
    let pagePortalCount = 0;

    for (const am of anchors) {
      const attrs = parseAttrs(am[0]);
      const href = attrs.href;
      if (!href) continue;

      if (href.startsWith('http://') || href.startsWith('https://')) {
        pagePortalCount += 1;
        totalPortalLinks += 1;
        const brandKey = attrs['data-affiliate-brand'];
        if (!brandKey) {
          fail('PORTAL', `${route} 外部推广链接未通过 AffiliateLink 渲染: ${href}`);
        } else {
          const b = brandById.get(brandKey);
          if (!b) fail('PORTAL', `${route} 未知品牌标识 ${brandKey}`);
          else if (href !== b.affiliate_url) {
            fail('PORTAL', `${route} 链接与原始 affiliate_url 不一致 (${brandKey}): 实际 ${href} != 预期 ${b.affiliate_url}`);
          }
        }

        if (attrs.target !== '_blank') {
          fail('PORTAL_ATTR', `${route} 缺少 target="_blank": ${href}`);
        }
        const relSet = new Set((attrs.rel ?? '').toLowerCase().split(/\s+/).filter(Boolean));
        for (const token of ['nofollow', 'sponsored', 'noopener', 'noreferrer']) {
          if (!relSet.has(token)) {
            fail('PORTAL_ATTR', `${route} rel 缺少 ${token}: ${href}`);
          }
        }
      } else if (href.startsWith('/')) {
        const clean = href.split('#')[0].split('?')[0];
        if (!clean.startsWith('/_astro/')) {
          const targetFile = routeToFile(clean);
          if (!fs.existsSync(targetFile)) {
            fail('DEAD_LINK', `${route} 存在 404 内链: ${href}`);
          } else if (targetFile.endsWith('.html')) {
            targets.add(htmlToRoute(targetFile));
          }
        }
      }
    }
    graph.set(route, targets);

    const copyMatches = [...html.matchAll(/data-copy-code="([^"]+)"/g)];
    for (const cm of copyMatches) {
      const code = unescapeAttr(cm[1]);
      if (!validPromoCodes.has(code)) {
        fail('PROMO', `${route} 渲染了无效优惠码 ${code}`);
      }
    }

    const ldMatches = [
      ...html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi),
    ];
    if (ldMatches.length === 0) fail('JSON_LD', `${route} 缺少 JSON-LD`);
    for (const jm of ldMatches) {
      const raw = jm[1].trim();
      if (raw.includes('AggregateRating') || raw.includes('aggregateRating')) {
        fail('JSON_LD', `${route} 禁止包含 AggregateRating`);
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed.datePublished && parsed.dateModified) {
          if (Date.parse(parsed.dateModified) < Date.parse(parsed.datePublished)) {
            fail('DATE_ORDER', `${route} JSON-LD dateModified 早于 datePublished`);
          }
        }
      } catch (err) {
        fail('JSON_LD', `${route} JSON-LD 解析错误: ${err.message}`);
      }
    }

    const isArticleDetail =
      (route.startsWith('/guides/') && route !== '/guides/') ||
      (route.startsWith('/clients/') && route !== '/clients/') ||
      (route.startsWith('/issues/') && route !== '/issues/');

    if (isArticleDetail) {
      if (!html.includes(site.workbench_meta.next_step_heading)) {
        fail('CONVERSION', `${route} 缺少底部转化入口模块`);
      }
      const artMatch = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(html);
      if (artMatch) {
        const marker = `aria-label="${site.workbench_meta.next_step_heading}"`;
        const idx = artMatch[1].indexOf(marker);
        const body = idx === -1 ? artMatch[1] : artMatch[1].slice(0, idx);
        for (const b of brands) {
          if (body.includes(b.name)) {
            fail('DEBRAND', `文章页 ${route} 正文违规出现品牌名 ${b.name}`);
          }
          if (b.promo_code && body.includes(b.promo_code)) {
            fail('DEBRAND', `文章页 ${route} 正文违规出现优惠码 ${b.promo_code}`);
          }
        }
        const bodyPlain = body.replace(/<[^>]+>/g, ' ');
        if (/\d+\s*(?:元|GB|MB)/i.test(bodyPlain)) {
          fail('DEBRAND', `文章页 ${route} 正文违规出现具体价格/流量数值`);
        }
      }
    }

    if (pagePortalCount > 0) {
      const hasBanner =
        html.includes(`aria-label="${site.workbench_meta.disclosure_title}"`) &&
        html.includes(site.disclosure.affiliate_disclosure);
      if (!hasBanner) {
        fail('DISCLOSURE', `${route} 含推广外链但缺少披露声明`);
      }
    }
  }

  // 7. Click depth BFS from /
  const depths = new Map([['/', 0]]);
  const queue = ['/'];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = depths.get(cur);
    for (const nxt of graph.get(cur) ?? []) {
      if (!depths.has(nxt)) {
        depths.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }

  let maxDepth = 0;
  for (const htmlFile of htmlFiles) {
    const route = htmlToRoute(htmlFile);
    const d = depths.get(route);
    if (d === undefined) {
      fail('ORPHAN', `孤儿页面 ${route} 无法从首页 / 到达`);
    } else {
      if (d > maxDepth) maxDepth = d;
      if (d > 3) fail('DEPTH', `页面 ${route} 点击深度为 ${d} (>3)`);
    }
  }

  const indexNowKeyFile = fs
    .readdirSync(path.join(ROOT_DIR, 'public'))
    .find((n) => /^[0-9a-f]{32}\.txt$/i.test(n));
  if (!indexNowKeyFile) {
    fail('INDEXNOW', 'public/ 缺少 32 位十六进制 IndexNow Key 验证文件');
  } else if (!fs.existsSync(path.join(DIST_DIR, indexNowKeyFile))) {
    fail('INDEXNOW', `dist/${indexNowKeyFile} 未随构建输出`);
  }

  if (errors.length > 0) {
    console.error(`\n[SEO-GATE FAILED] 发现 ${errors.length} 项错误:\n`);
    errors.forEach((e) => console.error(`  ✗ ${e}`));
    process.exit(1);
  }

  console.log('\n============================================================');
  console.log('[SEO-GATE PASS] 2027机场大全（2027jichangdaquan.vip）全量质检通过');
  console.log('============================================================');
  console.log(`• 当前工作区根目录: ${ROOT_DIR}`);
  console.log(`• 统一域名配置源文件: ${path.join(ROOT_DIR, 'src', 'lib', 'site-origin.ts')} (默认源: ${path.join(ROOT_DIR, 'src', 'data', 'site.json')}, 环境变量: SITE_URL)`);
  console.log(`• 当前生效站点域名: ${baseUrl}`);
  console.log(`• HTML 页面总数: ${htmlFiles.length} 页 (可索引: ${indexableRoutes.size}, noindex: ${htmlFiles.length - indexableRoutes.size})`);
  console.log(`• 纯干货文章总数: ${articleList.length} 篇 (纯汉字均 >=1000 字，Sitemap 收录 ${articleList.length}/${articleList.length}, RSS feed.xml 收录 ${articleList.length}/${articleList.length})`);
  console.log(`• 唯一 Sitemap 文件: [EXISTS=${fs.existsSync(sitemapFile)}] ${sitemapFile} (共 ${sitemapRoutes.size} 条 URL，覆盖可索引页 ${sitemapRoutes.size}/${indexableRoutes.size}，无子地图)`);
  console.log(`• RSS 订阅文件: [EXISTS=${fs.existsSync(feedFile)}] ${feedFile} (有效 <item> 条目 ${feedLinks.size} 条)`);
  console.log(`• IndexNow 推送脚本: [EXISTS=${fs.existsSync(indexNowPath)}] ${indexNowPath}`);
  console.log(`• IndexNow 验证密钥: [EXISTS=${Boolean(indexNowKeyFile && fs.existsSync(path.join(DIST_DIR, indexNowKeyFile)))}] ${path.join(DIST_DIR, indexNowKeyFile)}`);
  console.log(`• 对比页去重校验: ${compareSlugs.size} 组 (字母序且无反向重复，环球梯置顶)`);
  console.log(`• 推广外链校验: ${totalPortalLinks} 处 100% 匹配原始 affiliate_url（含 # Hash 与大小写），rel="nofollow sponsored noopener noreferrer" 齐备`);
  console.log(`• ${LEGACY_TOKEN} 排查计数: ${legacyYearHits} 处 (扫描 src/scripts/public/dist 全部文件)`);
  console.log(`• 台账词/生硬工程词排查计数: ${ledgerWordHits} 处 (扫描 dist/ 全部 HTML 可见内容)`);
  console.log(`• 代码词与负面词清理计数: ${bannedVisibleHits} 处 (扫描 dist/ 全部构建产物)`);
  console.log(`• 跳转排查计数: ${redirectHits} 处 (0 个 /go/，0 个 _redirects，0 处 302/refresh)`);
  console.log(`• 占位符排查计数: ${placeholderHits} 处`);
  console.log(`• 死链与点击深度: 0 条 404 死链，0 个孤儿页，最大点击深度 = ${maxDepth} (<= 3)`);
  console.log(`• 第 1~3 名固定顺位: ${currentEval.slice(0, 3).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log(`• 第 4~6 名确定性随机结果 (seed=${site.shuffle_seed}): ${currentEval.slice(3, 6).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log(`• 第 7~8 名固定顺位: ${currentEval.slice(6, 8).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log(`• 光年梯所在名次: #${guangniantiEval?.display_rank} (${guangniantiEval?.brand.name})`);
  console.log(`• 第 9~20 名重排顺位 (seed=${site.shuffle_seed}): ${currentEval.slice(8).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log('• 环球梯（huanqiuti）全站排位: #1 恒定置顶');
  console.log(`  - 总表 / 首页主推 / 梯队榜 / 对比列表: #${currentEval[0].display_rank} (${currentEval[0].brand.name})`);
  for (const line of hqtReport) {
    console.log(`  - ${line}`);
  }
  console.log('============================================================\n');
}

main();
