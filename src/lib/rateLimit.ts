/**
 * Simple in-memory IP rate limiter and $5/day LLM spend guard.
 * Documented in ARCHITECTURE.md and PROMPTS.md.
 */

export const DAILY_LLM_SPEND_CAP_USD = 5.0;
export const MAX_REQUESTS_PER_IP_PER_HOUR = 10;
export const ESTIMATED_MAX_CALL_COST_USD = 0.01;

interface IpBucket {
  timestamps: number[];
}

const ipBuckets = new Map<string, IpBucket>();
let spendDate = new Date().toISOString().slice(0, 10);
let dailySpendUsd = 0;

function rollDayIfNeeded(now: Date): void {
  const today = now.toISOString().slice(0, 10);
  if (today !== spendDate) {
    spendDate = today;
    dailySpendUsd = 0;
  }
}

export function checkIpRateLimit(
  ip: string,
  nowMs: number = Date.now(),
  maxPerHour: number = MAX_REQUESTS_PER_IP_PER_HOUR
): { allowed: boolean; remaining: number } {
  const windowStart = nowMs - 60 * 60 * 1000;
  const bucket = ipBuckets.get(ip) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= maxPerHour) {
    ipBuckets.set(ip, bucket);
    return { allowed: false, remaining: 0 };
  }

  bucket.timestamps.push(nowMs);
  ipBuckets.set(ip, bucket);
  return { allowed: true, remaining: maxPerHour - bucket.timestamps.length };
}

export function canSpendDailyLlmBudget(
  estimatedCostUsd: number = ESTIMATED_MAX_CALL_COST_USD,
  now: Date = new Date()
): boolean {
  rollDayIfNeeded(now);
  return dailySpendUsd + estimatedCostUsd <= DAILY_LLM_SPEND_CAP_USD;
}

export function recordDailyLlmSpend(
  actualCostUsd: number,
  now: Date = new Date()
): number {
  rollDayIfNeeded(now);
  dailySpendUsd = Math.max(0, dailySpendUsd + actualCostUsd);
  return dailySpendUsd;
}

export function getDailySpendStatus(now: Date = new Date()): {
  date: string;
  spentUsd: number;
  capUsd: number;
} {
  rollDayIfNeeded(now);
  return {
    date: spendDate,
    spentUsd: Number(dailySpendUsd.toFixed(4)),
    capUsd: DAILY_LLM_SPEND_CAP_USD,
  };
}

export function resetAbuseGuardsForTest(): void {
  ipBuckets.clear();
  spendDate = new Date().toISOString().slice(0, 10);
  dailySpendUsd = 0;
}
