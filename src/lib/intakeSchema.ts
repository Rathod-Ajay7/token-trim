import { z } from "zod";
import { MODELS, getModelById, getModelsByProvider } from "./pricing";
import type {
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadLineInput,
} from "./types";

export const MAX_INTAKE_CHARS = 1500;

export const INTAKE_SYSTEM_PROMPT = `You convert a plain-English description of an LLM workload into structured JSON.
Return ONLY valid JSON matching this exact shape (no markdown fences, no commentary):
{
  "lines": [
    {
      "name": "short descriptive label",
      "provider": "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq" | "together",
      "modelId": "exact model id from allowed list",
      "requestsPerMonth": number,
      "avgInputTokens": number,
      "avgOutputTokens": number,
      "taskType": "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multistep",
      "qualityRequirement": "must_stay_frontier" | "good_enough" | "cheapest_that_works",
      "repeatedPrefixPct": number (0 to 100),
      "batchablePct": number (0 to 100),
      "inferredFields": ["list every field name you had to guess or estimate"]
    }
  ]
}

Allowed modelId values:
- openai: "gpt-6.3-astra", "gpt-6.2-sol", "gpt-6-luna"
- anthropic: "claude-fable-5-2", "claude-sonnet-5-5", "claude-haiku-5-5"
- google: "gemini-4-carbon", "gemini-4-hydrogen", "gemini-3.5-flash-lite"
- mistral: "mistral-large-4", "mistral-large-3", "mistral-small-4"
- deepseek: "deepseek-v4-pro", "deepseek-flash", "deepseek-flash-offpeak"
- groq: "llama-3.3-70b-versatile", "llama-4-scout-17b-16e", "llama-3.1-8b-instant"
- together: "meta-llama/Llama-3.3-70B-Instruct-Turbo", "Qwen/Qwen3.8-Flash", "meta-llama/Llama-3.2-3B-Instruct-Turbo"

Rules:
1. If the user says "GPT-4" or "frontier OpenAI", map to "gpt-6.3-astra" and include "modelId" in inferredFields.
2. If token counts or prefix/batch percentages are not stated, make a sensible estimate (e.g., chat: 1200 input / 300 output; ticket tagging: 600 input / 50 output; "long system prompt" -> repeatedPrefixPct 60; "nightly" -> batchablePct 100) and list those fields in inferredFields.
3. Never invent costs or savings. Only extract the workload.`;

const ProviderEnum = z.enum([
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "groq",
  "together",
]);

const TaskTypeEnum = z.enum([
  "chat",
  "classification_extraction",
  "summarisation",
  "code_generation",
  "rag_qa",
  "agentic_multistep",
]);

const QualityEnum = z.enum([
  "must_stay_frontier",
  "good_enough",
  "cheapest_that_works",
]);

export const RawIntakeLineSchema = z.object({
  name: z.string().trim().min(1).max(80).default("Workload line"),
  provider: ProviderEnum,
  modelId: z.string().trim().min(1),
  requestsPerMonth: z.number().finite().min(1).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(1).max(2_000_000),
  avgOutputTokens: z.number().finite().min(1).max(500_000),
  taskType: TaskTypeEnum,
  qualityRequirement: QualityEnum.default("good_enough"),
  repeatedPrefixPct: z.number().finite().min(0).max(100).default(0),
  batchablePct: z.number().finite().min(0).max(100).default(0),
  inferredFields: z.array(z.string()).default([]),
});

export const RawIntakePayloadSchema = z.object({
  lines: z.array(RawIntakeLineSchema).min(1).max(10),
});

function resolveModelForProvider(
  provider: ProviderId,
  rawModelId: string
): { modelId: string; wasNormalized: boolean } {
  const exact = getModelById(rawModelId);
  if (exact && exact.provider === provider) {
    return { modelId: exact.id, wasNormalized: false };
  }

  // Common aliases an LLM might emit
  const lower = rawModelId.toLowerCase();
  const providerModels = getModelsByProvider(provider);
  const byDisplay = providerModels.find(
    (m) => m.displayName.toLowerCase() === lower
  );
  if (byDisplay) {
    return { modelId: byDisplay.id, wasNormalized: false };
  }

  // Fallback to provider's flagship/mid model when legacy names like gpt-4/claude-3 appear
  if (lower.includes("mini") || lower.includes("haiku") || lower.includes("lite") || lower.includes("small") || lower.includes("flash") || lower.includes("8b")) {
    const small = providerModels.find((m) => m.catalogTier === "small");
    if (small) return { modelId: small.id, wasNormalized: true };
  }
  if (lower.includes("sonnet") || lower.includes("sol") || lower.includes("hydrogen")) {
    const mid = providerModels.find((m) => m.catalogTier === "mid");
    if (mid) return { modelId: mid.id, wasNormalized: true };
  }

  const flagship = providerModels.find((m) => m.catalogTier === "frontier") ?? MODELS[0];
  return { modelId: flagship.id, wasNormalized: true };
}

export type IntakeValidationResult =
  | { ok: true; lines: WorkloadLineInput[] }
  | { ok: false; error: string };

export function normalizeAndValidateIntake(
  raw: unknown
): IntakeValidationResult {
  const parsed = RawIntakePayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: "AI response did not match the expected workload format.",
    };
  }

  const lines: WorkloadLineInput[] = parsed.data.lines.map((item, idx) => {
    const { modelId, wasNormalized } = resolveModelForProvider(
      item.provider as ProviderId,
      item.modelId
    );
    const inferred = new Set(item.inferredFields);
    if (wasNormalized) {
      inferred.add("modelId");
    }

    return {
      id: `ai-${Date.now()}-${idx + 1}`,
      name: item.name,
      provider: item.provider as ProviderId,
      modelId,
      requestsPerMonth: Math.round(item.requestsPerMonth),
      avgInputTokens: Math.round(item.avgInputTokens),
      avgOutputTokens: Math.round(item.avgOutputTokens),
      taskType: item.taskType as TaskType,
      qualityRequirement: item.qualityRequirement as QualityRequirement,
      repeatedPrefixPct: Math.round(item.repeatedPrefixPct),
      batchablePct: Math.round(item.batchablePct),
      inferredFields: Array.from(inferred),
    };
  });

  return { ok: true, lines };
}
