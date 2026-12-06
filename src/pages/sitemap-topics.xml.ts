import { scenarioTopics } from '../lib/repository.ts';
import { createUrlSetResponse } from '../lib/xml-helpers.ts';

export function GET() {
  return createUrlSetResponse(
    scenarioTopics.map((topic) => ({
      path: `/recommend/${topic.slug}/`,
      lastmod: topic.updated_at,
      changefreq: 'weekly',
      priority: '0.8',
    })),
  );
}
