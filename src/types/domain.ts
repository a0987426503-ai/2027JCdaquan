export type VerificationFlag = 'verified' | 'portal_offer' | 'live_check';

export type TransportTier =
  | 'dedicated'
  | 'dedicated_bgp'
  | 'transit_direct'
  | 'portal_line';

export type BillingCycle = 'month' | 'year' | 'one_time';
export type QuotaCycle = 'monthly_reset' | 'annual_total' | 'lifetime_quota';
export type DeviceCapKind = 'unlimited' | 'gte_5' | 'gte_3' | 'lt_3' | 'portal_rule';
export type ClientCompatKind = 'universal' | 'official_only' | 'portal_client';
export type RefundKind = 'supported' | 'unsupported' | 'portal_policy';
export type SafetyGrade = 'low' | 'medium' | 'high';

export type JsonLdValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | JsonLdValue[]
  | { [key: string]: JsonLdValue };

export type JsonLdRecord = Record<string, JsonLdValue>;

export interface PortalDisclosure {
  neutrality_statement: string;
  affiliate_disclosure: string;
  methodology_note: string;
  no_fabrication_policy: string;
  footer_disclaimer: string;
}

export interface WorkbenchConfig {
  variant_id: string;
  persona: string;
  shuffle_seed: number;
  site_name: string;
  site_tagline: string;
  domain: string;
  base_url: string;
  language: string;
  default_year: number;
  data_updated_at: string;
  workbench_meta: {
    badge_text: string;
    nav_home_label: string;
    banner_title: string;
    banner_subtitle: string;
    next_step_heading: string;
    next_step_subheading: string;
    disclosure_title: string;
  };
  disclosure: PortalDisclosure;
}

export interface RawProviderRecord {
  id: string;
  slug: string;
  rank: number;
  name: string;
  featured: boolean;
  featured_order: number | null;
  affiliate_url: string;
  promo_code: string | null;
  launched_year: number | null;
  min_monthly_price: number | null;
  plans_summary: string;
  positive_summary: string;
  line_type_raw: string;
  line_category: TransportTier;
  protocols_raw: string;
  protocols: string[];
  node_count: number | null;
  device_limit: number | null;
  device_limit_type: DeviceCapKind;
  client_support: ClientCompatKind;
  refund_policy: RefundKind;
  free_trial_status: VerificationFlag;
  ai_unlock_status: VerificationFlag;
  streaming_unlock_status: VerificationFlag;
  speed_test_status: VerificationFlag;
  single_public_source: boolean;
  sources: Array<{ label: string; updated_at: string }>;
  data_updated_at: string;
}

export interface RawPlanRecord {
  id: string;
  brand_id: string;
  name: string;
  period: BillingCycle;
  price: number;
  currency: 'CNY';
  data_gb: number;
  data_period: QuotaCycle;
  is_primary_monthly: boolean;
  note: string | null;
}

export interface ComputedPlan extends RawPlanRecord {
  monthly_equiv: number | null;
  per_gb: number;
}

export interface ScoreComponents {
  line_spec: number;
  operating_years: number;
  trial_cost: number;
  unit_price: number;
  device_and_client: number;
  flexibility_and_guarantee: number;
}

export interface ScoreOutcome {
  total: number;
  max_total: 100;
  breakdown: ScoreComponents;
}

export interface RiskNoteItem {
  code:
    | 'new_or_launch_pending'
    | 'recent_one_year'
    | 'portal_line_info'
    | 'transit_or_direct_line'
    | 'single_public_catalog'
    | 'aged_over_180d';
  points: number;
  label: string;
}

export interface RiskSummary {
  deduction_points: number;
  tier: SafetyGrade;
  tier_label: '第一梯队（成熟稳健）' | '第二梯队（新锐成长）' | '第三梯队（官网核验）';
  reasons: RiskNoteItem[];
}

export interface ProviderEvaluation {
  display_rank: number;
  brand: RawProviderRecord;
  plans: ComputedPlan[];
  operating_years: number | null;
  primary_monthly_plan: ComputedPlan | null;
  min_payable_price: number | null;
  lowest_monthly_equiv: number | null;
  lowest_monthly_equiv_plan: ComputedPlan | null;
  lowest_per_gb: number | null;
  lowest_per_gb_plan: ComputedPlan | null;
  large_data_best_per_gb: number | null;
  large_data_best_plan: ComputedPlan | null;
  has_monthly_plan: boolean;
  has_lifetime_plan: boolean;
  spec_score: ScoreOutcome;
  risk: RiskSummary;
}

