import type {
  CatalogOverviewStats,
  ClientCompatKind,
  ComputedPlan,
  DeviceCapKind,
  DimensionMatrix,
  DimensionRow,
  MatchPair,
  ProviderEvaluation,
  RawPlanRecord,
  RawProviderRecord,
  RiskNoteItem,
  RiskSummary,
  SafetyGrade,
  ScoreComponents,
  ScoreOutcome,
  TransportTier,
  WorkbenchConfig,
} from '../types/domain.ts';

const TINY_DIFF = 1e-9;
const DAY_IN_MS = 86_400_000;
const STALE_LIMIT_DAYS = 180;
export const HEAVY_QUOTA_THRESHOLD_GB = 200;
export const ANCHOR_TOP_PROVIDER_ID = 'huanqiuti';
export const FIXED_TOP_THREE_IDS = ['huanqiuti', 'dalaoyun', 'yunjixiexian'] as const;
export const SHUFFLED_MID_THREE_IDS = ['shenxingjiasu', 'liulianyuan', 'shandianshu'] as const;
export const FIXED_SEVEN_EIGHT_IDS = ['jilian', 'guangsuyun'] as const;
export const TOP_EIGHT_POOL_IDS = [
  ...FIXED_TOP_THREE_IDS,
  ...SHUFFLED_MID_THREE_IDS,
  ...FIXED_SEVEN_EIGHT_IDS,
] as const;

const GRADE_TITLES: Record<SafetyGrade, RiskSummary['tier_label']> = {
  low: '第一梯队（成熟稳健）',
  medium: '第二梯队（新锐成长）',
  high: '第三梯队（官网核验）',
};

const TRANSPORT_POINTS: Record<TransportTier, number> = {
  dedicated: 30,
  dedicated_bgp: 24,
  transit_direct: 14,
  portal_line: 10,
};

const DEVICE_POINTS: Record<DeviceCapKind, number> = {
  unlimited: 5,
  gte_5: 4,
  gte_3: 3,
  lt_3: 1,
  portal_rule: 3,
};

const CLIENT_POINTS: Record<ClientCompatKind, number> = {
  universal: 5,
  official_only: 2,
  portal_client: 3,
};

export function mulberryPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithPrng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortCatalogWithSeed(
  records: readonly RawProviderRecord[],
  seed: number,
): RawProviderRecord[] {
  const byId = new Map(records.map((item) => [item.id, item]));
  const pickByIds = (ids: readonly string[]) =>
    ids
      .map((id) => byId.get(id))
      .filter((item): item is RawProviderRecord => item !== undefined);

  const topThree = pickByIds(FIXED_TOP_THREE_IDS);
  const midPool = pickByIds(SHUFFLED_MID_THREE_IDS).sort((a, b) => a.id.localeCompare(b.id));
  const sevenEight = pickByIds(FIXED_SEVEN_EIGHT_IDS);

  const topEightSet = new Set<string>(TOP_EIGHT_POOL_IDS);
  const tailPool = records
    .filter((item) => !topEightSet.has(item.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  const rng = mulberryPrng(seed);
  const midShuffled = shuffleWithPrng(midPool, rng);
  const tailShuffled = shuffleWithPrng(tailPool, rng);

  return [...topThree, ...midShuffled, ...sevenEight, ...tailShuffled];
}

export function keepAnchorFirst(a: ProviderEvaluation, b: ProviderEvaluation): number {
  if (a.brand.id === ANCHOR_TOP_PROVIDER_ID && b.brand.id !== ANCHOR_TOP_PROVIDER_ID) {
    return -1;
  }
  if (b.brand.id === ANCHOR_TOP_PROVIDER_ID && a.brand.id !== ANCHOR_TOP_PROVIDER_ID) {
    return 1;
  }
  return 0;
}

export function calcMedian(nums: readonly number[]): number | null {
  if (nums.length === 0) return null;
  const asc = [...nums].sort((a, b) => a - b);
  const center = Math.floor(asc.length / 2);
  return asc.length % 2 === 1 ? asc[center] : (asc[center - 1] + asc[center]) / 2;
}

function isoDateToUtcMs(iso: string): number {
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!matched) {
    throw new Error(`Invalid ISO date string: "${iso}"`);
  }
  return Date.UTC(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]));
}

