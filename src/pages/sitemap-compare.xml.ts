import { comparisonMatrix } from '../lib/repository.ts';
import { createUrlSetResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createUrlSetResponse(
    comparisonMatrix.map((pair) => ({
      path: `/compare/${pair.slug}/`,
      changefreq: 'weekly',
      priority: '0.7',
    })),
  );
}
