# Build Log

## Day 1 — 2026-12-15
**Hours worked:** 4
**Shipped today:**
- Named the product **TokenTrim** (by Meterline) and mapped the 6-day build plan.
- Initialized Git (`main`), scaffolded Next.js 16 (App Router) + TypeScript + Tailwind CSS + Vitest, and configured `.github/workflows/ci.yml` (`lint`, `typecheck`, `test`, `build`).
- Researched and documented current December 2026 token, prompt caching, and batch pricing across 7 providers (21 models covering flagship, mid-tier, and smallest tiers for OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Groq, and Together AI) in `PRICING_SOURCES.md` and `MODEL_TIERS.md`.
- Implemented the deterministic cost engine (`src/lib/types.ts`, `src/lib/pricing.ts`, `src/lib/costEngine.ts`) with strict non-double-counting lever ordering: Model Downgrade -> Smart Routing -> Prompt Caching -> Batch/Off-Peak Pricing -> Meterline 20% Committed Capacity.
- Wrote 7 unit tests in `src/lib/__tests__/costEngine.test.ts` and verified green `vitest`, `tsc --noEmit`, `eslint`, and `next build`.

**Learned:**
- DeepSeek retired legacy V3 aliases (`deepseek-chat`, `deepseek-reasoner`) in favor of `deepseek-v4-pro` and `deepseek-flash` with a 50% off-peak window instead of a separate batch endpoint, so `deepseek-flash-offpeak` is gated on >=50% batch/async tolerance.
- OpenAI, Anthropic, Google, and Mistral enforce a 1,024-token minimum prefix for prompt caching while Groq LPU endpoints lack caching altogether; modeling both avoids overstating fake caching savings.

**Stuck on:**
- Needed to avoid double-counting when a user switches from an expensive model to a cheap model while also enabling caching and batch. Resolved by enforcing a sequential waterfall (`currentCost - sum(levers) === optimizedCost`) where every downstream lever operates strictly on the post-downgrade/post-routing active cost.
- Still need to schedule and conduct 3 real 10–15 minute customer interviews with engineers/founders paying for LLM APIs before finalizing `CUSTOMER_CONVERSATIONS.md`.

**Tomorrow:**
- Build the multi-line workload intake UI with `localStorage` reload persistence (Feature 1).
- Implement the Plain-English AI intake endpoint (`/api/parse-workload`) with Zod schema validation, inferred-field markers, manual fallback, and $5/day spend + IP rate limiting (Feature 2).
- Add 3+ automated tests for LLM output schema validation and fallback behavior, plus `PROMPTS.md` and `LANDING_COPY.md`.