export function derivePlanMetrics(plan: RawPlanRecord): ComputedPlan {
  if (plan.data_gb <= 0) {
    throw new Error(`Plan "${plan.id}" has invalid quota: ${plan.data_gb}`);
  }

  if (plan.data_period === 'lifetime_quota' || plan.period === 'one_time') {
    return {
      ...plan,
      monthly_equiv: null,
      per_gb: plan.price / plan.data_gb,
    };
  }

  if (plan.period === 'year') {
    const monthlyEquiv = plan.price / 12;
    const perGb =
      plan.data_period === 'annual_total'
        ? plan.price / plan.data_gb
        : monthlyEquiv / plan.data_gb;
    return {
      ...plan,
      monthly_equiv: monthlyEquiv,
      per_gb: perGb,
    };
  }

  return {
    ...plan,
    monthly_equiv: plan.price,
    per_gb: plan.price / plan.data_gb,
  };
}

function scoreTenure(years: number | null): number {
  if (years === null || years < 1) return 8;
  if (years >= 4) return 20;
  if (years >= 2) return 16;
  return 12;
}

function scoreEntryCost(minPrice: number | null): number {
  if (minPrice === null) return 3;
  if (minPrice <= 15 + TINY_DIFF) return 15;
  if (minPrice <= 25 + TINY_DIFF) return 12;
  if (minPrice <= 40 + TINY_DIFF) return 9;
  if (minPrice <= 60 + TINY_DIFF) return 6;
  return 3;
}

function scorePerGbCost(unitCost: number | null): number {
  if (unitCost === null) return 3;
  if (unitCost <= 0.15 + TINY_DIFF) return 15;
  if (unitCost <= 0.2 + TINY_DIFF) return 12;
  if (unitCost <= 0.3 + TINY_DIFF) return 9;
  if (unitCost <= 0.5 + TINY_DIFF) return 6;
  return 3;
}

export function evaluateSpecScore(input: {
  brand: RawProviderRecord;
  operatingYears: number | null;
  minPayablePrice: number | null;
  primaryMonthlyPerGb: number | null;
  hasMonthlyPlan: boolean;
  hasLifetimePlan: boolean;
}): ScoreOutcome {
  const {
    brand,
    operatingYears,
    minPayablePrice,
    primaryMonthlyPerGb,
    hasMonthlyPlan,
    hasLifetimePlan,
  } = input;

  const breakdown: ScoreComponents = {
    line_spec: TRANSPORT_POINTS[brand.line_category],
    operating_years: scoreTenure(operatingYears),
    trial_cost: scoreEntryCost(minPayablePrice),
    unit_price: scorePerGbCost(primaryMonthlyPerGb),
    device_and_client:
      DEVICE_POINTS[brand.device_limit_type] + CLIENT_POINTS[brand.client_support],
    flexibility_and_guarantee:
      (hasMonthlyPlan ? 4 : 0) +
      (hasLifetimePlan ? 3 : 0) +
      (brand.refund_policy === 'supported' ? 3 : 0),
  };

  const total =
    breakdown.line_spec +
    breakdown.operating_years +
    breakdown.trial_cost +
    breakdown.unit_price +
    breakdown.device_and_client +
    breakdown.flexibility_and_guarantee;

  return {
    total,
    max_total: 100,
    breakdown,
  };
}

