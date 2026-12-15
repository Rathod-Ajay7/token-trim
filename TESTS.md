# Automated Tests (`TESTS.md`)

Run the full test suite locally with:

```bash
npm test
```

*(Runs `vitest run` in CI on every push to `main` via `.github/workflows/ci.yml`.)*

## Test Inventory

### 1. `src/lib/__tests__/costEngine.test.ts` (7 tests)
Covers `src/lib/pricing.ts` and `src/lib/costEngine.ts`:

1. **`supports at least 6 providers with flagship, mid-tier, and smallest models`**
   - Verifies the catalog covers >= 6 providers and every provider includes `frontier`, `mid`, and `small` models.
2. **`calculates exact current monthly cost from published per-token prices`**
   - Validates raw token math (`requestsPerMonth / 1e6 * (inTokens * inputRate + outTokens * outputRate)`).
3. **`proves levers are strictly ordered and never double-counted`**
   - Verifies the accounting invariant `currentMonthlyCost - sum(levers) === optimizedMonthlyCost`, confirms routing does not double-count on top of a small-tier downgrade, confirms caching is computed on the recommended model rather than the discarded model, confirms batch applies only to post-cache residual spend, and confirms Meterline's 20% discount applies only after batch.
4. **`keeps frontier models when must_stay_frontier is requested and applies routing`**
   - Confirms `must_stay_frontier` restricts downgrade recommendations to `frontier`-tier models while still calculating safe easy-traffic routing and top-3 model comparisons.
5. **`does not credit prompt caching when repeated prefix is below provider 1,024-token minimum`**
   - Verifies caching returns `$0` and emits a user-facing warning when `avgInputTokens * repeatedPrefixPct < 1024` on providers with a 1,024-token cache threshold.
6. **`does not credit prompt caching on Groq LPU models that lack caching`**
   - Verifies models with `cacheReadPer1M === null` receive `$0` caching credit and emit an explanatory warning.
7. **`classifies high-savings (>=$1,000/mo) and already-efficient (<$50/mo) workloads honestly`**
   - Verifies threshold classification (`high_savings` vs `already_efficient`) without inventing artificial savings.

*(LLM intake schema validation & fallback tests will be added on Day 2 in `src/lib/__tests__/intakeSchema.test.ts`.)*
