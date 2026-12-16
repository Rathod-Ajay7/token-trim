import { beforeEach, describe, expect, it } from "vitest";
import { normalizeAndValidateIntake } from "../intakeSchema";
import {
  canSpendDailyLlmBudget,
  checkIpRateLimit,
  DAILY_LLM_SPEND_CAP_USD,
  recordDailyLlmSpend,
  resetAbuseGuardsForTest,
} from "../rateLimit";

describe("LLM Intake Schema & Abuse Guards", () => {
  beforeEach(() => {
    resetAbuseGuardsForTest();
  });

  it("validates well-formed LLM JSON output and keeps inferredFields", () => {
    const payload = {
      lines: [
        {
          name: "Support bot",
          provider: "openai",
          modelId: "gpt-6.3-astra",
          requestsPerMonth: 40000,
          avgInputTokens: 2000,
          avgOutputTokens: 300,
          taskType: "chat",
          qualityRequirement: "good_enough",
          repeatedPrefixPct: 60,
          batchablePct: 0,
          inferredFields: ["avgInputTokens", "avgOutputTokens"],
        },
      ],
    };

    const result = normalizeAndValidateIntake(payload);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lines).toHaveLength(1);
      expect(result.lines[0].modelId).toBe("gpt-6.3-astra");
      expect(result.lines[0].inferredFields).toEqual([
        "avgInputTokens",
        "avgOutputTokens",
      ]);
    }
  });

  it("rejects malformed or out-of-range LLM output cleanly", () => {
    const badPayload = {
      lines: [
        {
          provider: "openai",
          modelId: "gpt-6.3-astra",
          requestsPerMonth: -500,
          avgInputTokens: 1000,
          avgOutputTokens: 200,
          taskType: "chat",
        },
      ],
    };

    const result = normalizeAndValidateIntake(badPayload);
    expect(result.ok).toBe(false);
  });

  it("normalizes legacy model names and marks modelId as inferred", () => {
    const legacyPayload = {
      lines: [
        {
          name: "Ticket tagger",
          provider: "openai",
          modelId: "gpt-4-turbo",
          requestsPerMonth: 200000,
          avgInputTokens: 800,
          avgOutputTokens: 50,
          taskType: "classification_extraction",
          qualityRequirement: "good_enough",
          repeatedPrefixPct: 30,
          batchablePct: 100,
          inferredFields: ["avgOutputTokens"],
        },
      ],
    };

    const result = normalizeAndValidateIntake(legacyPayload);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lines[0].modelId).toBe("gpt-6.3-astra");
      expect(result.lines[0].inferredFields).toContain("modelId");
    }
  });

  it("enforces per-IP rate limiting", () => {
    const now = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) {
      expect(checkIpRateLimit("1.2.3.4", now + i * 1000).allowed).toBe(true);
    }
    const blocked = checkIpRateLimit("1.2.3.4", now + 11_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("enforces the $5/day hard LLM spend cap", () => {
    expect(canSpendDailyLlmBudget(0.01)).toBe(true);
    recordDailyLlmSpend(DAILY_LLM_SPEND_CAP_USD);
    expect(canSpendDailyLlmBudget(0.01)).toBe(false);
  });
});