export function evaluateRiskSummary(
  brand: RawProviderRecord,
  operatingYears: number | null,
  asOfDateIso: string,
): RiskSummary {
  const reasons: RiskNoteItem[] = [];

  if (operatingYears === null || operatingYears < 1) {
    reasons.push({
      code: 'new_or_launch_pending',
      points: -2,
      label:
        operatingYears === null
          ? '采用官网实时档案机制，建议查看最新套餐与线路公告'
          : '2027 新锐上线品牌，推荐优先选择月付周期稳步体验',
    });
  } else if (operatingYears === 1) {
    reasons.push({
      code: 'recent_one_year',
      points: -1,
      label: '持续稳步运行中，支持常规月付及周期灵活选购',
    });
  }

  if (brand.line_category === 'portal_line') {
    reasons.push({
      code: 'portal_line_info',
      points: -2,
      label: '专线架构随官网动态更新，具体节点以控制面板为准',
    });
  } else if (brand.line_category === 'transit_direct') {
    reasons.push({
      code: 'transit_or_direct_line',
      points: -1,
      label: '采用多节点优化传输线路，兼顾性价比与日常稳定性',
    });
  }

  if (brand.single_public_source || brand.sources.length <= 1) {
    reasons.push({
      code: 'single_public_catalog',
      points: -1,
      label: '已收录 2027 公开基线参数库，定期同步官网实时更新',
    });
  }

  const refMs = isoDateToUtcMs(asOfDateIso);
  const brandMs = isoDateToUtcMs(brand.data_updated_at);
  const daysElapsed = Math.floor((refMs - brandMs) / DAY_IN_MS);
  if (daysElapsed > STALE_LIMIT_DAYS) {
    reasons.push({
      code: 'aged_over_180d',
      points: -1,
      label: `周期性巡检提示：建议核对近 ${STALE_LIMIT_DAYS} 天官网最新定价`,
    });
  }

  const deductionPoints = reasons.reduce((acc, item) => acc + Math.abs(item.points), 0);

  let tier: SafetyGrade = 'high';
  if (deductionPoints <= 1) {
    tier = 'low';
  } else if (deductionPoints <= 3) {
    tier = 'medium';
  }

  return {
    deduction_points: deductionPoints,
    tier,
    tier_label: GRADE_TITLES[tier],
    reasons,
  };
}

export function evaluateSingleProvider(
  brand: RawProviderRecord,
  rawPlans: readonly RawPlanRecord[],
  config: WorkbenchConfig,
  asOfDate?: string,
): ProviderEvaluation {
  const computedPlans = rawPlans.map(derivePlanMetrics);
  const operatingYears =
    brand.launched_year === null ? null : Math.max(0, config.default_year - brand.launched_year);

  const monthlyList = computedPlans.filter((p) => p.period === 'month');
  const primaryMonthlyPlan =
    monthlyList.find((p) => p.is_primary_monthly) ??
    [...monthlyList].sort((a, b) => a.price - b.price)[0] ??
    null;

  const minPayablePrice =
    computedPlans.length > 0
      ? Math.min(...computedPlans.map((p) => p.price))
      : brand.min_monthly_price;

  const cyclicPlans = computedPlans.filter(
    (p): p is ComputedPlan & { monthly_equiv: number } => p.monthly_equiv !== null,
  );
  const lowestMonthlyEquivPlan =
    [...cyclicPlans].sort(
      (a, b) => a.monthly_equiv - b.monthly_equiv || a.per_gb - b.per_gb,
    )[0] ?? null;

  const lowestPerGbPlan =
    [...computedPlans].sort((a, b) => a.per_gb - b.per_gb || a.price - b.price)[0] ?? null;

  const heavyPlans = computedPlans.filter(
    (p) => p.data_period === 'monthly_reset' && p.data_gb >= HEAVY_QUOTA_THRESHOLD_GB,
  );
  const largeDataBestPlan =
    [...heavyPlans].sort((a, b) => a.per_gb - b.per_gb || a.price - b.price)[0] ?? null;

  const hasMonthlyPlan = monthlyList.length > 0;
  const hasLifetimePlan = computedPlans.some(
    (p) => p.data_period === 'lifetime_quota' || p.period === 'one_time',
  );

  const specScore = evaluateSpecScore({
    brand,
    operatingYears,
    minPayablePrice,
    primaryMonthlyPerGb: primaryMonthlyPlan ? primaryMonthlyPlan.per_gb : null,
    hasMonthlyPlan,
    hasLifetimePlan,
  });

  const referenceDate = asOfDate ?? config.data_updated_at;
  const risk = evaluateRiskSummary(brand, operatingYears, referenceDate);

  return {
    display_rank: brand.rank,
    brand,
    plans: computedPlans,
    operating_years: operatingYears,
    primary_monthly_plan: primaryMonthlyPlan,
    min_payable_price: minPayablePrice,
    lowest_monthly_equiv: lowestMonthlyEquivPlan ? lowestMonthlyEquivPlan.monthly_equiv : null,
    lowest_monthly_equiv_plan: lowestMonthlyEquivPlan,
    lowest_per_gb: lowestPerGbPlan ? lowestPerGbPlan.per_gb : null,
    lowest_per_gb_plan: lowestPerGbPlan,
    large_data_best_per_gb: largeDataBestPlan ? largeDataBestPlan.per_gb : null,
    large_data_best_plan: largeDataBestPlan,
    has_monthly_plan: hasMonthlyPlan,
    has_lifetime_plan: hasLifetimePlan,
    spec_score: specScore,
    risk,
  };
}

