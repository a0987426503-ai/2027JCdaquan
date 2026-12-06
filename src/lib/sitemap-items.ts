import {
  clientGuides,
  comparisonMatrix,
  evaluatedCatalog,
  knowledgeArticles,
  scenarioTopics,
  troubleshootNotes,
  walkthroughGuides,
} from './repository.ts';
import type { SitemapItem } from './xml-helpers.ts';

/** Core static landing, directory, and policy routes. */
export function getMainSitemapItems(): SitemapItem[] {
  return [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/ranking/', changefreq: 'weekly', priority: '0.9' },
    { path: '/tier-list/', changefreq: 'weekly', priority: '0.8' },
    { path: '/providers/', changefreq: 'weekly', priority: '0.9' },
    { path: '/database/', changefreq: 'weekly', priority: '0.8' },
    { path: '/compare/', changefreq: 'weekly', priority: '0.8' },
    { path: '/recommend/', changefreq: 'weekly', priority: '0.8' },
    { path: '/guides/', changefreq: 'weekly', priority: '0.8' },
    { path: '/clients/', changefreq: 'weekly', priority: '0.8' },
    { path: '/issues/', changefreq: 'weekly', priority: '0.7' },
    { path: '/methodology/', changefreq: 'monthly', priority: '0.7' },
    { path: '/about/', changefreq: 'monthly', priority: '0.5' },
    { path: '/disclaimer/', changefreq: 'monthly', priority: '0.5' },
    { path: '/changelog/', changefreq: 'weekly', priority: '0.6' },
  ];
}

/** Provider review detail pages. */
export function getReviewsSitemapItems(): SitemapItem[] {
  return evaluatedCatalog.map((m) => ({
    path: `/reviews/${m.brand.slug}/`,
    lastmod: m.brand.data_updated_at,
    changefreq: 'weekly',
    priority: m.brand.featured ? '0.9' : '0.8',
  }));
}

/** Head-to-head comparison pages. */
export function getCompareSitemapItems(): SitemapItem[] {
  return comparisonMatrix.map((pair) => ({
    path: `/compare/${pair.slug}/`,
    changefreq: 'weekly',
    priority: '0.7',
  }));
}

/** Scenario recommendation topic pages. */
export function getTopicsSitemapItems(): SitemapItem[] {
  return scenarioTopics.map((topic) => ({
    path: `/recommend/${topic.slug}/`,
    lastmod: topic.updated_at,
    changefreq: 'weekly',
    priority: '0.8',
  }));
}

/** Guides, walkthroughs, client apps, and troubleshooting articles. */
export function getGuidesSitemapItems(): SitemapItem[] {
  return [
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
  ];
}

/** All indexable URLs flattened into a single list for direct urlset submission. */
export function getAllSitemapItems(): SitemapItem[] {
  return [
    ...getMainSitemapItems(),
    ...getReviewsSitemapItems(),
    ...getCompareSitemapItems(),
    ...getTopicsSitemapItems(),
    ...getGuidesSitemapItems(),
  ];
}
