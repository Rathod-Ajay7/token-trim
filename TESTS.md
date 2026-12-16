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
   - Verifies `currentMonthlyCost - sum(levers) === optimizedMonthlyCost`, confirms routing does not double-count on top of a small-tier downgrade, confirms caching uses the recommended model's rate, confirms batch uses post-cache spend, and confirms Meterline's 20% discount applies last.
4. **`keeps frontier models when must_stay_frontier is requested and applies routing`**
   - Confirms `must_stay_frontier` keeps `frontier`-tier models while still calculating safe easy-traffic routing and top-3 comparisons.
5. **`does not credit prompt caching when repeated prefix is below provider 1,024-token minimum`**
   - Verifies caching returns `$0` and shows a warning when `avgInputTokens * repeatedPrefixPct < 1024`.
6. **`does not credit prompt caching on Groq LPU models that lack caching`**
   - Verifies models without caching support receive `$0` caching credit and an explanatory warning.
7. **`classifies high-savings (>=$1,000/mo) and already-efficient (<$50/mo) workloads honestly`**
   - Verifies threshold classification (`high_savings` vs `already_efficient`) without inventing fake savings.

### 2. `src/lib/__tests__/intakeSchema.test.ts` (5 tests)
Covers `src/lib/intakeSchema.ts` and `src/lib/rateLimit.ts`:

8. **`validates well-formed LLM JSON output and keeps inferredFields`**
   - Verifies valid AI intake payloads pass Zod validation and keep `inferredFields`.
9. **`rejects malformed or out-of-range LLM output cleanly`**
   - Verifies negative counts or invalid fields fail safely without throwing.
10. **`normalizes legacy model names and marks modelId as inferred`**
    - Verifies legacy names like `gpt-4-turbo` map cleanly to `gpt-6.3-astra` and get flagged as `AI guessed`.
11. **`enforces per-IP rate limiting`**
    - Verifies the 10-requests-per-hour-per-IP limit blocks the 11th request.
12. **`enforces the $5/day hard LLM spend cap`**
    - Verifies further AI calls are blocked once daily spend hits `$5.00`.
