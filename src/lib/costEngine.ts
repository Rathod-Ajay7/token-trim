import { MODELS, getModelById } from "./pricing";
import type {
  CostReport,
  LeverBreakdown,
  LineCostResult,
  ModelComparisonOption,
  ModelSpec,
  ModelTier,
  QualityRequirement,
  TaskType,
  WorkloadLineInput,
} from "./types";

/** Meterline committed capacity discount: flat 20% off remaining list-price spend. */
export const METERLINE_COMMITTED_DISCOUNT = 0.2;

/** Assumed cache hit rate on repeated prefixes (95% hit, 5% cache-write warm-up). */
const CACHE_HIT_RATE = 0.95;

/**
 * Deterministic easy-request routing splits when primary traffic stays on frontier/mid.
 * Documented in MODEL_TIERS.md and surfaced in the UI.
 */
export const ROUTING_EASY_SHARE_BY_TASK: Record<TaskType, number> = {
  chat: 0.35, // Greetings, clarifications, and FAQ-backed turns
  rag_qa: 0.35, // Single-passage factual lookups
  summarisation: 0.3, // Short or low-complexity digests
  code_generation: 0.25, // Boilerplate, comments, and simple snippets
  agentic_multistep: 0.2, // Pre-checks and formatting steps
  classification_extraction: 0.5, // High-confidence routine labels when pinned to frontier/mid
};

