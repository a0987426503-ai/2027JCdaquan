import { getCompareSitemapItems } from '../lib/sitemap-items.ts';
import { createUrlSetResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createUrlSetResponse(getCompareSitemapItems());
}
