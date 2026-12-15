# Pricing Sources

All prices below are per **1,000,000 (1M) tokens** in USD, verified on **2026-12-15** against official provider pricing pages and documentation. These exact rates drive the deterministic cost engine in `src/lib/pricing.ts`.

---

## OpenAI
- `gpt-6.3-astra` (GPT-6.3 Astra): input $8.00 / output $40.00 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Prompt caching (`gpt-6.3-astra`): write $10.00 (30m) / read $0.40 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Batch API (`gpt-6.3-astra`): 50% discount ($4.00 input / $20.00 output / $0.20 cached read per 1M tokens) — https://openai.com/api/pricing — checked 2026-12-15
- `gpt-6.2-sol` (GPT-6.2 Sol): input $2.00 / output $10.00 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Prompt caching (`gpt-6.2-sol`): write $2.50 (30m) / read $0.10 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Batch API (`gpt-6.2-sol`): 50% discount ($1.00 input / $5.00 output per 1M tokens) — https://openai.com/api/pricing — checked 2026-12-15
- `gpt-6-luna` (GPT-6 Luna): input $0.10 / output $0.50 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Prompt caching (`gpt-6-luna`): write $0.125 (30m) / read $0.01 per 1M tokens — https://openai.com/api/pricing — checked 2026-12-15
- Batch API (`gpt-6-luna`): 50% discount ($0.05 input / $0.25 output per 1M tokens) — https://openai.com/api/pricing — checked 2026-12-15

---

## Anthropic
- `claude-fable-5-2` (Claude Fable 5.2): input $8.00 / output $40.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Prompt caching (`claude-fable-5-2`): write $10.00 (5m) / read $0.20 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Batch API (`claude-fable-5-2`): 50% discount ($4.00 input / $20.00 output per 1M tokens, stacks with caching) — https://www.anthropic.com/pricing — checked 2026-12-15
- `claude-sonnet-5-5` (Claude Sonnet 5.5): input $2.00 / output $10.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Prompt caching (`claude-sonnet-5-5`): write $2.50 (5m) / read $0.10 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Batch API (`claude-sonnet-5-5`): 50% discount ($1.00 input / $5.00 output per 1M tokens) — https://www.anthropic.com/pricing — checked 2026-12-15
- `claude-haiku-5-5` (Claude Haiku 5.5, <=100k context): input $0.10 / output $0.50 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Prompt caching (`claude-haiku-5-5`): write $0.125 (5m) / read $0.01 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-15
- Batch API (`claude-haiku-5-5`): 50% discount ($0.05 input / $0.25 output per 1M tokens) — https://www.anthropic.com/pricing — checked 2026-12-15

---

## Google (Gemini)
- `gemini-4-carbon` (Gemini 4 Carbon): input $4.00 / output $20.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Prompt caching (`gemini-4-carbon`, implicit 95% read discount): write $4.00 (no write surcharge) / read $0.20 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Batch API (`gemini-4-carbon`): 50% discount ($2.00 input / $10.00 output per 1M tokens) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- `gemini-4-hydrogen` (Gemini 4 Hydrogen): input $1.50 / output $7.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Prompt caching (`gemini-4-hydrogen`, implicit 95% read discount): write $1.50 / read $0.075 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Batch API (`gemini-4-hydrogen`): 50% discount ($0.75 input / $3.75 output per 1M tokens) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- `gemini-3.5-flash-lite` (Gemini 3.5 Flash-Lite): input $0.25 / output $1.50 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Prompt caching (`gemini-3.5-flash-lite`, 90% read discount): write $0.25 / read $0.025 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15
- Batch API (`gemini-3.5-flash-lite`): 50% discount ($0.125 input / $0.75 output per 1M tokens) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-15

---

