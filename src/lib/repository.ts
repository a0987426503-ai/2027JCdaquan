import siteJson from '../data/site.json' with { type: 'json' };
import brandsJson from '../data/brands.json' with { type: 'json' };
import plansJson from '../data/plans.json' with { type: 'json' };
import clientsJson from '../data/clients.json' with { type: 'json' };
import postsJson from '../data/posts.json' with { type: 'json' };
import tutorialsJson from '../data/tutorials.json' with { type: 'json' };
import topicsJson from '../data/topics.json' with { type: 'json' };
import issuesJson from '../data/issues.json' with { type: 'json' };
import {
  buildComparisonMatrix,
  buildDimensionMatrices,
  evaluateCatalog,
  summarizeCatalog,
} from './evaluator.ts';
import { resolveSiteHost, resolveSiteOrigin } from './site-origin.ts';
import type {
  CatalogOverviewStats,
  ClientAppGuide,
  DimensionMatrix,
  KnowledgeArticle,
  MatchPair,
  ProviderEvaluation,
  RawPlanRecord,
  RawProviderRecord,
  ScenarioTopic,
  TroubleshootNote,
  WalkthroughGuide,
  WorkbenchConfig,
} from '../types/domain.ts';

export const workbenchSite: WorkbenchConfig = {
  ...(siteJson as WorkbenchConfig),
  base_url: resolveSiteOrigin(),
  domain: resolveSiteHost(),
};
export const rawProviders = brandsJson as RawProviderRecord[];
export const rawPlans = plansJson as RawPlanRecord[];
export const clientGuides = clientsJson as ClientAppGuide[];
export const knowledgeArticles = postsJson as KnowledgeArticle[];
export const walkthroughGuides = tutorialsJson as WalkthroughGuide[];
export const scenarioTopics = topicsJson as ScenarioTopic[];
export const troubleshootNotes = issuesJson as TroubleshootNote[];

export const evaluatedCatalog: ProviderEvaluation[] = evaluateCatalog(
  rawProviders,
  rawPlans,
  workbenchSite,
);

export const evalByProviderId = new Map<string, ProviderEvaluation>(
  evaluatedCatalog.map((item) => [item.brand.id, item]),
);

export const providerBySlug = new Map<string, RawProviderRecord>(
  rawProviders.map((item) => [item.slug, item]),
);

export const featuredProviders: RawProviderRecord[] = rawProviders
  .filter((item) => item.featured)
  .sort(
    (a, b) =>
      (a.featured_order ?? Number.MAX_SAFE_INTEGER) -
      (b.featured_order ?? Number.MAX_SAFE_INTEGER),
  );

export const featuredEvaluations: ProviderEvaluation[] = featuredProviders
  .map((item) => evalByProviderId.get(item.id))
  .filter((item): item is ProviderEvaluation => item !== undefined);

export const dimensionMatrices: DimensionMatrix[] = buildDimensionMatrices(evaluatedCatalog);
export const comparisonMatrix: MatchPair[] = buildComparisonMatrix(evaluatedCatalog);
export const catalogOverview: CatalogOverviewStats = summarizeCatalog(
  evaluatedCatalog,
  workbenchSite,
);
