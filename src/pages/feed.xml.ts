import {
  catalogOverview,
  clientGuides,
  comparisonMatrix,
  evaluatedCatalog,
  knowledgeArticles,
  scenarioTopics,
  troubleshootNotes,
  walkthroughGuides,
  workbenchSite,
} from '../lib/repository.ts';
import { formatRfc822Utc, resolveSiteUrl, xmlEscape } from '../lib/xml-helpers.ts';

export function GET() {
  const defaultPubDate = formatRfc822Utc(workbenchSite.data_updated_at);

  const hubItems = [
    {
      path: '/',
      title: `${workbenchSite.site_name}：${catalogOverview.total_brands} 家专线参数实证与成本选型工作台`,
      description: workbenchSite.site_tagline,
    },
    {
      path: '/ranking/',
      title: `${workbenchSite.default_year} 6 维度参数矩阵榜`,
      description: `覆盖参数指数、月均折合、每 GB 成本、试错门槛、运营年限与大流量效率。`,
    },
    {
      path: '/tier-list/',
      title: `${workbenchSite.default_year} 稳健梯队墙`,
      description: `按三梯队稳健评级直观检索全部 ${catalogOverview.total_brands} 家服务商。`,
    },
    {
      path: '/providers/',
      title: `${workbenchSite.default_year} 全库服务商索引`,
      description: `完整收录 ${catalogOverview.total_brands} 家跨境传输服务商与核心资费参数。`,
    },
    {
      path: '/database/',
      title: `${workbenchSite.default_year} 套餐数据分布统计库`,
      description: `汇总全库 ${catalogOverview.total_plans} 档公开套餐的价位与流量分布统计。`,
    },
    {
      path: '/compare/',
      title: `${workbenchSite.default_year} 1v1 横向对比中心`,
      description: `提供 ${comparisonMatrix.length} 组主流服务商关键参数并排对照。`,
    },
    {
      path: '/recommend/',
      title: `${workbenchSite.default_year} 场景选型专题汇总`,
      description: `按预算、年付、按量、专线、大流量与备用等 ${scenarioTopics.length} 大采购场景推荐。`,
    },
    {
      path: '/guides/',
      title: `${workbenchSite.default_year} 技术指南与实操教程库`,
      description: `涵盖协议科普、客户端配置与计费避坑的纯干货教程索引。`,
    },
    {
      path: '/clients/',
      title: `${workbenchSite.default_year} 客户端适配库`,
      description: `主流桌面与移动端代理客户端核心能力与选型参考。`,
    },
    {
      path: '/issues/',
      title: `${workbenchSite.default_year} 常见故障排查手册`,
      description: `订阅拉取失败、协议兼容、系统校时与 DNS 泄漏排障文档。`,
    },
    {
      path: '/methodology/',
      title: `${workbenchSite.default_year} 评分与稳健度方法论`,
      description: `公开透明的 100 分权重模型与周期巡检口径说明。`,
    },
    {
      path: '/about/',
      title: `关于与收录标准：${workbenchSite.site_name}`,
      description: `${workbenchSite.site_name}工作台定位与公开数据收录口径说明。`,
    },
    {
      path: '/disclaimer/',
      title: `中立口径与免责声明：${workbenchSite.site_name}`,
      description: workbenchSite.disclosure.neutrality_statement,
    },
    {
      path: '/changelog/',
      title: `${workbenchSite.default_year} 数据巡检与更新日志`,
      description: `记录工作台版本演进与核心参数校对时间线。`,
    },
  ].map((entry) => ({
    title: entry.title,
    link: resolveSiteUrl(entry.path),
    description: entry.description,
    pubDate: defaultPubDate,
  }));

  const feedItems = [
    ...hubItems,
    ...evaluatedCatalog.map((m) => ({
      title: `${m.brand.name} 评测 ${workbenchSite.default_year}（指数 ${m.spec_score.total}/100）`,
      link: resolveSiteUrl(`/reviews/${m.brand.slug}/`),
      description: m.brand.positive_summary,
      pubDate: formatRfc822Utc(m.brand.data_updated_at),
    })),
    ...comparisonMatrix.map((pair) => ({
      title: `${pair.brand_a_name} vs ${pair.brand_b_name} 深度参数对比 ${workbenchSite.default_year}`,
      link: resolveSiteUrl(`/compare/${pair.slug}/`),
      description: `${pair.brand_a_name} 与 ${pair.brand_b_name} 在入门月付、专线架构、协议与年付效率上的 1v1 横向对比。`,
      pubDate: defaultPubDate,
    })),
    ...scenarioTopics.map((topic) => ({
      title: topic.title,
      link: resolveSiteUrl(`/recommend/${topic.slug}/`),
      description: topic.summary,
      pubDate: formatRfc822Utc(topic.updated_at),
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
    <lastBuildDate>${xmlEscape(defaultPubDate)}</lastBuildDate>
${itemsXml}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
