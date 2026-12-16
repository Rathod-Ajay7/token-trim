# LLM Prompts & Schema (`PROMPTS.md`)

TokenTrim uses an LLM in **one place only**: turning a user's plain-English workload description into structured fields for the form (`/api/parse-workload`).

All cost math, model recommendations, and savings numbers are 100% deterministic TypeScript in `src/lib/costEngine.ts`.

---

## 1. System Prompt Used in Production

Defined in `src/lib/intakeSchema.ts` (`INTAKE_SYSTEM_PROMPT`):

```text
You convert a plain-English description of an LLM workload into structured JSON.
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
3. Never invent costs or savings. Only extract the workload.
```

---

## 2. Output Validation Schema (Zod)

Every response is parsed with `RawIntakePayloadSchema` in `src/lib/intakeSchema.ts`:
- `lines`: 1 to 10 items
- `provider`: strictly one of the 7 supported providers
- `requestsPerMonth`: finite number between `1` and `1,000,000,000`
- `avgInputTokens`: finite number between `1` and `2,000,000`
- `avgOutputTokens`: finite number between `1` and `500,000`
- `repeatedPrefixPct` & `batchablePct`: finite numbers `0..100`
- `inferredFields`: string array used to show `"AI guessed"` badges in the UI so users review values before calculating.

---

## 3. Why We Wrote It This Way
- **Explicit allow-list of `modelId`s:** Without the exact list inside the prompt, LLMs often invent old or slightly misspelled names (like `gpt-4o-2024` or `claude-sonnet-latest`). Even with the list, `resolveModelForProvider()` still normalizes legacy names safely.
- **`inferredFields` tracking:** Most users don't know their token counts. Asking the model to list what it guessed lets us highlight those inputs in amber so engineers trust the numbers before running the math.
- **Strict JSON mode + `temperature: 0` + `max_tokens: 700`:** Keeps outputs predictable, fast, and under ~$0.002 per request.

---

## 4. What We Tried That Didn't Work
1. **Asking for token estimates without anchoring examples:** Early drafts returned wildly different token counts for the same "support bot" description (sometimes 200 tokens, sometimes 8,000). Adding simple baseline hints (`chat: 1200/300`, `tagging: 600/50`) stabilized estimates.
2. **Letting the LLM return markdown code blocks:** Models sometimes wrapped JSON in ```` ```json ... ``` ```` even when told not to. We kept the instruction *and* added a fence-stripper in `extractJsonObject()` plus a clean fallback to the manual form if parsing still fails.
