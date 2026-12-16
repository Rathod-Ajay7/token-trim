import { NextRequest, NextResponse } from "next/server";
import {
  INTAKE_SYSTEM_PROMPT,
  MAX_INTAKE_CHARS,
  normalizeAndValidateIntake,
} from "@/lib/intakeSchema";
import {
  canSpendDailyLlmBudget,
  checkIpRateLimit,
  ESTIMATED_MAX_CALL_COST_USD,
  recordDailyLlmSpend,
} from "@/lib/rateLimit";

const LLM_TIMEOUT_MS = 10_000;

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  return req.headers.get("x-real-ip") ?? "local";
}

function extractJsonObject(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

async function callConfiguredLlm(
  description: string,
  signal: AbortSignal
): Promise<{ rawJson: unknown; estimatedCostUsd: number } | null> {
  const openAiKey = process.env.OPENAI_API_KEY;
  if (openAiKey) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_INTAKE_MODEL ?? "gpt-4o-mini",
        temperature: 0,
        max_tokens: 700,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: INTAKE_SYSTEM_PROMPT },
          { role: "user", content: description },
        ],
      }),
      signal,
    });
    if (!res.ok) {
      throw new Error(`OpenAI HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? "";
    return { rawJson: extractJsonObject(content), estimatedCostUsd: 0.002 };
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    const model = process.env.GEMINI_INTAKE_MODEL ?? "gemini-2.5-flash";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: `${INTAKE_SYSTEM_PROMPT}\n\nUser workload:\n${description}` },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 700,
            responseMimeType: "application/json",
          },
        }),
        signal,
      }
    );
    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return { rawJson: extractJsonObject(content), estimatedCostUsd: 0.001 };
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_INTAKE_MODEL ?? "claude-3-5-haiku-latest",
        max_tokens: 700,
        temperature: 0,
        system: INTAKE_SYSTEM_PROMPT,
        messages: [{ role: "user", content: description }],
      }),
      signal,
    });
    if (!res.ok) {
      throw new Error(`Anthropic HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ text?: string }>;
    };
    const content = data.content?.[0]?.text ?? "";
    return { rawJson: extractJsonObject(content), estimatedCostUsd: 0.002 };
  }

  return null;
}

export async function POST(req: NextRequest) {
  let body: { description?: string; aiEnabled?: boolean };
  try {
    body = (await req.json()) as { description?: string; aiEnabled?: boolean };
  } catch {
    return NextResponse.json(
      {
        fallback: true,
        message: "Could not read your request. Please fill in the manual form below.",
      },
      { status: 400 }
    );
  }

  if (body.aiEnabled === false) {
    return NextResponse.json({
      fallback: true,
      message: "AI helper is turned off. Please enter your workload in the form below.",
    });
  }

  const description = (body.description ?? "").trim();
  if (description.length < 10) {
    return NextResponse.json(
      {
        fallback: true,
        message: "Please write at least a short sentence describing your workload, or use the manual form below.",
      },
      { status: 400 }
    );
  }

  if (description.length > MAX_INTAKE_CHARS) {
    return NextResponse.json(
      {
        fallback: true,
        message: `Description is too long (limit is ${MAX_INTAKE_CHARS} characters). Please shorten it or use the manual form.`,
      },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const rate = checkIpRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        fallback: true,
        message: "Too many AI requests from your connection right now. Please use the manual form below.",
      },
      { status: 429 }
    );
  }

  if (!canSpendDailyLlmBudget(ESTIMATED_MAX_CALL_COST_USD)) {
    return NextResponse.json(
      {
        fallback: true,
        message: "Today's free AI helper budget ($5/day cap) has been reached. You can still use the full calculator manually below.",
      },
      { status: 429 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

  try {
    const llmResult = await callConfiguredLlm(description, controller.signal);
    if (!llmResult) {
      return NextResponse.json({
        fallback: true,
        message: "AI intake is not configured on this server yet. Please fill out the manual form below.",
      });
    }

    recordDailyLlmSpend(llmResult.estimatedCostUsd);
    const validated = normalizeAndValidateIntake(llmResult.rawJson);

    if (!validated.ok) {
      return NextResponse.json({
        fallback: true,
        message: "The AI returned an unexpected format. Please enter your numbers in the manual form below.",
      });
    }

    return NextResponse.json({
      fallback: false,
      lines: validated.lines,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return NextResponse.json({
      fallback: true,
      message: isTimeout
        ? "The AI helper took too long to respond. Please use the manual form below."
        : "The AI helper ran into an error. Please use the manual form below.",
    });
  } finally {
    clearTimeout(timeout);
  }
}
