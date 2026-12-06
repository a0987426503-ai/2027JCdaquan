import {
  clientGuides,
  evaluatedCatalog,
  knowledgeArticles,
  troubleshootNotes,
  walkthroughGuides,
  workbenchSite,
} from '../lib/repository.ts';
import { formatRfc822Utc, resolveSiteUrl, xmlEscape } from '../lib/xml-helpers.ts';

export function GET() {
  const feedItems = [
    ...evaluatedCatalog.slice(0, 8).map((m) => ({
      title: `${m.brand.name} 评测 ${workbenchSite.default_year}（指数 ${m.spec_score.total}/100）`,
      link: resolveSiteUrl(`/reviews/${m.brand.slug}/`),
      description: m.brand.positive_summary,
      pubDate: formatRfc822Utc(m.brand.data_updated_at),
    })),
    ...clientGuides.map((c) => ({
      title: c.title,
      link: resolveSiteUrl(`/clients/${c.slug}/`),
      description: c.summary,
      pubDate: formatRfc822Utc(c.updated_at),
    })),
    ...knowledgeArticles.map((a) => ({
      title: a.title,
      link: resolveSiteUrl(`/guides/${a.slug}/`),
      description: a.summary,
      pubDate: formatRfc822Utc(a.updated_at),
    })),
    ...walkthroughGuides.map((g) => ({
      title: g.title,
      link: resolveSiteUrl(`/guides/${g.slug}/`),
      description: g.summary,
      pubDate: formatRfc822Utc(g.updated_at),
    })),
    ...troubleshootNotes.map((i) => ({
      title: i.title,
      link: resolveSiteUrl(`/issues/${i.slug}/`),
      description: i.summary,
      pubDate: formatRfc822Utc(i.updated_at),
    })),
  ];

  const itemsXml = feedItems
    .map((item) =>
      [
        '    <item>',
        `      <title>${xmlEscape(item.title)}</title>`,
        `      <link>${xmlEscape(item.link)}</link>`,
        `      <guid>${xmlEscape(item.link)}</guid>`,
        `      <pubDate>${xmlEscape(item.pubDate)}</pubDate>`,
        `      <description>${xmlEscape(item.description)}</description>`,
        '    </item>',
      ].join('\n'),
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${xmlEscape(workbenchSite.site_name)}</title>
    <link>${xmlEscape(resolveSiteUrl('/'))}</link>
    <description>${xmlEscape(workbenchSite.site_tagline)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${xmlEscape(formatRfc822Utc(workbenchSite.data_updated_at))}</lastBuildDate>
${itemsXml}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
