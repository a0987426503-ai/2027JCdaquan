import { evaluatedCatalog } from '../lib/repository.ts';
import { createUrlSetResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createUrlSetResponse(
    evaluatedCatalog.map((m) => ({
      path: `/reviews/${m.brand.slug}/`,
      lastmod: m.brand.data_updated_at,
      changefreq: 'weekly',
      priority: m.brand.featured ? '0.9' : '0.8',
    })),
  );
}