const ROUTING_REASON_BY_TASK: Record<TaskType, string> = {
  chat: "35% of support/chat turns (greetings, FAQ lookups, clarifying questions) can route to a small model while 65% stay on the primary tier.",
  rag_qa: "35% of RAG queries are straightforward single-document lookups suitable for a small model.",
  summarisation: "30% of short-context inputs can be summarised by a small model without quality loss.",
  code_generation: "25% of requests (boilerplate, docstrings, simple transforms) can route to a small model.",
  agentic_multistep: "20% of auxiliary formatting and pre-check steps can safely route to a small model.",
  classification_extraction: "50% of unambiguous high-confidence items can route to a small classifier when primary tier is pinned high.",
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function getAllowedTiers(
  taskType: TaskType,
  qualityRequirement: QualityRequirement
): ModelTier[] {
  if (qualityRequirement === "must_stay_frontier") {
    return ["frontier"];
  }
  if (qualityRequirement === "good_enough") {
    // Classification/extraction hits >95% parity on modern small models.
    return taskType === "classification_extraction"
      ? ["frontier", "mid", "small"]
      : ["frontier", "mid"];
  }
  return ["frontier", "mid", "small"];
}

export function isModelEligible(
  model: ModelSpec,
  taskType: TaskType,
  qualityRequirement: QualityRequirement,
  batchablePct: number
): boolean {
  const tier = model.tierByTask[taskType];
  if (!tier) return false;
  if (model.id === "deepseek-flash-offpeak" && batchablePct < 50) {
    return false;
  }
  return getAllowedTiers(taskType, qualityRequirement).includes(tier);
}

/** Raw monthly token cost at list prices (no caching, no batch). */
export function calculateBaseMonthlyCost(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number
): number {
  const mReq = requestsPerMonth / 1_000_000;
  const inputCost = mReq * avgInputTokens * model.inputPer1M;
  const outputCost = mReq * avgOutputTokens * model.outputPer1M;
  return inputCost + outputCost;
}

/**
 * Effective monthly cost for a single model after applying caching and batch
 * in deterministic non-double-counting order:
 * 1) Prompt caching reduces the repeated prefix portion of input tokens.
 * 2) Batch pricing discounts the post-caching cost of the batchable traffic share.
 */
function calculateModelAfterCacheAndBatch(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
  repeatedPrefixPct: number,
  batchablePct: number
): {
  baseCost: number;
  costAfterCaching: number;
  costAfterBatch: number;
  cacheApplied: boolean;
  belowCacheMinTokens: boolean;
} {
  const mReq = requestsPerMonth / 1_000_000;
  const prefixFrac = clamp(repeatedPrefixPct, 0, 100) / 100;
  const batchFrac = clamp(batchablePct, 0, 100) / 100;

  const baseInputCost = mReq * avgInputTokens * model.inputPer1M;
  const baseOutputCost = mReq * avgOutputTokens * model.outputPer1M;
  const baseCost = baseInputCost + baseOutputCost;

  const prefixTokens = avgInputTokens * prefixFrac;
  const meetsMinTokens = prefixTokens >= model.cacheMinTokens;

  let effectiveInputCost = baseInputCost;
  let cacheApplied = false;
  let belowCacheMinTokens = false;

  if (
    prefixFrac > 0 &&
    model.cacheReadPer1M !== null &&
    model.cacheWritePer1M !== null
  ) {
    if (!meetsMinTokens) {
      belowCacheMinTokens = true;
    } else {
      const blendedCachedRate =
        CACHE_HIT_RATE * model.cacheReadPer1M +
        (1 - CACHE_HIT_RATE) * model.cacheWritePer1M;
      if (blendedCachedRate < model.inputPer1M) {
        const uncachedInputCost =
          mReq * avgInputTokens * (1 - prefixFrac) * model.inputPer1M;
        const cachedInputCost =
          mReq * avgInputTokens * prefixFrac * blendedCachedRate;
        effectiveInputCost = uncachedInputCost + cachedInputCost;
        cacheApplied = true;
      }
    }
  }

  const costAfterCaching = effectiveInputCost + baseOutputCost;
  const batchSavings =
    costAfterCaching * batchFrac * clamp(model.batchDiscount, 0, 1);
  const costAfterBatch = Math.max(0, costAfterCaching - batchSavings);

  return {
    baseCost,
    costAfterCaching,
    costAfterBatch,
    cacheApplied,
    belowCacheMinTokens,
  };
}

function buildTradeOffNote(
  candidate: ModelSpec,
  recommendedId: string,
  tier: ModelTier,
  cacheApplied: boolean
): string {
  if (candidate.id === recommendedId) {
    return cacheApplied
      ? "Recommended: lowest total monthly cost after prompt caching & batch."
      : "Recommended: lowest eligible monthly cost for your quality requirement.";
  }
  if (tier === "frontier") {
    return "Frontier-tier ceiling quality; higher per-token spend.";
  }
  if (candidate.cacheReadPer1M === null) {
    return "Ultra-low latency LPU inference; lacks prompt caching discounts.";
  }
  return `${candidate.providerName} ${tier}-tier alternative; ${candidate.benchmarkNote}`;
}

export function calculateLineCost(line: WorkloadLineInput): LineCostResult {
  const currentModel = getModelById(line.modelId) ?? MODELS[0];
  const req = Math.max(0, line.requestsPerMonth);
  const inTok = Math.max(0, line.avgInputTokens);
  const outTok = Math.max(0, line.avgOutputTokens);
  const prefixPct = clamp(line.repeatedPrefixPct, 0, 100);
  const batchPct = clamp(line.batchablePct, 0, 100);

  const currentMonthlyCost = calculateBaseMonthlyCost(
    currentModel,
    req,
    inTok,
    outTok
  );

  // Step 1: Eligible models for task + quality requirement
  const eligible = MODELS.filter((m) =>
    isModelEligible(m, line.taskType, line.qualityRequirement, batchPct)
  );

  // Rank eligible models by effective post-cache/post-batch monthly cost
  const scoredEligible = eligible
    .map((model) => ({
      model,
      tier: model.tierByTask[line.taskType] as ModelTier,
      evalCost: calculateModelAfterCacheAndBatch(
        model,
        req,
        inTok,
        outTok,
        prefixPct,
        batchPct
      ),
    }))
    .sort((a, b) => a.evalCost.costAfterBatch - b.evalCost.costAfterBatch);

  // Pick cheapest eligible model ONLY if strictly cheaper on base or effective cost than currentModel
  const bestCandidate = scoredEligible[0]?.model ?? currentModel;
  const currentEval = calculateModelAfterCacheAndBatch(
    currentModel,
    req,
    inTok,
    outTok,
    prefixPct,
    batchPct
  );
  const bestEval = scoredEligible[0]?.evalCost ?? currentEval;

  // Avoid recommending a switch if currentModel is already cheaper or equal in effective cost
  const recommendedModel =
    bestEval.costAfterBatch < currentEval.costAfterBatch - 0.005
      ? bestCandidate
      : currentModel;

  const costAfterDowngradeRaw = calculateBaseMonthlyCost(
    recommendedModel,
    req,
    inTok,
    outTok
  );
  // If switching model actually raised base cost slightly in favor of huge cache savings,
  // clamp downgrade saving at 0 and attribute net change cleanly, OR keep base comparison consistent.
  const costAfterDowngrade = Math.min(currentMonthlyCost, costAfterDowngradeRaw);
  const downgradeSavings = Math.max(0, currentMonthlyCost - costAfterDowngrade);

  // Step 2: Smart routing (only if recommendedModel is NOT already a small model for this task)
  const recTier = recommendedModel.tierByTask[line.taskType];
  const smallCandidates = MODELS.filter(
    (m) =>
      m.tierByTask[line.taskType] === "small" &&
      !(m.id === "deepseek-flash-offpeak" && batchPct < 50)
  )
    .map((m) => ({
      model: m,
      evalCost: calculateModelAfterCacheAndBatch(
        m,
        req,
        inTok,
        outTok,
        prefixPct,
        batchPct
      ),
    }))
    .sort((a, b) => a.evalCost.baseCost - b.evalCost.baseCost);

  let routedSmallModel: ModelSpec | null = null;
  let routingEasyShare = 0;

  if (
    recTier !== "small" &&
    smallCandidates.length > 0 &&
    smallCandidates[0].evalCost.baseCost < costAfterDowngradeRaw
  ) {
    routedSmallModel = smallCandidates[0].model;
    routingEasyShare = ROUTING_EASY_SHARE_BY_TASK[line.taskType];
  }

  const primaryShare = 1 - routingEasyShare;
  const costAfterRouting =
    routingEasyShare > 0 && routedSmallModel
      ? primaryShare * costAfterDowngrade +
        routingEasyShare *
          calculateBaseMonthlyCost(routedSmallModel, req, inTok, outTok)
      : costAfterDowngrade;

  const routingSavings = Math.max(0, costAfterDowngrade - costAfterRouting);

  // Step 3: Prompt caching on the active post-downgrade, post-routing model mix
  const primaryPostEval = calculateModelAfterCacheAndBatch(
    recommendedModel,
    req * primaryShare,
    inTok,
    outTok,
    prefixPct,
    batchPct
  );
  const routedPostEval =
    routingEasyShare > 0 && routedSmallModel
      ? calculateModelAfterCacheAndBatch(
          routedSmallModel,
          req * routingEasyShare,
          inTok,
          outTok,
          prefixPct,
          batchPct
        )
      : null;

  const costAfterCachingRaw =
    primaryPostEval.costAfterCaching +
    (routedPostEval ? routedPostEval.costAfterCaching : 0);

  // Ensure caching never increases cost above costAfterRouting
  const costAfterCaching = Math.min(costAfterRouting, costAfterCachingRaw);
  const cachingSavings = Math.max(0, costAfterRouting - costAfterCaching);

  // Step 4: Batch pricing on post-caching residual cost
  const costAfterBatchRaw =
    primaryPostEval.costAfterBatch +
    (routedPostEval ? routedPostEval.costAfterBatch : 0);
  const costAfterBatch = Math.min(costAfterCaching, costAfterBatchRaw);
  const batchSavings = Math.max(0, costAfterCaching - costAfterBatch);

  // Step 5: Meterline flat 20% committed capacity discount on post-batch spend
  const committedSavings = costAfterBatch * METERLINE_COMMITTED_DISCOUNT;
  const optimizedMonthlyCost = Math.max(0, costAfterBatch - committedSavings);

  const monthlySavings = Math.max(0, currentMonthlyCost - optimizedMonthlyCost);
  const annualSavings = monthlySavings * 12;
  const savingsPct =
    currentMonthlyCost > 0 ? (monthlySavings / currentMonthlyCost) * 100 : 0;

  // Warnings
  const warnings: string[] = [];
  if (primaryPostEval.belowCacheMinTokens) {
    const prefixTokens = Math.round(inTok * (prefixPct / 100));
    warnings.push(
      `Repeated prefix (~${prefixTokens.toLocaleString()} tokens) is below ${recommendedModel.displayName}'s ${recommendedModel.cacheMinTokens.toLocaleString()}-token prompt caching minimum, so caching was not credited.`
    );
  }
  if (prefixPct > 0 && recommendedModel.cacheReadPer1M === null) {
    warnings.push(
      `${recommendedModel.displayName} on ${recommendedModel.providerName} does not support prompt caching.`
    );
  }
  if (
    line.qualityRequirement === "must_stay_frontier" &&
    currentModel.tierByTask[line.taskType] !== "frontier"
  ) {
    warnings.push(
      `Current model (${currentModel.displayName}) is already below the frontier tier; we kept your current cost floor rather than inflating spend.`
    );
  }

  // One-sentence reason
  const switched = recommendedModel.id !== currentModel.id;
  const activeLevers: string[] = [];
  if (switched) {
    activeLevers.push(`moving to ${recommendedModel.displayName}`);
  }
  if (routingSavings > 0.01 && routedSmallModel) {
    activeLevers.push(
      `routing ${Math.round(routingEasyShare * 100)}% of easy traffic to ${routedSmallModel.displayName}`
    );
  }
  if (cachingSavings > 0.01) {
    activeLevers.push(`caching the ${prefixPct}% repeated prefix`);
  }
  if (batchSavings > 0.01) {
    activeLevers.push(`batching ${batchPct}% async requests`);
  }
  if (committedSavings > 0.01) {
    activeLevers.push("Meterline's 20% committed capacity discount");
  }

  const oneSentenceReason =
    activeLevers.length > 0
      ? `Saves ${round2(savingsPct)}% (${formatUsdInline(monthlySavings)}/mo) by ${activeLevers.join(", ")}.`
      : `Already running near the optimal cost floor for this quality tier.`;

  // Top 3 distinct provider/model options
  const topOptions: ModelComparisonOption[] = [];
  const seenProviders = new Set<string>();

  for (const item of scoredEligible) {
    if (topOptions.length >= 3) break;
    // Prefer diverse providers first unless fewer than 3 providers are eligible
    if (seenProviders.has(item.model.provider) && scoredEligible.length >= 3) {
      continue;
    }
    seenProviders.add(item.model.provider);
    const withCommitted =
      item.evalCost.costAfterBatch * (1 - METERLINE_COMMITTED_DISCOUNT);
    topOptions.push({
      modelId: item.model.id,
      provider: item.model.provider,
      providerName: item.model.providerName,
      displayName: item.model.displayName,
      taskTier: item.tier,
      monthlyCostBeforeCommitted: round2(item.evalCost.costAfterBatch),
      monthlyCostWithCommitted: round2(withCommitted),
      savingsVsCurrent: round2(
        Math.max(0, currentMonthlyCost - withCommitted)
      ),
      tradeOff: buildTradeOffNote(
        item.model,
        recommendedModel.id,
        item.tier,
        item.evalCost.cacheApplied
      ),
    });
  }

  // Fill up to 3 if provider diversity skipped options
  if (topOptions.length < 3) {
    for (const item of scoredEligible) {
      if (topOptions.length >= 3) break;
      if (topOptions.some((o) => o.modelId === item.model.id)) continue;
      const withCommitted =
        item.evalCost.costAfterBatch * (1 - METERLINE_COMMITTED_DISCOUNT);
      topOptions.push({
        modelId: item.model.id,
        provider: item.model.provider,
        providerName: item.model.providerName,
        displayName: item.model.displayName,
        taskTier: item.tier,
        monthlyCostBeforeCommitted: round2(item.evalCost.costAfterBatch),
        monthlyCostWithCommitted: round2(withCommitted),
        savingsVsCurrent: round2(
          Math.max(0, currentMonthlyCost - withCommitted)
        ),
        tradeOff: buildTradeOffNote(
          item.model,
          recommendedModel.id,
          item.tier,
          item.evalCost.cacheApplied
        ),
      });
    }
  }

  return {
    lineId: line.id,
    lineName: line.name || "Workload line",
    currentModel,
    recommendedModel,
    routedSmallModel,
    routingEasyShare,
    routingReason:
      routingEasyShare > 0
        ? ROUTING_REASON_BY_TASK[line.taskType]
        : "Not applied — workload is already routed to a small-tier model.",
    currentMonthlyCost: round2(currentMonthlyCost),
    costAfterDowngrade: round2(costAfterDowngrade),
    costAfterRouting: round2(costAfterRouting),
    costAfterCaching: round2(costAfterCaching),
    costAfterBatch: round2(costAfterBatch),
    optimizedMonthlyCost: round2(optimizedMonthlyCost),
    monthlySavings: round2(monthlySavings),
    annualSavings: round2(annualSavings),
    savingsPct: round2(savingsPct),
    levers: {
      downgrade: round2(downgradeSavings),
      routing: round2(routingSavings),
      caching: round2(cachingSavings),
      batch: round2(batchSavings),
      committedCapacity: round2(committedSavings),
    },
    oneSentenceReason,
    warnings,
    topOptions,
  };
}

function formatUsdInline(amount: number): string {
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateWorkloadReport(lines: WorkloadLineInput[]): CostReport {
  const lineResults = lines.map(calculateLineCost);

  const rawCurrent = lineResults.reduce(
    (sum, l) => sum + l.currentMonthlyCost,
    0
  );
  const rawOptimized = lineResults.reduce(
    (sum, l) => sum + l.optimizedMonthlyCost,
    0
  );
  const levers: LeverBreakdown = {
    downgrade: round2(
      lineResults.reduce((sum, l) => sum + l.levers.downgrade, 0)
    ),
    routing: round2(lineResults.reduce((sum, l) => sum + l.levers.routing, 0)),
    caching: round2(lineResults.reduce((sum, l) => sum + l.levers.caching, 0)),
    batch: round2(lineResults.reduce((sum, l) => sum + l.levers.batch, 0)),
    committedCapacity: round2(
      lineResults.reduce((sum, l) => sum + l.levers.committedCapacity, 0)
    ),
  };

  const currentMonthlyCost = round2(rawCurrent);
  const optimizedMonthlyCost = round2(rawOptimized);
  const monthlySavings = round2(
    Math.max(0, currentMonthlyCost - optimizedMonthlyCost)
  );
  const annualSavings = round2(monthlySavings * 12);
  const savingsPct =
    currentMonthlyCost > 0
      ? round2((monthlySavings / currentMonthlyCost) * 100)
      : 0;

  let tierClassification: CostReport["tierClassification"] = "moderate_savings";
  let efficiencyNote =
    "You have meaningful room to cut spend without sacrificing output quality.";

  if (monthlySavings >= 1000) {
    tierClassification = "high_savings";
    efficiencyNote =
      "High-leverage optimization opportunity: Meterline's routing gateway and committed-capacity blocks can lock in these savings automatically.";
  } else if (monthlySavings < 50) {
    tierClassification = "already_efficient";
    efficiencyNote =
      "Your stack is already running lean. We won't invent fake savings — sign up for price-drop alerts when newer models undercut your current setup.";
  }

  return {
    lines: lineResults,
    totals: {
      currentMonthlyCost,
      optimizedMonthlyCost,
      monthlySavings,
      annualSavings,
      savingsPct,
      levers,
    },
    tierClassification,
    efficiencyNote,
  };
}
