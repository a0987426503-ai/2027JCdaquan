import type {
  ArticleComparisonTable,
  ArticleFaqBlock,
  ArticleSectionBlock,
  ClientAppGuide,
  KnowledgeArticle,
  TroubleshootNote,
  WalkthroughGuide,
} from '../types/domain.ts';

export interface StructuredArticleBody {
  coreTakeaway: string;
  sections: ArticleSectionBlock[];
  steps: string[];
  comparisonTable?: ArticleComparisonTable;
  faqs: ArticleFaqBlock[];
}

export function extractArticleBody(article: KnowledgeArticle): StructuredArticleBody {
  return {
    coreTakeaway: article.core_takeaway,
    sections: article.sections,
    steps: article.action_steps,
    comparisonTable: article.comparison_table,
    faqs: article.faqs,
  };
}

export function extractWalkthroughBody(guide: WalkthroughGuide): StructuredArticleBody {
  return {
    coreTakeaway: guide.core_takeaway,
    sections: guide.sections,
    steps: guide.outline,
    comparisonTable: guide.comparison_table,
    faqs: guide.faqs,
  };
}

export function extractClientBody(client: ClientAppGuide): StructuredArticleBody {
  return {
    coreTakeaway: client.core_takeaway,
    sections: client.sections,
    steps: client.setup_steps_outline,
    comparisonTable: client.comparison_table,
    faqs: client.faqs,
  };
}

export function extractTroubleshootBody(issue: TroubleshootNote): StructuredArticleBody {
  return {
    coreTakeaway: issue.core_takeaway,
    sections: issue.sections,
    steps: issue.steps,
    comparisonTable: issue.comparison_table,
    faqs: issue.faqs,
  };
}

function collectArticleProseParts(body: StructuredArticleBody): string[] {
  const tableParts = body.comparisonTable
    ? [
        body.comparisonTable.caption ?? '',
        ...body.comparisonTable.headers,
        ...body.comparisonTable.rows.flat(),
      ]
    : [];
  return [
    body.coreTakeaway,
    ...body.sections.flatMap((s) => [s.heading, ...s.paragraphs]),
    ...body.steps,
    ...tableParts,
    ...body.faqs.flatMap((f) => [f.q, f.a]),
  ];
}

export function countArticleBodyChars(body: StructuredArticleBody): number {
  return collectArticleProseParts(body).join('').replace(/\s+/g, '').length;
}

export function countArticlePureZhChars(body: StructuredArticleBody): number {
  const joined = collectArticleProseParts(body).join('');
  return (joined.match(/[\u4e00-\u9fff]/g) ?? []).length;
}
