# Build Log

## Day 1 — 2026-12-15
**Hours worked:** 4
**Shipped today:**
- Named the app **TokenTrim** (by Meterline) and mapped out the 6-day build plan.
- Set up Git (`main`), Next.js 16 + TypeScript + Tailwind CSS + Vitest, and GitHub Actions CI (`lint`, `typecheck`, `test`, `build`).
- Checked official December 2026 pricing and benchmarks across 7 providers (21 models covering flagship, mid-tier, and smallest tiers) and wrote `PRICING_SOURCES.md` and `MODEL_TIERS.md`.
- Built the cost engine (`src/lib/types.ts`, `src/lib/pricing.ts`, `src/lib/costEngine.ts`) with strict non-double-counting order: Model Downgrade -> Routing -> Prompt Caching -> Batch/Off-Peak -> Meterline 20% Committed Capacity.
- Wrote 7 unit tests in `src/lib/__tests__/costEngine.test.ts` and verified everything passes.

**Learned:**
- DeepSeek retired old V3 names in favor of `deepseek-v4-pro` and `deepseek-flash` with a 50% off-peak window instead of a separate batch API, so `deepseek-flash-offpeak` is only suggested when >=50% of traffic can wait.
- OpenAI, Anthropic, Google, and Mistral require at least 1,024 prefix tokens to trigger caching, while Groq LPU endpoints don't support caching at all. Modeling both avoids fake savings.

**Stuck on:**
- Needed to make sure caching and batch never double-count savings on a model we already replaced. Solved by running each lever strictly in order on the remaining spend.

**Tomorrow:**
- Build the multi-line workload form with browser reload persistence.
- Build the plain-English AI intake endpoint with schema checks, manual fallback, and $5/day spend + IP rate limits.

---

## Day 2 — 2026-12-16
**Hours worked:** 4
**Shipped today:**
- Built the multi-line workload form (`src/components/TokenTrimApp.tsx`, `src/app/page.tsx`) with all 7 providers, 21 models, 6 task types, 3 quality levels, repeated prefix %, batchable %, and automatic `localStorage` saving across page reloads.
- Built the plain-English AI intake API (`/api/parse-workload`), Zod schema validator (`src/lib/intakeSchema.ts`), and abuse guards (`src/lib/rateLimit.ts`: 1,500-char limit, 10 req/hr per IP, $5/day hard spend cap, 10s timeout, and automatic fallback to the manual form).
- Added amber `"AI guessed"` badges on estimated fields so users review and edit numbers before clicking Calculate Savings.
- Added 5 new unit tests in `src/lib/__tests__/intakeSchema.test.ts` (12 tests total) and wrote `PROMPTS.md` and `LANDING_COPY.md`.

**Learned:**
- LLMs often invent old model names like `gpt-4-turbo` even when given an allow-list, so normalizing legacy names in code and flagging `modelId` as inferred makes the form reliable.

**Stuck on:**
- None on the code side; still need to finish scheduling the 3 real user interviews for `CUSTOMER_CONVERSATIONS.md`.

**Tomorrow:**
- Build the full Results page: big headline numbers, per-line savings reasons, top-3 model comparison table, lever contribution chart, and honest `>$1,000` / `<$50` CTAs.
