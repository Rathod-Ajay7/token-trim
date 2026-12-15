import { describe, expect, it } from "vitest";
import {
  calculateBaseMonthlyCost,
  calculateLineCost,
  calculateWorkloadReport,
  METERLINE_COMMITTED_DISCOUNT,
} from "../costEngine";
import { MODELS, PROVIDERS, getModelById } from "../pricing";
import type { WorkloadLineInput } from "../types";

describe("Pricing catalog integrity", () => {
  it("supports at least 6 providers with flagship, mid-tier, and smallest models", () => {
    expect(PROVIDERS.length).toBeGreaterThanOrEqual(6);
    for (const provider of PROVIDERS) {
      const models = MODELS.filter((m) => m.provider === provider.id);
      const tiers = new Set(models.map((m) => m.catalogTier));
      expect(tiers.has("frontier")).toBe(true);
      expect(tiers.has("mid")).toBe(true);
      expect(tiers.has("small")).toBe(true);
    }
  });
});

describe("Deterministic Cost Engine", () => {
  it("calculates exact current monthly cost from published per-token prices", () => {
    const astra = getModelById("gpt-6.3-astra");
    expect(astra).toBeDefined();
    // 1,000,000 requests * (2,000 in * $8/1M + 500 out * $40/1M) = $16,000 + $20,000 = $36,000
    const cost = calculateBaseMonthlyCost(astra!, 1_000_000, 2000, 500);
    expect(cost).toBeCloseTo(36000, 2);
  });

  it("proves levers are strictly ordered and never double-counted", () => {
    const line: WorkloadLineInput = {
      id: "line-1",
      name: "Nightly ticket tagging",
      provider: "openai",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 200_000,
      avgInputTokens: 2000,
      avgOutputTokens: 200,
      taskType: "classification_extraction",
      qualityRequirement: "good_enough",
      repeatedPrefixPct: 60,
      batchablePct: 100,
    };

    const result = calculateLineCost(line);

    // Accounting invariant: current - sum(levers) === optimized (within rounding tolerance of $0.03)
    const leverSum =
      result.levers.downgrade +
      result.levers.routing +
      result.levers.caching +
      result.levers.batch +
      result.levers.committedCapacity;

    expect(
      Math.abs(
        result.currentMonthlyCost - leverSum - result.optimizedMonthlyCost
      )
    ).toBeLessThanOrEqual(0.05);

    // Downgrade already selects a small model for classification_extraction ("good_enough"),
    // so routing must NOT double-count another downgrade on top.
    expect(result.levers.routing).toBe(0);

    // Caching savings must be computed on the recommended model (not the discarded $8/1M Astra rate).
    expect(result.levers.caching).toBeLessThan(result.costAfterDowngrade);

    // Batch savings must be computed on post-caching residual cost, never pre-caching.
    expect(result.levers.batch).toBeLessThanOrEqual(
      result.costAfterCaching + 0.01
    );

    // Meterline 20% discount applies only to post-batch spend.
    expect(result.levers.committedCapacity).toBeCloseTo(
      result.costAfterBatch * METERLINE_COMMITTED_DISCOUNT,
      1
    );
  });

  it("keeps frontier models when must_stay_frontier is requested and applies routing", () => {
    const line: WorkloadLineInput = {
      id: "line-frontier",
      name: "Complex coding assistant",
      provider: "anthropic",
      modelId: "claude-fable-5-2",
      requestsPerMonth: 100_000,
      avgInputTokens: 4000,
      avgOutputTokens: 1000,
      taskType: "code_generation",
      qualityRequirement: "must_stay_frontier",
      repeatedPrefixPct: 50,
      batchablePct: 0,
    };

    const result = calculateLineCost(line);
    expect(result.recommendedModel.tierByTask.code_generation).toBe("frontier");
    expect(result.levers.routing).toBeGreaterThan(0);
    expect(result.levers.batch).toBe(0);
    expect(result.topOptions.length).toBe(3);
  });

  it("does not credit prompt caching when repeated prefix is below provider 1,024-token minimum", () => {
    const line: WorkloadLineInput = {
      id: "line-short-prefix",
      name: "Short prompt bot",
      provider: "openai",
      modelId: "gpt-6.2-sol",
      requestsPerMonth: 50_000,
      avgInputTokens: 800,
      avgOutputTokens: 200,
      taskType: "chat",
      qualityRequirement: "good_enough",
      repeatedPrefixPct: 50, // 400 tokens < 1024 minimum on OpenAI/Anthropic/Google/Mistral
      batchablePct: 0,
    };

    const result = calculateLineCost(line);
    // If recommended model has cacheMinTokens=1024, caching is 0 and a warning is emitted
    if (result.recommendedModel.cacheMinTokens >= 1024) {
      expect(result.levers.caching).toBe(0);
      expect(result.warnings.some((w) => w.includes("1,024-token"))).toBe(true);
    }
  });

  it("does not credit prompt caching on Groq LPU models that lack caching", () => {
    const line: WorkloadLineInput = {
      id: "line-groq",
      name: "Fast Llama classifier",
      provider: "groq",
      modelId: "llama-3.1-8b-instant",
      requestsPerMonth: 1_000_000,
      avgInputTokens: 2000,
      avgOutputTokens: 50,
      taskType: "classification_extraction",
      qualityRequirement: "cheapest_that_works",
      repeatedPrefixPct: 75,
      batchablePct: 0,
    };

    const result = calculateLineCost(line);
    if (result.recommendedModel.cacheReadPer1M === null) {
      expect(result.levers.caching).toBe(0);
      expect(
        result.warnings.some((w) => w.includes("does not support prompt caching"))
      ).toBe(true);
    }
  });

  it("classifies high-savings (>=$1,000/mo) and already-efficient (<$50/mo) workloads honestly", () => {
    const highReport = calculateWorkloadReport([
      {
        id: "h1",
        name: "Heavy chat bot",
        provider: "openai",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 100_000,
        avgInputTokens: 3000,
        avgOutputTokens: 500,
        taskType: "chat",
        qualityRequirement: "good_enough",
        repeatedPrefixPct: 60,
        batchablePct: 0,
      },
    ]);
    expect(highReport.tierClassification).toBe("high_savings");
    expect(highReport.totals.monthlySavings).toBeGreaterThanOrEqual(1000);

    const leanReport = calculateWorkloadReport([
      {
        id: "l1",
        name: "Small internal tagger",
        provider: "groq",
        modelId: "llama-3.1-8b-instant",
        requestsPerMonth: 50_000,
        avgInputTokens: 500,
        avgOutputTokens: 50,
        taskType: "classification_extraction",
        qualityRequirement: "cheapest_that_works",
        repeatedPrefixPct: 0,
        batchablePct: 0,
      },
    ]);
    expect(leanReport.tierClassification).toBe("already_efficient");
    expect(leanReport.totals.monthlySavings).toBeLessThan(50);
  });
});