export type DimensionKey =
  | 'spec_index'
  | 'lowest_monthly_equiv'
  | 'lowest_per_gb'
  | 'trial_cost'
  | 'operating_years'
  | 'large_data_per_gb';

export interface DimensionRow {
  rank: number;
  brand_id: string;
  brand_name: string;
  featured: boolean;
  value: number;
  unit: string;
  plan_name: string | null;
  spec_score: number;
  risk_tier: SafetyGrade;
}

export interface DimensionMatrix {
  key: DimensionKey;
  title: string;
  description: string;
  sort_direction: 'asc' | 'desc';
  entries: DimensionRow[];
}

export interface MatchPair {
  slug: string;
  brand_a_id: string;
  brand_b_id: string;
  brand_a_name: string;
  brand_b_name: string;
  featured_anchor_id: string;
  similarity_score: number;
  match_reasons: string[];
}

export interface CatalogOverviewStats {
  default_year: number;
  data_updated_at: string;
  total_brands: number;
  featured_brands: number;
  non_featured_brands: number;
  disclosed_plan_brands: number;
  total_plans: number;
  tier_counts: Record<SafetyGrade, number>;
  lowest_monthly_equiv: {
    value: number;
    brand_id: string;
    brand_name: string;
    plan_id: string;
    plan_name: string;
  } | null;
  lowest_primary_monthly_price: {
    value: number;
    brand_id: string;
    brand_name: string;
    plan_id: string;
    plan_name: string;
  } | null;
  lowest_per_gb: {
    value: number;
    brand_id: string;
    brand_name: string;
    plan_id: string;
    plan_name: string;
  } | null;
  median_primary_monthly_price: number | null;
  median_monthly_equiv: number | null;
  median_primary_per_gb: number | null;
  median_spec_score: number | null;
}

export interface ScenarioTopic {
  id: string;
  slug: string;
  title: string;
  keyword_level: 1 | 2 | 3 | 4 | 5;
  target_keywords: string[];
  summary: string;
  updated_at: string;
}

export interface ArticleSectionBlock {
  heading: string;
  paragraphs: string[];
}

export interface ArticleFaqBlock {
  q: string;
  a: string;
}

export interface ArticleComparisonTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface ClientAppGuide {
  id: string;
  slug: string;
  name: string;
  title: string;
  aliases: string[];
  platforms: string[];
  supported_protocols: string[];
  target_keywords: string[];
  summary: string;
  core_takeaway: string;
  sections: ArticleSectionBlock[];
  setup_steps_outline: string[];
  comparison_table?: ArticleComparisonTable;
  faqs: ArticleFaqBlock[];
  updated_at: string;
}

export interface KnowledgeArticle {
  id: string;
  slug: string;
  title: string;
  keyword_level: 1 | 2 | 3 | 4 | 5;
  category: string;
  target_keywords: string[];
  status: 'planned' | 'published';
  summary: string;
  core_takeaway: string;
  sections: ArticleSectionBlock[];
  key_questions: string[];
  action_steps: string[];
  comparison_table?: ArticleComparisonTable;
  faqs: ArticleFaqBlock[];
  related_client_slugs: string[];
  related_brand_ids: string[];
  updated_at: string;
}

export interface WalkthroughGuide {
  id: string;
  slug: string;
  title: string;
  client_slug: string | null;
  keyword_level: 1 | 2 | 3 | 4 | 5;
  target_keywords: string[];
  difficulty: 'beginner' | 'intermediate';
  status: 'planned' | 'published';
  summary: string;
  core_takeaway: string;
  sections: ArticleSectionBlock[];
  outline: string[];
  comparison_table?: ArticleComparisonTable;
  faqs: ArticleFaqBlock[];
  updated_at: string;
}

export interface TroubleshootNote {
  id: string;
  slug: string;
  title: string;
  category: string;
  target_keywords: string[];
  summary: string;
  core_takeaway: string;
  sections: ArticleSectionBlock[];
  steps: string[];
  comparison_table?: ArticleComparisonTable;
  faqs: ArticleFaqBlock[];
  updated_at: string;
}

export interface CrumbLink {
  name: string;
  href?: string;
}

export interface AnchorItem {
  id: string;
  text: string;
  depth?: 2 | 3;
}
