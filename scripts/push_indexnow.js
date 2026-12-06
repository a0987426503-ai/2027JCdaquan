import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeOrigin, resolveSiteOrigin } from '../src/lib/site-origin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function parseCliArgs(argv) {
  const args = {};
  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const eqIdx = raw.indexOf('=');
    if (eqIdx !== -1) {
      args[raw.slice(2, eqIdx)] = raw.slice(eqIdx + 1);
    } else {
      args[raw.slice(2)] = 'true';
    }
  }
  return args;
}

function detectPublicKeyFile() {
  if (!fs.existsSync(PUBLIC_DIR)) return '';
  const hit = fs.readdirSync(PUBLIC_DIR).find((n) => /^[0-9a-f]{32}\.txt$/i.test(n));
  return hit ? fs.readFileSync(path.join(PUBLIC_DIR, hit), 'utf8').trim() : '';
}

function readXmlUrlsRecursive(xmlPath, sourceBase, normalizedTarget, seenFiles = new Set()) {
  if (!fs.existsSync(xmlPath) || seenFiles.has(xmlPath)) return [];
  seenFiles.add(xmlPath);

  const xml = fs.readFileSync(xmlPath, 'utf8');
  const collected = [];

  // 1) If this file is a <sitemapindex>, follow each child <sitemap><loc> inside dist/
  if (/<sitemapindex\b/i.test(xml)) {
    for (const smBlock of xml.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)) {
      const locMatch = /<loc>(.*?)<\/loc>/i.exec(smBlock[1]);
      if (!locMatch) continue;
      const loc = locMatch[1].trim();
      const childPathName = loc.startsWith(sourceBase)
        ? loc.slice(sourceBase.length).replace(/^\//, '')
        : path.basename(loc);
      const childFull = path.join(DIST_DIR, childPathName);
      collected.push(...readXmlUrlsRecursive(childFull, sourceBase, normalizedTarget, seenFiles));
    }
  }

  // 2) Extract <url><loc> entries if this file is a <urlset>
  if (/<urlset\b/i.test(xml)) {
    for (const urlBlock of xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
      const locMatch = /<loc>(.*?)<\/loc>/i.exec(urlBlock[1]);
      if (!locMatch) continue;
      const loc = locMatch[1].trim();
      if (!loc || loc.endsWith('.xml')) continue;
      collected.push(
        loc.startsWith(sourceBase) ? `${normalizedTarget}${loc.slice(sourceBase.length)}` : loc,
      );
    }
  }

  return collected;
}

function extractUrlsFromSitemaps(targetBaseUrl) {
  const sourceBase = resolveSiteOrigin();
  const normalizedTarget = targetBaseUrl.replace(/\/$/, '');

  const rootSitemap = path.join(DIST_DIR, 'sitemap.xml');
  if (!fs.existsSync(rootSitemap)) {
    throw new Error(`未在 ${DIST_DIR} 找到 sitemap.xml，请先执行 npm run build。`);
  }

  const urls = new Set(readXmlUrlsRecursive(rootSitemap, sourceBase, normalizedTarget));

  if (urls.size === 0) {
    throw new Error(`从 ${rootSitemap} 未解析出任何可推送页面 URL。`);
  }

  return [...urls];
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const dryRun = cli['dry-run'] === 'true';

  const key = cli.key ?? process.env.INDEXNOW_KEY ?? detectPublicKeyFile();
  const cliOrigin = normalizeOrigin(cli['base-url']) ?? normalizeOrigin(cli.host) ?? normalizeOrigin(cli.domain);
  const envHostOrigin = normalizeOrigin(process.env.INDEXNOW_HOST);
  const targetBaseUrl = cliOrigin ?? envHostOrigin ?? resolveSiteOrigin();
  const host = new URL(targetBaseUrl).host;
  const endpoint = cli.endpoint ?? process.env.INDEXNOW_ENDPOINT ?? 'https://api.indexnow.org/indexnow';

  if (!key) {
    console.error('[IndexNow] 未读取到可用密钥，请设置 INDEXNOW_KEY 或在 public/ 放置 32 位十六进制 <key>.txt。');
    process.exit(1);
  }
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    console.error('[IndexNow] 密钥格式不合法（仅允许 8~128 位字母、数字或连字符）。');
    process.exit(1);
  }

  const urlList = extractUrlsFromSitemaps(targetBaseUrl);
  const keyLocation = `${targetBaseUrl.replace(/\/$/, '')}/${key}.txt`;
  console.log(`[IndexNow] 目标主机: ${host} | 提取可索引 URL: ${urlList.length} 条`);

  if (!dryRun) {
    if (!fs.existsSync(PUBLIC_DIR)) fs.mkdirSync(PUBLIC_DIR, { recursive: true });
    const pubKeyPath = path.join(PUBLIC_DIR, `${key}.txt`);
    if (!fs.existsSync(pubKeyPath) || fs.readFileSync(pubKeyPath, 'utf8').trim() !== key) {
      fs.writeFileSync(pubKeyPath, key, 'utf8');
    }
    if (fs.existsSync(DIST_DIR)) {
      const distKeyPath = path.join(DIST_DIR, `${key}.txt`);
      if (!fs.existsSync(distKeyPath) || fs.readFileSync(distKeyPath, 'utf8').trim() !== key) {
        fs.writeFileSync(distKeyPath, key, 'utf8');
      }
    }
  }

  const BATCH_SIZE = 10_000;
  for (let i = 0; i < urlList.length; i += BATCH_SIZE) {
    const chunk = urlList.slice(i, i + BATCH_SIZE);
    const payload = { host, key, keyLocation, urlList: chunk };

    if (dryRun) {
      console.log(
        JSON.stringify(
          {
            mode: 'DRY_RUN',
            endpoint,
            host: payload.host,
            keyLocation: payload.keyLocation,
            totalUrls: chunk.length,
            sampleUrls: chunk.slice(0, 5),
          },
          null,
          2,
        ),
      );
      continue;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(`[IndexNow ERROR] HTTP ${res.status} ${res.statusText}: ${text}`);
      process.exit(1);
    }
    console.log(`[IndexNow SUCCESS] 批次 ${Math.floor(i / BATCH_SIZE) + 1} 已推送 ${chunk.length} 条 -> HTTP ${res.status}`);
  }
}

main().catch((err) => {
  console.error(`[IndexNow FATAL] ${err.message}`);
  process.exit(1);
});
