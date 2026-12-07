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
      title: `机场推荐 ${workbenchSite.default_year}：稳定、高速、靠谱专线机场精选与实测选型指南`,
      description: workbenchSite.site_tagline,
    },
    {
      path: '/ranking/',
      title: `${workbenchSite.default_year} 机场推荐排行榜：稳定、低价与高速专线 6 维实测榜单`,
      description: `覆盖综合评分、月均折合、每 GB 成本、试错门槛、运营年限与大流量性价比。`,
    },
    {
      path: '/tier-list/',
      title: `稳定靠谱机场推荐梯队榜 ${workbenchSite.default_year}：老牌专线与新锐品牌三梯队分级`,
      description: `按三梯队稳健评级直观检索全部 ${catalogOverview.total_brands} 家机场品牌。`,
    },
    {
      path: '/providers/',
      title: `${workbenchSite.default_year} 好用机场推荐大全：${catalogOverview.total_brands} 家稳定专线机场汇总与直达评测`,
      description: `完整收录 ${catalogOverview.total_brands} 家稳定高速专线机场与公开资费方案。`,
    },
    {
      path: '/database/',
      title: `${workbenchSite.default_year} 机场价格与专线协议行情统计：月付门槛、单价与线路分布`,
      description: `汇总 ${catalogOverview.total_plans} 档公开套餐的价位与流量分布行情统计。`,
    },
    {
      path: '/compare/',
      title: `${workbenchSite.default_year} 热门机场 1v1 横向对比中心：专线、价格与性价比实测对照`,
      description: `提供 ${comparisonMatrix.length} 组主流机场关键资费与专线协议并排对照。`,
    },
    {
      path: '/recommend/',
      title: `${workbenchSite.default_year} 按需机场推荐专题合集：便宜月付、年付、不限时与专线 8 大场景`,
      description: `按预算、年付、按量、专线、大流量与备用等 ${scenarioTopics.length} 大采购场景推荐。`,
    },
    {
      path: '/guides/',
      title: `${workbenchSite.default_year} 机场选购指南与协议分流教程库：科学上网实操干货全集`,
      description: `涵盖协议调优、客户端分流配置、软路由、终端代理与计费避坑的纯干货指南。`,
    },
    {
      path: '/clients/',
      title: `${workbenchSite.default_year} 好用机场推荐客户端指南：Clash、小火箭与多端分流软件大全`,
      description: `主流桌面与移动端代理客户端核心能力与多端分流实操参考。`,
    },
    {
      path: '/issues/',
      title: `${workbenchSite.default_year} 机场使用故障排查手册：订阅更新、协议报错与晚高峰加速指南`,
      description: `订阅拉取失败、协议兼容、系统校时、DNS/IPv6 泄露与晚高峰排障手册。`,
    },
    {
      path: '/methodology/',
      title: `${workbenchSite.default_year} 靠谱机场推荐评测标准：100 分权重模型与三梯队稳健评估体系`,
      description: `公开透明的 100 分权重模型与周期巡检口径说明。`,
    },
    {
      path: '/about/',
      title: `关于 ${workbenchSite.default_year} 机场推荐评测站：收录标准、中立原则与实用选型说明`,
      description: `${workbenchSite.site_name}站点定位与公开数据收录口径说明。`,
    },
    {
      path: '/disclaimer/',
      title: `中立评测原则与合规免责声明 - ${workbenchSite.site_name}`,
      description: workbenchSite.disclosure.neutrality_statement,
    },
    {
      path: '/changelog/',
      title: `${workbenchSite.default_year} 机场推荐与套餐资费核对更新日志 - ${workbenchSite.site_name}`,
      description: `记录工作台版本演进与核心套餐核对时间线。`,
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
      title: `${m.brand.name}机场评测与推荐（${workbenchSite.default_year}）（评分 ${m.spec_score.total}/100）`,
      link: resolveSiteUrl(`/reviews/${m.brand.slug}/`),
      description: m.brand.positive_summary,
      pubDate: formatRfc822Utc(m.brand.data_updated_at),
    })),
    ...comparisonMatrix.map((pair) => ({
      title: `${pair.brand_a_name} vs ${pair.brand_b_name} 哪个好（${workbenchSite.default_year} 机场推荐深度对比）`,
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