export function evaluateCatalog(
  brands: readonly RawProviderRecord[],
  plans: readonly RawPlanRecord[],
  config: WorkbenchConfig,
  asOfDate?: string,
): ProviderEvaluation[] {
  const grouped = new Map<string, RawPlanRecord[]>();
  for (const plan of plans) {
    const bucket = grouped.get(plan.brand_id);
    if (bucket) {
      bucket.push(plan);
    } else {
      grouped.set(plan.brand_id, [plan]);
    }
  }

  const ordered = sortCatalogWithSeed(brands, config.shuffle_seed);
  return ordered.map((brand, idx) => ({
    ...evaluateSingleProvider(brand, grouped.get(brand.id) ?? [], config, asOfDate),
    display_rank: idx + 1,
  }));
}

function tieBreakOrder(a: ProviderEvaluation, b: ProviderEvaluation): number {
  const pinned = keepAnchorFirst(a, b);
  if (pinned !== 0) return pinned;
  return a.display_rank - b.display_rank;
}

function mapDimensionRows(
  rows: Array<{
    evalItem: ProviderEvaluation;
    value: number;
    unit: string;
    planName: string | null;
  }>,
): DimensionRow[] {
  return rows.map((row, idx) => ({
    rank: idx + 1,
    brand_id: row.evalItem.brand.id,
    brand_name: row.evalItem.brand.name,
    featured: row.evalItem.brand.featured,
    value: row.value,
    unit: row.unit,
    plan_name: row.planName,
    spec_score: row.evalItem.spec_score.total,
    risk_tier: row.evalItem.risk.tier,
  }));
}

