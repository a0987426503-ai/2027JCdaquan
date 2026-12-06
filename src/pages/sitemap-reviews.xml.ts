import { getReviewsSitemapItems } from '../lib/sitemap-items.ts';
import { createUrlSetResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createUrlSetResponse(getReviewsSitemapItems());
}
