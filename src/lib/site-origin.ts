import siteJson from '../data/site.json' with { type: 'json' };

/**
 * 变体 C 统一域名配置解析（单一真源）：
 * 1. 优先读取部署环境变量 SITE_URL 或 SITE_DOMAIN；
 * 2. 若未注入环境变量，则读取 src/data/site.json 的 base_url / domain；
 * 3. 无正式域名时安全回落到占位域名 DEFAULT_SITE_ORIGIN，不抛错。
 */
export const DEFAULT_SITE_ORIGIN = 'https://2027jichangdaquan.vip';

export function normalizeOrigin(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProto).origin;
  } catch {
    return null;
  }
}

export function resolveSiteOrigin(): string {
  const envOrigin =
    normalizeOrigin(process.env.SITE_URL) ??
    normalizeOrigin(process.env.SITE_DOMAIN);
  if (envOrigin) return envOrigin;

  const parsed = siteJson as {
    base_url?: string;
    domain?: string;
  };
  return (
    normalizeOrigin(parsed.base_url) ??
    normalizeOrigin(parsed.domain) ??
    DEFAULT_SITE_ORIGIN
  );
}

export function resolveSiteHost(): string {
  return new URL(resolveSiteOrigin()).host;
}
