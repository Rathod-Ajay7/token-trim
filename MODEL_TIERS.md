# Model Quality Tiers (`MODEL_TIERS.md`)

Every model in **TokenTrim** is assigned a quality tier (`frontier`, `mid`, or `small`) **per task type** rather than a single global label. A model that is completely sufficient (`good enough`) for classification/extraction can be dangerously under-powered for complex multi-step coding or agentic tool use.

## Quality Requirement Mapping
User quality requirements map deterministically to eligible model tiers for the selected task type:
- **`must_stay_frontier`**: Only models rated `frontier` for that task type are eligible.
- **`good_enough`**: Models rated `frontier` or `mid` for that task type are eligible.
- **`cheapest_that_works`**: Any model rated `frontier`, `mid`, or `small` that meets the minimum capability floor for that task type is eligible.

---

## Benchmark & Leaderboard Sources
1. **Artificial Analysis Intelligence Index v5.x** (composite across Knowledge Work, Coding, Science, General Knowledge, plus price/latency): https://artificialanalysis.ai/
2. **OpenAI Model Documentation & Benchmarks** (GPT-6.3 Astra, GPT-6.2 Sol, GPT-6 Luna): https://openai.com/api/pricing and https://platform.openai.com/docs/models
3. **Anthropic Claude Model Benchmarks** (Claude Fable 5.2, Claude Sonnet 5.5, Claude Haiku 5.5): https://www.anthropic.com/claude
4. **Google Gemini Model Capabilities** (Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini 3.5 Flash-Lite): https://ai.google.dev/gemini-api/docs/models
5. **Mistral AI Model Documentation** (Mistral Large 4, Mistral Large 3, Mistral Small 4): https://docs.mistral.ai/getting-started/models/models_overview/
6. **DeepSeek V4 API Documentation** (DeepSeek-V4 Pro, DeepSeek-V4.1 Flash): https://api-docs.deepseek.com/
7. **Meta Llama / Groq Supported Models** (Llama 3.3 70B, Llama 4 Scout, Llama 3.1 8B): https://console.groq.com/docs/supported-models

---

## Per-Task Quality Tier Matrix

