import { resolveSiteUrl } from '../lib/xml-helpers.ts';

export function GET() {
  const body = [
    'User-agent: Googlebot',
    'Allow: /',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    '',
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${resolveSiteUrl('/sitemap-index.xml')}`,
    `Sitemap: ${resolveSiteUrl('/sitemap-0.xml')}`,
    `Sitemap: ${resolveSiteUrl('/sitemap-all.xml')}`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
