import {
  clientGuides,
  knowledgeArticles,
  troubleshootNotes,
  walkthroughGuides,
} from '../lib/repository.ts';
import { createUrlSetResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createUrlSetResponse([
    ...knowledgeArticles.map((a) => ({
      path: `/guides/${a.slug}/`,
      lastmod: a.updated_at,
      changefreq: 'weekly' as const,
      priority: '0.7',
    })),
    ...walkthroughGuides.map((g) => ({
      path: `/guides/${g.slug}/`,
      lastmod: g.updated_at,
      changefreq: 'weekly' as const,
      priority: '0.7',
    })),
    ...clientGuides.map((c) => ({
      path: `/clients/${c.slug}/`,
      lastmod: c.updated_at,
      changefreq: 'weekly' as const,
      priority: '0.7',
    })),
    ...troubleshootNotes.map((i) => ({
      path: `/issues/${i.slug}/`,
      lastmod: i.updated_at,
      changefreq: 'weekly' as const,
      priority: '0.6',
    })),
  ]);
}
