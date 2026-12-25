# AI providers, tasks, keys and pricing

Applies to: `backend/src/modules/ai-assistant/llm/**`, `backend/src/modules/ai-assistant/embedding.client.ts`, `backend/src/modules/ai-assistant/gemini.client.ts`, `backend/src/modules/ai-assistant/azure-speech.client.ts`, `backend/src/modules/platform-settings/**`, `backend/src/common/utils/secret-box.util.ts`, `frontend/src/components/platform/PlatformAiTab.tsx`
Guard specs: `backend/src/modules/ai-assistant/llm/ai-tasks.spec.ts`, `backend/src/modules/ai-assistant/llm/json-schema.spec.ts`, `backend/src/modules/ai-assistant/llm/deepinfra-compat.spec.ts`, `backend/src/modules/ai-assistant/llm/ai-usage-rules.spec.ts`
Last verified: 2026-12-14

Why per-task providers and per-task pricing:
[ADR 0005](../../decisions/0005-ai-assistant.md#ai-tasks-chat-search-voice-each-have-their-own-provider-no-silent-fallback).
Limits and usage accounting live in [`usage-limits.md`](usage-limits.md).

## Provider selection

- Chat providers: Gemini, Claude, DeepInfra. The super admin picks one
  (`platform_settings.llm_provider`, screen «Platforma → AI yordamchi»); a company's own
  key (BYOK) comes from the same three. Azure Speech is **not** a chat LLM — only
  STT/TTS (`SideTaskProvider`).
- **Assistant code does not know the provider.** Text and JSON go only through `LlmClient`
  (`llm/llm.client.ts`); the config comes from `PlatformSettingsService.getLlmConfig()`
  or from the company's own key. One request keeps plan, action and answer on one provider.
- DeepInfra is OpenAI-compatible (`DeepInfraClient`). The model name is free text
  (`deepseek-ai/DeepSeek-V4-Flash`, `Qwen/…`), so switching to Qwen changes no code.
  Whether those exact names are current is not verified — treat as examples.
- A selected provider with no key does NOT fall back silently to another — the result is
  «sozlanmagan».
- **One JSON schema** (Gemini `OBJECT/STRING` style); `toJsonSchema` (`llm/json-schema.ts`)
  converts it for Claude and DeepInfra. Every result returns `usage` (tokens) — limits and
  price are computed from it.

## AI tasks: chat, search, speech (STT), tts

Exception since 2026-12-24: live voice talk (`TALK_MODEL`) uses the Gemini key directly
(`LlmConfig.talk`) and its price is in code (`talk-rules.ts`), because audio and text tokens have four
different prices and one input/output pair cannot express them — [`voice-talk.md`](voice-talk.md).

Each task has its own provider (`llm/ai-tasks.ts`; agreed with the owner 2026-11-13;
pattern: Dify «Default Models», Open WebUI Audio/Documents).

- Not every provider can do every task: Claude has no embedding and no audio; DeepInfra
  Whisper accepts only mp3/wav (the browser records webm) — DeepInfra stays off for
  speech. Speech (STT): Gemini **or** Azure. TTS: Azure **or** Gemini (button, not
  auto-play; Azure — Madina/Sardor, Gemini — Kore/Puck/… voice pick). Before this,
  «qidiruv va ovoz — doim Gemini kaliti» was a hidden rule; it is now a per-task
  setting. Gemini TTS added 2026-12-14 (`GeminiClient.speak`, `generateContent` +
  `responseModalities: ["AUDIO"]`, PCM→WAV); Azure stays the default because its
  Uzbek voices (Madina/Sardor) are native, Gemini voices are generic.
- `LlmConfig.embed` / `speech` / `tts` are `AiEngine | null`. Platform settings:
  `ai_embed_*`, `ai_speech_*`, `ai_tts_*`, plus `azure_speech_api_key` /
  `azure_speech_region`, edited in «AI ishlari». The server rejects a provider that
  cannot do the task (`checkedChoice`).
- A company with its own key uses ITS OWN keys (`ownEngine`): chat provider if capable,
  then Gemini, Azure, DeepInfra. No key → task OFF (search → word match; STT/TTS off).
  Never a silent switch to the Cleanet key.
- Search is `EmbeddingClient` (Gemini or DeepInfra). DeepInfra search was written from
  docs and never tested live (no local key); this note may be outdated.
- STT: `GeminiClient.transcribeAudio` or `AzureSpeechClient.transcribe` (REST Fast
  Transcription, webm OK) via `llm.speech`. TTS: `AzureSpeechClient.speak` (mp3) or
  `GeminiClient.speak` (WAV) → `POST /ai/assistant/speak`; UI «Tinglash»
  (`AssistantMessageFooter`).
  The voice pick lives in «Sozlamalar → AI yordamchi» (`CompanyAiSettingsTab` →
  `VoicePickCard`, saved per device — `modules/ai-assistant/tts-voice.ts`);
  decided 2026-12-14: a Select under every answer broke the UI.
- Azure usage metering: STT `inputTokens` ≈ audio duration ms; TTS `inputTokens` ≈
  character count — admin sets `$ / 1M` of those units (`ai_speech_price_*`,
  `ai_tts_price_input_per_m`).
- **Search cool-down is per KEY** (`knowledge-retriever.service.ts` → `keyOfEngine`).

## Keys

- Keys are ENCRYPTED in the database (`common/utils/secret-box.util.ts`; secret
  `AI_KEYS_SECRET` or `JWT_SECRET`). Old plain values still read and are encrypted on the
  next save. If the secret changes, keys must be re-entered.
- Key/provider/model changes go to the audit log (`note: 'ai_key_settings'`) — neither the
  key nor its last 4 characters are written.

## Pricing

- Claude: official table (`llm/llm-pricing.ts`). Gemini: DELIBERATELY not hard-coded
  (sources conflict); the super admin enters it. A model without a price disables the
  monthly $ limit and the UI says so.
- **Price is bound to the TASK** (`priceFor(task, model, prices)`):
  `ai_price_*_per_m` — chat-provider models (empty → official Claude/DeepInfra table);
  `ai_embed_price_input_per_m` — search model; `ai_speech_price_*_per_m` — voice model.
  Empty search/voice price and the model is on the same provider as chat → the chat price
  (an estimate), else unpriced. A price of another task is never taken (before, one price
  hit every model and voice was billed at Claude's price).
- Changing the provider does NOT carry the chat price to the new model
  (`pricesAfterProviderChange`): leaving Gemini while voice stays on Gemini moves the price
  to voice.
- «AI nazorat» recalculation touches only unpriced (0 $) rows, estimated with the main
  model price.
- **Provider cache is priced separately** (`LlmUsage.cachedInputTokens` /
  `cacheWriteTokens`, `estimateCostUsd`): repeated text (instructions, rules) read from
  cache is cheap. Claude uses the official ratio (read 0.1x, 5-minute write 1.25x,
  `withClaudeCache`). Gemini (`cachedContentTokenCount`) and DeepInfra
  (`prompt_tokens_details.cached_tokens`) use the super admin's «Keshdan o'qish narxi»
  (`ai_price_cached_input_per_m`, chat only); empty → plain input price (so usage is never
  under-reported). This is NOT our 15-minute ANSWER cache — that one never reaches the
  model and is free.

## Platform AI settings screen

«Sozlamalar → AI» (`PlatformAiTab`) is ONE form with `UnsavedChangesBar` at the bottom.
The order is fixed: Keys (each provider in its own frame: what it can do, where to get the
key) → AI tasks (each task in its own frame: labelled provider, model and PRICE on one
line, an explanation of the outcome below; the picker is `AiTaskChoice`) → Limits (two
numbers, each with WHY it exists) → Journal.

- Do not remove the explanatory hints: the owner rejected an earlier cut («yaxshi
  tushuntirgan joylarni ham olib tashlabsan»). A hint sits under its own field, not in a
  long general text.
- Send only CHANGED fields: when the provider changes the server moves the price, and a
  stale price must not overwrite it.
- Settings live in «Sozlamalar → AI» (connection + limits in one tab); results live in the
  separate menu «AI nazorat» — see [`usage-limits.md`](usage-limits.md).
- Journal retention: see [`usage-limits.md`](usage-limits.md).
- Empty provider balance (2026-12-25): DeepInfra 402 and Claude «credit balance» are `emptyBalanceError()` — reason `quota`,
  code `balance`. The super admin gets a separate message (own reminder key, so an earlier minute-limit notice that day does
  not swallow it); staff see a plain text without provider details. Card commands work without the model.