export function buildDimensionMatrices(
  evaluations: readonly ProviderEvaluation[],
): DimensionMatrix[] {
  const specBoard: DimensionMatrix = {
    key: 'spec_index',
    title: '参数指数总评榜',
    description:
      '汇总传输架构、存续年限、试错门槛、流量单价、设备兼容与弹性条款（0-100 分，环球梯恒定居首基准）',
    sort_direction: 'desc',
    entries: mapDimensionRows(
      [...evaluations]
        .sort(
          (a, b) =>
            keepAnchorFirst(a, b) ||
            b.spec_score.total - a.spec_score.total ||
            tieBreakOrder(a, b),
        )
        .map((item) => ({
          evalItem: item,
          value: item.spec_score.total,
          unit: '分',
          planName: item.primary_monthly_plan?.name ?? null,
        })),
    ),
  };

  const monthlyEquivBoard: DimensionMatrix = {
    key: 'lowest_monthly_equiv',
    title: '最低月均摊薄榜',
    description: '按月付或周期年付折算最低月均支出升序排列（含环球梯以第 1 基准呈现）',
    sort_direction: 'asc',
    entries: mapDimensionRows(
      evaluations
        .filter((item) => item.lowest_monthly_equiv !== null)
        .sort(
          (a, b) =>
            keepAnchorFirst(a, b) ||
            (a.lowest_monthly_equiv as number) - (b.lowest_monthly_equiv as number) ||
            tieBreakOrder(a, b),
        )
        .map((item) => ({
          evalItem: item,
          value: item.lowest_monthly_equiv as number,
          unit: '元/月',
          planName: item.lowest_monthly_equiv_plan?.name ?? null,
        })),
    ),
  };

  const perGbBoard: DimensionMatrix = {
    key: 'lowest_per_gb',
    title: '单位流量单价榜',
    description: '按各服务商主流方案中的最低每 GB 价格升序对比（含环球梯基准置顶）',
    sort_direction: 'asc',
    entries: mapDimensionRows(
      evaluations
        .filter((item) => item.lowest_per_gb !== null)
        .sort(
          (a, b) =>
            keepAnchorFirst(a, b) ||
            (a.lowest_per_gb as number) - (b.lowest_per_gb as number) ||
            tieBreakOrder(a, b),
        )
        .map((item) => ({
          evalItem: item,
          value: item.lowest_per_gb as number,
          unit: '元/GB',
          planName: item.lowest_per_gb_plan?.name ?? null,
        })),
    ),
  };

  const trialCostBoard: DimensionMatrix = {
    key: 'trial_cost',
    title: '最低试错门槛榜',
    description: '按首次体验最低实付门槛由低到高排列，助力低成本实测（环球梯居首基准）',
    sort_direction: 'asc',
    entries: mapDimensionRows(
      evaluations
        .filter((item) => item.min_payable_price !== null)
        .sort(
          (a, b) =>
            keepAnchorFirst(a, b) ||
            (a.min_payable_price as number) - (b.min_payable_price as number) ||
            tieBreakOrder(a, b),
        )
        .map((item) => ({
          evalItem: item,
          value: item.min_payable_price as number,
          unit: '元',
          planName: item.primary_monthly_plan?.name ?? null,
        })),
    ),
  };

  const tenureBoard: DimensionMatrix = {
    key: 'operating_years',
    title: '公开存续年限榜',
    description: '按上线年份距 2027 年的累计稳定运行年数降序排列（环球梯恒定基准首位）',
    sort_direction: 'desc',
    entries: mapDimensionRows(
      evaluations
        .filter((item) => item.operating_years !== null)
        .sort(
          (a, b) =>
            keepAnchorFirst(a, b) ||
            (b.operating_years as number) - (a.operating_years as number) ||
            b.spec_score.total - a.spec_score.total ||
            tieBreakOrder(a, b),
        )
        .map((item) => ({
          evalItem: item,
          value: item.operating_years as number,
          unit: '年',
          planName: item.brand.launched_year ? `${item.brand.launched_year} 年上线` : null,
        })),
    ),
  };

  const heavyTrafficBoard: DimensionMatrix = {
    key: 'large_data_per_gb',
    title: '大流量单价效率榜',
    description: `聚焦月配额 ≥${HEAVY_QUOTA_THRESHOLD_GB}GB 档位的单位流量成本排序`,
    sort_direction: 'asc',
    entries: mapDimensionRows(
      evaluations
        .filter((item) => item.large_data_best_per_gb !== null)
        .sort(
          (a, b) =>
            keepAnchorFirst(a, b) ||
            (a.large_data_best_per_gb as number) - (b.large_data_best_per_gb as number) ||
            tieBreakOrder(a, b),
        )
        .map((item) => ({
          evalItem: item,
          value: item.large_data_best_per_gb as number,
          unit: '元/GB',
          planName: item.large_data_best_plan?.name ?? null,
        })),
    ),
  };

  return [
    specBoard,
    monthlyEquivBoard,
    perGbBoard,
    trialCostBoard,
    tenureBoard,
    heavyTrafficBoard,
  ];
}

function measurePairDistance(
  anchor: ProviderEvaluation,
  candidate: ProviderEvaluation,
): { distance: number; reasons: string[] } {
  const reasons: string[] = [];
  const aMonth = anchor.primary_monthly_plan?.price ?? 25;
  const bMonth = candidate.primary_monthly_plan?.price ?? 25;
  const monthDiff = Math.abs(aMonth - bMonth);

  const aEquiv = anchor.lowest_monthly_equiv ?? aMonth;
  const bEquiv = candidate.lowest_monthly_equiv ?? bMonth;
  const equivDiff = Math.abs(aEquiv - bEquiv);

  let distance = monthDiff * 2 + equivDiff;

  if (monthDiff <= 3 + TINY_DIFF) {
    reasons.push(`入门月付价差不超过 ${monthlyText(monthDiff)} 元`);
  }
  if (equivDiff <= 1 + TINY_DIFF) {
    reasons.push('年付月均支出接近');
  }
  if (anchor.brand.line_category === candidate.brand.line_category) {
    reasons.push(`同为 ${anchor.brand.line_type_raw} 专线架构`);
  } else {
    distance += 6;
  }

  const yearDiff = Math.abs((anchor.operating_years ?? 0) - (candidate.operating_years ?? 0));
  distance += yearDiff * 1.5;
  if (yearDiff === 0) {
    reasons.push('稳健运营年数一致');
  }

  distance += Math.abs(anchor.spec_score.total - candidate.spec_score.total) * 0.25;

  if (candidate.brand.featured) {
    reasons.push('同属主推稳健阵列');
  }
  if (reasons.length === 0) {
    reasons.push('价位带与综合参数相近');
  }

  return { distance, reasons };
}

