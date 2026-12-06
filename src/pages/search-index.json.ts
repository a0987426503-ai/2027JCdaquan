import {
  clientGuides,
  evaluatedCatalog,
  knowledgeArticles,
  scenarioTopics,
  troubleshootNotes,
  walkthroughGuides,
} from '../lib/repository.ts';

export function GET() {
  const payload = [
    ...evaluatedCatalog.map((m) => ({
      type: 'provider',
      title: m.brand.name,
      url: `/reviews/${m.brand.slug}/`,
      summary: m.brand.plans_summary,
    })),
    ...scenarioTopics.map((t) => ({
      type: 'topic',
      title: t.title,
      url: `/recommend/${t.slug}/`,
      summary: t.summary,
    })),
    ...clientGuides.map((c) => ({
      type: 'client',
      title: c.name,
      url: `/clients/${c.slug}/`,
      summary: c.summary,
    })),
    ...knowledgeArticles.map((a) => ({
      type: 'guide',
      title: a.title,
      url: `/guides/${a.slug}/`,
      summary: a.summary,
    })),
    ...walkthroughGuides.map((g) => ({
      type: 'tutorial',
      title: g.title,
      url: `/guides/${g.slug}/`,
      summary: g.summary,
    })),
    ...troubleshootNotes.map((i) => ({
      type: 'issue',
      title: i.title,
      url: `/issues/${i.slug}/`,
      summary: i.summary,
    })),
  ];

  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