### 1. `chat` (Customer Support, Conversational Assistants)
- **Frontier (`frontier`):**
  - `gpt-6.3-astra` — Top-tier Artificial Analysis Intelligence Index (~64), strongest instruction nuance (https://artificialanalysis.ai/)
  - `claude-fable-5-2` — Top-tier Intelligence Index (~65), best tone/alignment adherence (https://artificialanalysis.ai/)
  - `gemini-4-carbon` — Frontier reasoning & 1M+ multimodal context (https://ai.google.dev/gemini-api/docs/models)
- **Mid (`mid`) — Recommended floor for `"good_enough"`:**
  - `gpt-6.2-sol`, `claude-sonnet-5-5`, `gemini-4-hydrogen`, `mistral-large-4`, `deepseek-v4-pro`, `llama-3.3-70b-versatile` (Groq), `meta-llama/Llama-3.3-70B-Instruct-Turbo` (Together) — All handle multi-turn support conversations, policy following, and structured tone reliably at 2x–10x lower cost (https://artificialanalysis.ai/)
- **Small (`small`) — Eligible for `"cheapest_that_works"`:**
  - `gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `mistral-large-3`, `mistral-small-4`, `deepseek-flash`, `deepseek-flash-offpeak`, `llama-4-scout-17b-16e`, `Qwen/Qwen3.8-Flash` — Sufficient for FAQ-backed support bots and scripted conversation flows (https://www.anthropic.com/claude, https://console.groq.com/docs/supported-models)
  - *Excluded from `chat` floor:* `llama-3.1-8b-instant` and `Llama-3.2-3B-Instruct-Turbo` (prone to instruction drift on multi-turn policy prompts).

### 2. `classification_extraction` (Ticket Tagging, Intent Routing, JSON Extraction, Moderation)
- **Frontier (`frontier`):**
  - `gpt-6.3-astra`, `claude-fable-5-2`, `gemini-4-carbon`
- **Mid (`mid`):**
  - `gpt-6.2-sol`, `claude-sonnet-5-5`, `gemini-4-hydrogen`, `mistral-large-4`, `deepseek-v4-pro`
- **Small (`small`) — Eligible for `"good_enough"` AND `"cheapest_that_works"` on classification:**
  - `gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `mistral-small-4`, `mistral-large-3`, `deepseek-flash`, `deepseek-flash-offpeak`, `llama-4-scout-17b-16e`, `llama-3.1-8b-instant`, `Qwen/Qwen3.8-Flash`, `meta-llama/Llama-3.2-3B-Instruct-Turbo`
  - *Evidence:* Provider docs explicitly position Haiku 5.5, GPT-6 Luna, Flash-Lite, and Llama 8B/3B for high-volume classification, entity extraction, and routing with strict JSON schemas (https://www.anthropic.com/claude, https://console.groq.com/docs/supported-models).

### 3. `summarisation` (Nightly Digests, Call Transcripts, Document Condensing)
- **Frontier (`frontier`):**
  - `gpt-6.3-astra`, `claude-fable-5-2`, `gemini-4-carbon`, `mistral-large-4`
- **Mid (`mid`) — Eligible for `"good_enough"`:**
  - `gpt-6.2-sol`, `claude-sonnet-5-5`, `gemini-4-hydrogen`, `mistral-large-3`, `deepseek-v4-pro`, `deepseek-flash`, `deepseek-flash-offpeak`, `llama-3.3-70b-versatile`, `meta-llama/Llama-3.3-70B-Instruct-Turbo`
- **Small (`small`) — Eligible for `"cheapest_that_works"`:**
  - `gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `mistral-small-4`, `llama-4-scout-17b-16e`, `Qwen/Qwen3.8-Flash`
  - *Excluded:* 3B–8B legacy models (`llama-3.1-8b-instant`, `Llama-3.2-3B-Instruct-Turbo`) due to higher hallucination/omission rates on long transcripts.

### 4. `code_generation` (IDE Copilots, PR Review, Code Synthesis & Refactoring)
- **Frontier (`frontier`):**
  - `claude-fable-5-2`, `gpt-6.3-astra`, `gemini-4-carbon` — Top 3 families on Artificial Analysis Coding evaluations (https://artificialanalysis.ai/)
- **Mid (`mid`) — Eligible for `"good_enough"`:**
  - `claude-sonnet-5-5`, `gpt-6.2-sol`, `gemini-4-hydrogen`, `deepseek-v4-pro`, `mistral-large-4`
- **Small (`small`) — Eligible for `"cheapest_that_works"`:**
  - `deepseek-flash`, `mistral-large-3`, `gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `Qwen/Qwen3.8-Flash`
  - *Excluded:* `llama-3.1-8b-instant`, `Llama-3.2-3B-Instruct-Turbo`, `mistral-small-4`, `llama-4-scout-17b-16e` (insufficient multi-file syntax/type accuracy).

### 5. `rag_qa` (Grounded Knowledge Base Q&A, Support Search, Internal Docs)
- **Frontier (`frontier`):**
  - `gpt-6.3-astra`, `claude-fable-5-2`, `gemini-4-carbon`
- **Mid (`mid`) — Eligible for `"good_enough"`:**
  - `gpt-6.2-sol`, `claude-sonnet-5-5`, `gemini-4-hydrogen`, `mistral-large-4`, `mistral-large-3`, `deepseek-v4-pro`, `llama-3.3-70b-versatile`, `meta-llama/Llama-3.3-70B-Instruct-Turbo`
- **Small (`small`) — Eligible for `"cheapest_that_works"`:**
  - `gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `mistral-small-4`, `deepseek-flash`, `deepseek-flash-offpeak`, `llama-4-scout-17b-16e`, `Qwen/Qwen3.8-Flash`
  - *Note:* Long-context RAG workloads heavily benefit from prompt/context caching on shared system/corpus prefixes; therefore, models without caching (like Groq Llama) may lose on net cost to `deepseek-flash` or `gpt-6-luna` when prefix share is high.

### 6. `agentic_multistep` (Tool Calling, Autonomous Workflows, Multi-Turn Planning)
- **Frontier (`frontier`):**
  - `claude-fable-5-2`, `gpt-6.3-astra`, `gemini-4-carbon` — Lowest tool-call schema failure rates on multi-step horizons (https://artificialanalysis.ai/)
- **Mid (`mid`) — Eligible for `"good_enough"`:**
  - `claude-sonnet-5-5`, `gpt-6.2-sol`, `gemini-4-hydrogen`, `deepseek-v4-pro`, `mistral-large-4`
- **Small (`small`) — Eligible for `"cheapest_that_works"`:**
  - `deepseek-flash`, `gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`
  - *Excluded:* Open-weight 3B–17B models and small Mistral tiers due to compounding failure rates across 5+ sequential tool calls.

---

## Where Judgment Was Required
1. **Classification/Extraction `"good_enough"` floor:** Public benchmarks show modern small models (`gpt-6-luna`, `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `mistral-small-4`, `deepseek-flash`) achieve >95% parity with frontier models on constrained single-turn classification and structured JSON extraction. We intentionally allow `small` models to satisfy `"good_enough"` **only** for `classification_extraction`, while requiring at least `mid` for `"good_enough"` on `chat`, `code_generation`, `rag_qa`, `summarisation`, and `agentic_multistep`.
2. **DeepSeek Off-Peak Modeling:** DeepSeek retired V3 aliases and uses a single V4 Flash/Pro lineup with a 50% off-peak discount (outside 01:00–04:00 & 06:00–10:00 UTC M–F). Rather than inventing a non-existent DeepSeek model, we model `deepseek-flash-offpeak` as a distinct async/scheduled option eligible only when batch/off-peak latency tolerance (`batchShare > 0`) applies or as the lowest-cost tier for async DeepSeek workloads.
3. **Compound Failure in Agentic Workflows:** Even when a user chooses `"cheapest_that_works"` on `agentic_multistep`, we block sub-20B open-weight models (`llama-3.1-8b-instant`, `Llama-3.2-3B`) because a 5% per-step JSON/tool failure compounds to >22% task failure over 5 steps.
4. **Routing Split Assumption (25% / 75% vs 40% / 60%):** For lines where the user wants `"must_stay_frontier"` or `"good_enough"` on non-trivial interactive tasks (`chat`, `rag_qa`, `code_generation`, `agentic_multistep`), Meterline's semantic router can safely route **35% of easy/routine requests** (e.g., greetings, simple lookups, boilerplate) to a `small` model while keeping **65% on the primary tier**—except on `classification_extraction` (where 70% can route to a small classifier) and `agentic_multistep` (conservative 20% for trivial pre-checks/summarization steps). These deterministic splits are explicitly surfaced in the UI and `src/lib/costEngine.ts`.
