export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "groq"
  | "together";

export type ModelTier = "frontier" | "mid" | "small";

export type TaskType =
  | "chat"
  | "classification_extraction"
  | "summarisation"
  | "code_generation"
  | "rag_qa"
  | "agentic_multistep";

export type QualityRequirement =
  | "must_stay_frontier"
  | "good_enough"
  | "cheapest_that_works";

export interface ModelSpec {
  id: string;
  provider: ProviderId;
  providerName: string;
  displayName: string;
  catalogTier: ModelTier;
  /** Per 1M tokens in USD */
  inputPer1M: number;
  /** Per 1M tokens in USD */
  outputPer1M: number;
  /** Null if provider/model does not offer prompt caching */
  cacheReadPer1M: number | null;
  /** Null if provider/model does not offer prompt caching */
  cacheWritePer1M: number | null;
  /** Fractional discount on eligible batch/off-peak traffic (e.g. 0.50 = 50% off) */
  batchDiscount: number;
  /** Human-readable mechanism for async discount */
  batchMechanism: "batch_api" | "off_peak_window" | "none";
  /** Minimum prefix tokens for caching to activate (0 if automatic/no threshold) */
  cacheMinTokens: number;
  /** Context window in tokens */
  contextWindow: number;
  /** Quality tier per task type; null means below capability floor for that task */
  tierByTask: Record<TaskType, ModelTier | null>;
  /** Evidence link from PRICING_SOURCES.md / MODEL_TIERS.md */
  pricingUrl: string;
  benchmarkNote: string;
}

export interface WorkloadLineInput {
  id: string;
  name: string;
  provider: ProviderId;
  modelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  /** Percentage 0..100 of input tokens that are a repeated prefix */
  repeatedPrefixPct: number;
  /** Percentage 0..100 of requests that can wait up to 24h */
  batchablePct: number;
  /** Fields inferred by AI intake (for review UI badges) */
  inferredFields?: string[];
}

export interface LeverBreakdown {
  downgrade: number;
  routing: number;
  caching: number;
  batch: number;
  committedCapacity: number;
}

export interface ModelComparisonOption {
  modelId: string;
  provider: ProviderId;
  providerName: string;
  displayName: string;
  taskTier: ModelTier;
  monthlyCostBeforeCommitted: number;
  monthlyCostWithCommitted: number;
  savingsVsCurrent: number;
  tradeOff: string;
}

export interface LineCostResult {
  lineId: string;
  lineName: string;
  currentModel: ModelSpec;
  recommendedModel: ModelSpec;
  routedSmallModel: ModelSpec | null;
  routingEasyShare: number;
  routingReason: string;
  currentMonthlyCost: number;
  costAfterDowngrade: number;
  costAfterRouting: number;
  costAfterCaching: number;
  costAfterBatch: number;
  optimizedMonthlyCost: number;
  monthlySavings: number;
  annualSavings: number;
  savingsPct: number;
  levers: LeverBreakdown;
  oneSentenceReason: string;
  warnings: string[];
  topOptions: ModelComparisonOption[];
}

export interface CostReport {
  lines: LineCostResult[];
  totals: {
    currentMonthlyCost: number;
    optimizedMonthlyCost: number;
    monthlySavings: number;
    annualSavings: number;
    savingsPct: number;
    levers: LeverBreakdown;
  };
  tierClassification: "high_savings" | "moderate_savings" | "already_efficient";
  efficiencyNote: string;
}