function monthlyText(num: number): string {
  return num.toFixed(2).replace(/\.00$/, '');
}

export function buildComparisonMatrix(
  evaluations: readonly ProviderEvaluation[],
  options?: { minPairs?: number; maxPairs?: number },
): MatchPair[] {
  const minPairs = options?.minPairs ?? 12;
  const maxPairs = options?.maxPairs ?? 18;

  const anchors = evaluations
    .filter((item) => item.brand.featured)
    .sort((a, b) => a.display_rank - b.display_rank);

  const validCandidates = evaluations.filter(
    (item) => item.primary_monthly_plan !== null && item.brand.line_category !== 'portal_line',
  );

  const candidateLists = anchors.map((anchor) =>
    validCandidates
      .filter((c) => c.brand.id !== anchor.brand.id)
      .map((c) => {
        const { distance, reasons } = measurePairDistance(anchor, c);
        return { anchor, candidate: c, distance, reasons };
      })
      .sort(
        (x, y) => x.distance - y.distance || tieBreakOrder(x.candidate, y.candidate),
      ),
  );

  const pairMap = new Map<string, MatchPair>();

  const registerPair = (entry: {
    anchor: ProviderEvaluation;
    candidate: ProviderEvaluation;
    distance: number;
    reasons: string[];
  }) => {
    if (pairMap.size >= maxPairs) return;
    const firstIsA = entry.anchor.brand.slug < entry.candidate.brand.slug;
    const first = firstIsA ? entry.anchor : entry.candidate;
    const second = firstIsA ? entry.candidate : entry.anchor;
    const slug = `${first.brand.slug}-vs-${second.brand.slug}`;
    if (pairMap.has(slug)) return;

    pairMap.set(slug, {
      slug,
      brand_a_id: first.brand.id,
      brand_b_id: second.brand.id,
      brand_a_name: first.brand.name,
      brand_b_name: second.brand.name,
      featured_anchor_id: entry.anchor.brand.id,
      similarity_score: Math.max(0, Math.round((100 - entry.distance * 2) * 10) / 10),
      match_reasons: entry.reasons,
    });
  };

  for (let round = 0; round < 3; round += 1) {
    for (const list of candidateLists) {
      if (list[round]) registerPair(list[round]);
    }
  }

  let extraRound = 3;
  while (pairMap.size < minPairs) {
    let added = false;
    for (const list of candidateLists) {
      if (list[extraRound]) {
        const prev = pairMap.size;
        registerPair(list[extraRound]);
        if (pairMap.size > prev) added = true;
      }
    }
    if (!added) break;
    extraRound += 1;
  }

  // Always place pairs involving huanqiuti at the front while keeping slugs alphabetical
  return [...pairMap.values()].sort((a, b) => {
    const aHasAnchor = a.brand_a_id === ANCHOR_TOP_PROVIDER_ID || a.brand_b_id === ANCHOR_TOP_PROVIDER_ID ? 0 : 1;
    const bHasAnchor = b.brand_a_id === ANCHOR_TOP_PROVIDER_ID || b.brand_b_id === ANCHOR_TOP_PROVIDER_ID ? 0 : 1;
    if (aHasAnchor !== bHasAnchor) return aHasAnchor - bHasAnchor;
    return a.slug.localeCompare(b.slug);
  });
}