## Mistral
- `mistral-large-4` (Mistral Large 4): input $1.36 / output $4.18 per 1M tokens — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- Prompt caching (`mistral-large-4`): write $1.36 / read $0.14 per 1M tokens — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- Batch API (`mistral-large-4`): 50% discount ($0.68 input / $2.09 output per 1M tokens) — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- `mistral-large-3` (Mistral Large 3): input $0.50 / output $1.50 per 1M tokens — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- Prompt caching (`mistral-large-3`): write $0.50 / read $0.05 per 1M tokens — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- Batch API (`mistral-large-3`): 50% discount ($0.25 input / $0.75 output per 1M tokens) — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- `mistral-small-4` (Mistral Small 4): input $0.15 / output $0.60 per 1M tokens — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- Prompt caching (`mistral-small-4`): write $0.15 / read $0.015 per 1M tokens — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15
- Batch API (`mistral-small-4`): 50% discount ($0.075 input / $0.30 output per 1M tokens) — https://docs.mistral.ai/deployment/laplateforme/pricing/ — checked 2026-12-15

---

## DeepSeek
- `deepseek-v4-pro` (DeepSeek-V4 Pro, standard peak): input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- Prompt caching (`deepseek-v4-pro`, automatic context cache): write $1.32 / read $0.044 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- Off-peak scheduling (`deepseek-v4-pro`, 50% off-peak discount outside 01:00–04:00 & 06:00–10:00 UTC M–F): input $0.66 / output $1.98 / cache hit $0.022 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- `deepseek-flash` (DeepSeek-V4.1 Flash, standard peak): input $0.30 / output $1.20 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- Prompt caching (`deepseek-flash`, automatic context cache): write $0.30 / read $0.006 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- `deepseek-flash-offpeak` (DeepSeek-V4.1 Flash, off-peak async window): input $0.15 / output $0.60 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15
- Prompt caching (`deepseek-flash-offpeak`): write $0.15 / read $0.003 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-15

---

## Groq (Hosted Open-Weight Models)
- `llama-3.3-70b-versatile` (Meta Llama 3.3 70B Versatile): input $0.59 / output $0.79 per 1M tokens — https://console.groq.com/docs/supported-models — checked 2026-12-15
- Prompt caching (`llama-3.3-70b-versatile`): not available on Groq LPU tier (standard input rate applies) — https://console.groq.com/docs/supported-models — checked 2026-12-15
- Batch API (`llama-3.3-70b-versatile`): 50% discount ($0.295 input / $0.395 output per 1M tokens) — https://console.groq.com/docs/batch — checked 2026-12-15
- `llama-4-scout-17b-16e` (Meta Llama 4 Scout 17B-16E): input $0.11 / output $0.34 per 1M tokens — https://console.groq.com/docs/supported-models — checked 2026-12-15
- Prompt caching (`llama-4-scout-17b-16e`): not available on Groq LPU tier — https://console.groq.com/docs/supported-models — checked 2026-12-15
- Batch API (`llama-4-scout-17b-16e`): 50% discount ($0.055 input / $0.17 output per 1M tokens) — https://console.groq.com/docs/batch — checked 2026-12-15
- `llama-3.1-8b-instant` (Meta Llama 3.1 8B Instant): input $0.05 / output $0.08 per 1M tokens — https://console.groq.com/docs/supported-models — checked 2026-12-15
- Prompt caching (`llama-3.1-8b-instant`): not available on Groq LPU tier — https://console.groq.com/docs/supported-models — checked 2026-12-15
- Batch API (`llama-3.1-8b-instant`): 50% discount ($0.025 input / $0.04 output per 1M tokens) — https://console.groq.com/docs/batch — checked 2026-12-15

---

## Together AI (Hosted Open-Weight Models)
- `meta-llama/Llama-3.3-70B-Instruct-Turbo` (Llama 3.3 70B Instruct): input $1.04 / output $1.04 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-15
- `Qwen/Qwen3.8-Flash` (Qwen 3.8 Flash): input $0.15 / output $0.47 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-15
- `meta-llama/Llama-3.2-3B-Instruct-Turbo` (Llama 3.2 3B Instruct): input $0.06 / output $0.06 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-15
- Batch API (Together AI eligible serverless models): 50% discount off standard serverless rates — https://www.together.ai/pricing — checked 2026-12-15
