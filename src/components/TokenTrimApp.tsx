"use client";

import { useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { calculateWorkloadReport } from "@/lib/costEngine";
import { MAX_INTAKE_CHARS } from "@/lib/intakeSchema";
import {
  MODELS,
  PROVIDERS,
  TASK_TYPE_LABELS,
  getModelsByProvider,
} from "@/lib/pricing";
import type {
  CostReport,
  ProviderId,
  QualityRequirement,
  TaskType,
  WorkloadLineInput,
} from "@/lib/types";

const STORAGE_KEY = "tokentrim_workload_v1";

const EXAMPLE_LINES: WorkloadLineInput[] = [
  {
    id: "ex-1",
    name: "Customer support chat bot",
    provider: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 40_000,
    avgInputTokens: 2400,
    avgOutputTokens: 350,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixPct: 65,
    batchablePct: 0,
  },
  {
    id: "ex-2",
    name: "Nightly ticket tagging",
    provider: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 200_000,
    avgInputTokens: 900,
    avgOutputTokens: 60,
    taskType: "classification_extraction",
    qualityRequirement: "good_enough",
    repeatedPrefixPct: 40,
    batchablePct: 100,
  },
];

function createEmptyLine(): WorkloadLineInput {
  return {
    id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: "New workload",
    provider: "openai",
    modelId: "gpt-6.3-astra",
    requestsPerMonth: 50_000,
    avgInputTokens: 1500,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixPct: 40,
    batchablePct: 0,
  };
}

function formatMoney(amount: number): string {
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

let cachedRaw: string | null = null;
let cachedParsed: WorkloadLineInput[] = EXAMPLE_LINES;

function readStoredLines(): WorkloadLineInput[] {
  if (typeof window === "undefined") return EXAMPLE_LINES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EXAMPLE_LINES;
      return cachedParsed;
    }
    const parsed = JSON.parse(raw) as WorkloadLineInput[];
    cachedParsed =
      Array.isArray(parsed) && parsed.length > 0 ? parsed : EXAMPLE_LINES;
    return cachedParsed;
  } catch {
    return EXAMPLE_LINES;
  }
}

function subscribeStoredLines(callback: () => void): () => void {
  const onStorage = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener("tokentrim-storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("tokentrim-storage", onStorage);
  };
}

function writeStoredLines(next: WorkloadLineInput[]): void {
  try {
    const raw = JSON.stringify(next);
    cachedRaw = raw;
    cachedParsed = next;
    window.localStorage.setItem(STORAGE_KEY, raw);
    window.dispatchEvent(new Event("tokentrim-storage"));
  } catch {
    // Ignore storage quota errors
  }
}