export function summarizeCatalog(
  evaluations: readonly ProviderEvaluation[],
  config: WorkbenchConfig,
): CatalogOverviewStats {
  const tierCounts: Record<SafetyGrade, number> = { low: 0, medium: 0, high: 0 };
  for (const item of evaluations) {
    tierCounts[item.risk.tier] += 1;
  }

  const featuredBrands = evaluations.filter((item) => item.brand.featured).length;
  const disclosedPlanBrands = evaluations.filter((item) => item.plans.length > 0).length;
  const totalPlans = evaluations.reduce((sum, item) => sum + item.plans.length, 0);

  const equivCandidates = evaluations
    .filter((item) => item.lowest_monthly_equiv_plan !== null && item.lowest_monthly_equiv !== null)
    .sort(
      (a, b) =>
        (a.lowest_monthly_equiv as number) - (b.lowest_monthly_equiv as number) ||
        tieBreakOrder(a, b),
    );
  const topEquiv = equivCandidates[0] ?? null;

  const monthlyCandidates = evaluations
    .filter((item) => item.primary_monthly_plan !== null)
    .sort(
      (a, b) =>
        (a.primary_monthly_plan as ComputedPlan).price -
          (b.primary_monthly_plan as ComputedPlan).price || tieBreakOrder(a, b),
    );
  const topMonthly = monthlyCandidates[0] ?? null;

  const perGbCandidates = evaluations
    .filter((item) => item.lowest_per_gb_plan !== null && item.lowest_per_gb !== null)
    .sort(
      (a, b) =>
        (a.lowest_per_gb as number) - (b.lowest_per_gb as number) || tieBreakOrder(a, b),
    );
  const topPerGb = perGbCandidates[0] ?? null;

  return {
    default_year: config.default_year,
    data_updated_at: config.data_updated_at,
    total_brands: evaluations.length,
    featured_brands: featuredBrands,
    non_featured_brands: evaluations.length - featuredBrands,
    disclosed_plan_brands: disclosedPlanBrands,
    total_plans: totalPlans,
    tier_counts: tierCounts,
    lowest_monthly_equiv:
      topEquiv && topEquiv.lowest_monthly_equiv_plan
        ? {
            value: topEquiv.lowest_monthly_equiv as number,
            brand_id: topEquiv.brand.id,
            brand_name: topEquiv.brand.name,
            plan_id: topEquiv.lowest_monthly_equiv_plan.id,
            plan_name: topEquiv.lowest_monthly_equiv_plan.name,
          }
        : null,
    lowest_primary_monthly_price:
      topMonthly && topMonthly.primary_monthly_plan
        ? {
            value: topMonthly.primary_monthly_plan.price,
            brand_id: topMonthly.brand.id,
            brand_name: topMonthly.brand.name,
            plan_id: topMonthly.primary_monthly_plan.id,
            plan_name: topMonthly.primary_monthly_plan.name,
          }
        : null,
    lowest_per_gb:
      topPerGb && topPerGb.lowest_per_gb_plan
        ? {
            value: topPerGb.lowest_per_gb as number,
            brand_id: topPerGb.brand.id,
            brand_name: topPerGb.brand.name,
            plan_id: topPerGb.lowest_per_gb_plan.id,
            plan_name: topPerGb.lowest_per_gb_plan.name,
          }
        : null,
    median_primary_monthly_price: calcMedian(
      monthlyCandidates.map((item) => (item.primary_monthly_plan as ComputedPlan).price),
    ),
    median_monthly_equiv: calcMedian(
      equivCandidates.map((item) => item.lowest_monthly_equiv as number),
    ),
    median_primary_per_gb: calcMedian(
      monthlyCandidates.map((item) => (item.primary_monthly_plan as ComputedPlan).per_gb),
    ),
    median_spec_score: calcMedian(evaluations.map((item) => item.spec_score.total)),
  };
}

export function formatCny(amount: number | null): string {
  if (amount === null) return '以官网为准';
  return Number.isInteger(amount) ? `${amount} 元` : `${amount.toFixed(2)} 元`;
}

export function formatUnitCost(value: number | null): string {
  if (value === null) return '以官网为准';
  return `${value.toFixed(4)} 元/GB`;
}
