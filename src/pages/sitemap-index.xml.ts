import { createSitemapIndexResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createSitemapIndexResponse([
    '/sitemap-0.xml',
    '/sitemap-main.xml',
    '/sitemap-reviews.xml',
    '/sitemap-compare.xml',
    '/sitemap-topics.xml',
    '/sitemap-guides.xml',
  ]);
}
