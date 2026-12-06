import type {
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
  faqs: ArticleFaqBlock[];
}

export function extractArticleBody(article: KnowledgeArticle): StructuredArticleBody {
  return {
    coreTakeaway: article.core_takeaway,
    sections: article.sections,
    steps: article.action_steps,
    faqs: article.faqs,
  };
}

export function extractWalkthroughBody(guide: WalkthroughGuide): StructuredArticleBody {
  return {
    coreTakeaway: guide.core_takeaway,
    sections: guide.sections,
    steps: guide.outline,
    faqs: guide.faqs,
  };
}

export function extractClientBody(client: ClientAppGuide): StructuredArticleBody {
  return {
    coreTakeaway: client.core_takeaway,
    sections: client.sections,
    steps: client.setup_steps_outline,
    faqs: client.faqs,
  };
}

export function extractTroubleshootBody(issue: TroubleshootNote): StructuredArticleBody {
  return {
    coreTakeaway: issue.core_takeaway,
    sections: issue.sections,
    steps: issue.steps,
    faqs: issue.faqs,
  };
}

export function countArticleBodyChars(body: StructuredArticleBody): number {
  const parts: string[] = [
    body.coreTakeaway,
    ...body.sections.flatMap((s) => [s.heading, ...s.paragraphs]),
    ...body.steps,
    ...body.faqs.flatMap((f) => [f.q, f.a]),
  ];
  return parts.join('').replace(/\s+/g, '').length;
}