export function TokenTrimApp() {
  const lines = useSyncExternalStore(
    subscribeStoredLines,
    readStoredLines,
    () => EXAMPLE_LINES
  );

  const [plainText, setPlainText] = useState("");
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<{
    type: "info" | "warning";
    text: string;
  } | null>(null);

  const [report, setReport] = useState<CostReport | null>(null);

  function setLines(
    updater:
      | WorkloadLineInput[]
      | ((prev: WorkloadLineInput[]) => WorkloadLineInput[])
  ) {
    const next = typeof updater === "function" ? updater(lines) : updater;
    writeStoredLines(next);
  }

  function updateLine(
    id: string,
    patch: Partial<WorkloadLineInput>,
    clearInferredField?: string
  ) {
    setReport(null);
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line;
        const nextInferred = clearInferredField
          ? (line.inferredFields ?? []).filter((f) => f !== clearInferredField)
          : line.inferredFields;
        return { ...line, ...patch, inferredFields: nextInferred };
      })
    );
  }

  function handleProviderChange(id: string, provider: ProviderId) {
    const providerModels = getModelsByProvider(provider);
    const firstModel = providerModels[0] ?? MODELS[0];
    updateLine(id, { provider, modelId: firstModel.id }, "modelId");
  }

  function addLine() {
    setReport(null);
    setLines((prev) => [...prev, createEmptyLine()]);
  }

  function removeLine(id: string) {
    setReport(null);
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  }

  function loadExample() {
    setReport(null);
    setAiNotice(null);
    setLines(EXAMPLE_LINES);
  }

  async function handleAiParse() {
    setAiLoading(true);
    setAiNotice(null);
    setReport(null);

    try {
      const res = await fetch("/api/parse-workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: plainText,
          aiEnabled,
        }),
      });
      const data = (await res.json()) as {
        fallback: boolean;
        message?: string;
        lines?: WorkloadLineInput[];
      };

      if (data.fallback || !data.lines || data.lines.length === 0) {
        setAiNotice({
          type: "warning",
          text:
            data.message ??
            "Could not fill from text. Please edit the manual form below.",
        });
      } else {
        setLines(data.lines);
        setAiNotice({
          type: "info",
          text: "Form filled! Fields marked 'AI guessed' were estimated — please review or edit them, then click Calculate Savings.",
        });
      }
    } catch {
      setAiNotice({
        type: "warning",
        text: "Could not reach the AI helper. Please enter your numbers in the manual form below.",
      });
    } finally {
      setAiLoading(false);
    }
  }

  function handleCalculate() {
    const nextReport = calculateWorkloadReport(lines);
    setReport(nextReport);
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
              T
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              TokenTrim
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              by Meterline
            </span>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Free tool · No login required
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        {/* Hero */}
        <section className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Cut your LLM bill in 60 seconds.
          </h1>
          <p className="mt-2 max-w-2xl text-base text-slate-600">
            Describe your AI workload or enter your numbers below. See cheaper
            models, prompt caching, batch pricing, and routing savings
            instantly.
          </p>
        </section>

        {/* Step 1: Plain-English AI Intake */}
        <section
          aria-labelledby="ai-intake-heading"
          className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="ai-intake-heading"
                className="flex items-center gap-2 text-lg font-semibold text-slate-900"
              >
                <Sparkles className="h-5 w-5 text-emerald-600" />
                Describe your workload in plain English
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Don&apos;t know your exact token counts? Write what you run and
                our AI helper will fill out the form for you to review.
              </p>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Use AI helper
            </label>
          </div>

          <div className="mt-4">
            <label htmlFor="plain-english-input" className="sr-only">
              Describe your LLM workload
            </label>
            <textarea
              id="plain-english-input"
              rows={3}
              maxLength={MAX_INTAKE_CHARS}
              value={plainText}
              onChange={(e) => setPlainText(e.target.value)}
              placeholder='Example: "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."'
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                {plainText.length} / {MAX_INTAKE_CHARS} characters
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadExample}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Load example
                </button>
                <button
                  type="button"
                  onClick={handleAiParse}
                  disabled={aiLoading || plainText.trim().length === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {aiLoading ? "Reading workload..." : "Fill form from text"}
                </button>
              </div>
            </div>
          </div>

          {aiNotice && (
            <div
              role="status"
              className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
                aiNotice.type === "info"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              {aiNotice.type === "info" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              )}
              <span>{aiNotice.text}</span>
            </div>
          )}
        </section>

        {/* Step 2: Editable Workload Form */}
        <section aria-labelledby="workload-form-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="workload-form-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Your workload details
              </h2>
              <p className="text-sm text-slate-600">
                Your entries save automatically in your browser. Nothing is
                calculated until you click Calculate Savings.
              </p>
            </div>
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" />
              Add workload
            </button>
          </div>

          {lines.map((line, index) => {
            const providerModels = getModelsByProvider(line.provider);
            const inferred = new Set(line.inferredFields ?? []);

            return (
              <div
                key={line.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex flex-1 items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                      {index + 1}
                    </span>
                    <input
                      type="text"
                      aria-label={`Workload ${index + 1} name`}
                      value={line.name}
                      onChange={(e) =>
                        updateLine(line.id, { name: e.target.value })
                      }
                      className="w-full max-w-sm rounded-lg border border-transparent px-2 py-1 text-base font-semibold text-slate-900 hover:border-slate-200 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      aria-label={`Remove ${line.name}`}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Provider */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Current provider</span>
                    </label>
                    <select
                      value={line.provider}
                      onChange={(e) =>
                        handleProviderChange(
                          line.id,
                          e.target.value as ProviderId
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {PROVIDERS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Model */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Current model</span>
                      {inferred.has("modelId") && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          AI guessed
                        </span>
                      )}
                    </label>
                    <select
                      value={line.modelId}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          { modelId: e.target.value },
                          "modelId"
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {providerModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName} (${m.inputPer1M}/${m.outputPer1M})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Task Type */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Task type</span>
                      {inferred.has("taskType") && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          AI guessed
                        </span>
                      )}
                    </label>
                    <select
                      value={line.taskType}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          { taskType: e.target.value as TaskType },
                          "taskType"
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map(
                        (key) => (
                          <option key={key} value={key}>
                            {TASK_TYPE_LABELS[key]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  {/* Quality */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Quality needed</span>
                      {inferred.has("qualityRequirement") && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          AI guessed
                        </span>
                      )}
                    </label>
                    <select
                      value={line.qualityRequirement}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          {
                            qualityRequirement: e.target
                              .value as QualityRequirement,
                          },
                          "qualityRequirement"
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="must_stay_frontier">
                        Must stay top-tier (frontier)
                      </option>
                      <option value="good_enough">Good enough is fine</option>
                      <option value="cheapest_that_works">
                        Cheapest that works
                      </option>
                    </select>
                  </div>

                  {/* Requests per month */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Requests per month</span>
                      {inferred.has("requestsPerMonth") && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          AI guessed
                        </span>
                      )}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={line.requestsPerMonth}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          { requestsPerMonth: Number(e.target.value) || 0 },
                          "requestsPerMonth"
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  {/* Avg input tokens */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Avg input tokens / req</span>
                      {inferred.has("avgInputTokens") && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          AI guessed
                        </span>
                      )}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={line.avgInputTokens}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          { avgInputTokens: Number(e.target.value) || 0 },
                          "avgInputTokens"
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  {/* Avg output tokens */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>Avg output tokens / req</span>
                      {inferred.has("avgOutputTokens") && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          AI guessed
                        </span>
                      )}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={line.avgOutputTokens}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          { avgOutputTokens: Number(e.target.value) || 0 },
                          "avgOutputTokens"
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  {/* Repeated prefix % & Batchable % */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                        <span>Repeated %</span>
                        {inferred.has("repeatedPrefixPct") && (
                          <span className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800">
                            AI
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={line.repeatedPrefixPct}
                        onChange={(e) =>
                          updateLine(
                            line.id,
                            {
                              repeatedPrefixPct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            },
                            "repeatedPrefixPct"
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                        <span>Wait 24h %</span>
                        {inferred.has("batchablePct") && (
                          <span className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800">
                            AI
                          </span>
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={line.batchablePct}
                        onChange={(e) =>
                          updateLine(
                            line.id,
                            {
                              batchablePct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            },
                            "batchablePct"
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleCalculate}
              className="rounded-xl bg-emerald-600 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
            >
              Calculate Savings
            </button>
          </div>
        </section>

        {/* Deterministic Cost Preview (expanded into full Results Dashboard on Day 3) */}
        {report && (
          <section
            aria-label="Cost breakdown preview"
            className="mt-8 rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Current monthly spend
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatMoney(report.totals.currentMonthlyCost)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Optimized monthly spend
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {formatMoney(report.totals.optimizedMonthlyCost)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Annual savings
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {formatMoney(report.totals.annualSavings)} (
                  {report.totals.savingsPct}%)
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-600">{report.efficiencyNote}</p>
          </section>
        )}
      </main>
    </div>
  );
}
