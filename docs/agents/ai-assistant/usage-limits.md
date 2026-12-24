# AI usage accounting, limits and the AI switch

Applies to: `backend/src/modules/ai-assistant/llm/ai-usage.service.ts`, `backend/src/modules/ai-assistant/llm/ai-usage-rules.ts`, `backend/src/modules/ai-assistant/llm/llm-meter.ts`, `backend/src/modules/ai-assistant/company-ai/**`, `backend/src/modules/ai-assistant/ai-assistant.controller.ts`, `frontend/src/components/company-ai/**`, `frontend/src/pages/company-detail/CompanyAiCard.tsx`, `frontend/src/pages/platform/PlatformAiPage.tsx`
Guard specs: `backend/src/modules/ai-assistant/llm/ai-usage-rules.spec.ts`, `backend/src/modules/ai-assistant/company-ai/company-ai-rules.spec.ts`
Last verified: 2026-12-07

Why three tiers and why the «staff total» limit was dropped:
[ADR 0005](../../decisions/0005-ai-assistant.md#ai-limits-are-three-tiers-the-company-wide-staff-total-was-removed).
Providers and prices: [`providers-keys-pricing.md`](providers-keys-pricing.md).

## Accounting

- One question = ALL calls (plan, drill-down, action, answer), measured by `withLlmMeter`
  (AsyncLocalStorage). `LlmClient` records after every call itself. **Route every new model
  call through `LlmClient`**, otherwise usage is hidden.
- Counts live in `ai_usage_days` (employee x Tashkent day, atomic upsert; logic is pure in
  `llm/ai-usage-rules.ts`). The journal `ai_assistant_logs` is purged after
  `platform_settings.ai_assistant_log_retention_days` (default 7, platform setting,
  0 = never purged); the monthly $ reads the whole month from `ai_usage_days`.
- The unit is the QUESTION; $ is insurance. The check runs only for a question that goes to
  the model (a cache hit is free). The super admin is not limited. Over the limit: HTTP 429
  with `code: AI_LIMIT`.
- Side spend is metered with `questions = 0` (money, not a question):
  - weekly brief and the wash line brief (`SystemTextService`): `recordSystem`, `user_id` = `AI_SYSTEM_USER_ID`; in a month with the budget
    spent the brief does not call the model (`budgetExhausted`);
  - voice (Gemini STT) and the plan calls of a failed answer: `recordSide`;
  - live voice talk: `recordTalk`, the only model traffic that does not pass `LlmClient` (audio goes
    browser ↔ Google) — [`voice-talk.md`](voice-talk.md);
  - search (embedding): the API returns no tokens, so it is an estimate
    (`estimateEmbedTokens`, 3 characters ≈ 1 token), counted SEPARATELY (`embedTokens`) with
    the `gemini-embedding-001` price (Gemini family). The shared knowledge-base index
    (`meter: false`) belongs to the platform and is not written to a company.
- **Who pays follows the key.** Cleanet key: usage hits the company monthly budget (limit).
  Own key: the company pays the provider, the account only displays. Usage is stored per KEY
  SOURCE (`ai_usage_days.key_source`, migration `1793280000000`; every `record*` takes
  `keySource` from `LlmConfig.keySource`). Monthly $, the 80/100% notice, the owner's share
  and the super admin «AI nazorat» count only `platform`.

## Limits: three tiers

Agreed with the owner 2026-11-12; own-key behaviour agreed 2026-11-13.

1. **Platform (super admin):** daily maximum per person for EVERYONE incl. the owner
   (`ai_daily_user_limit`; for a model with unknown price only this remains), and monthly $
   (`ai_monthly_company_usd`; per company `companies.ai_monthly_usd`). On an OWN KEY neither
   the platform daily maximum nor the per-company one applies (`personCeilingFor` in
   `company-ai-rules.ts`): the company pays, the owner limits questions by position.
2. When the monthly $ is spent, only STAFF stop; the owner keeps working.
3. **Per-role daily limit** set by the owner (`companies.ai_role_limits`,
   «Sozlamalar → AI yordamchi», `GET|PUT /company-ai/limits`). Defaults: manager 30,
   operator/cashier 15, washer, packager, on-site washer and driver 5 (source:
   `DEFAULT_AI_ROLE_LIMITS`). 0 = no AI for that role; never above the platform maximum.
   The card shows washer + packager as one «Tsex xodimi» row writing both keys
   (`roleLimitRows`, owner 2026-12-21); if they were saved differently, two rows stay and each
   is saved with its own value.
   0 in the platform numbers = unlimited.
- **Commands outlive the limit (2026-12-22):** when the daily questions or the monthly $ are spent,
  money and order commands still work, by rules only (`worksWithoutModel`); an operator used to be
  stopped halfway through opening an order. A role limit of 0 still blocks everything. Template
  answers (cards, clarifying questions) are not counted as questions — one order dialog used to eat
  4–5 of the 15; the tokens they spend still go to the monthly $ (`recordSide`).
- The «Xodimlar korxona bo'yicha kunlik jami» limit was REMOVED 2026-11-13 (migration
  `1793250000000`): money is held by monthly $, one person by the daily maximum.
- The owner sees usage (`GET /ai/assistant/usage/company`, share and question counts, not $)
  and gets notices at 80% and 100% (`ai_budget_warning` / `ai_budget_exhausted`, topic
  `subscription`, once a month). Changing role limits goes to the audit log
  (`note: 'ai_role_limits'`).
- **The employee sees their own limit** (`AiUsageService.quota` — the check and the screen use
  this one calculation; `GET /ai/assistant/usage/me`). Near the end (last 20% or 3) the chat
  says «Bugun yana N ta savol qoldi»; when spent, the reason appears above the input and
  send, ↻ and edit are disabled.
- The `AI_LIMIT` response carries `reason`, `limit`, `used`, `scope`, `isOwner`
  (`personDailyScope`: `role` — set by the owner, «rahbaringizga ayting»; `platform` — the
  tariff: employee sees «ertaga», owner sees «Cleanet bilan bog'laning»). The text is in four
  locales (`assistant.limit.*`, `limitMessageKey` in `components/ai/AssistantErrorNotice.tsx`).
  A stream error passes the same fields.
- **«To'xtatish» stops on the server too** (`ask/stream` → `res.on('close')` → `runToolLoop`
  `signal`): the next model step is not opened and the question is NOT counted
  (`recordSide`; money goes to the month).

## Per-company settings and the AI switch

- Per company (`CompanyAiCard`): monthly amount (`companies.ai_monthly_usd`) and daily
  maximum per person (`companies.ai_daily_user_limit`, `CompanyAiControl.dailyUser` →
  `AiUsageService.dailyUserFor`). Empty = the platform value; 0 = unlimited.
- **The monthly $ and the daily maximum per person can come from the plan (2026-12-05):**
  company → plan (`company_plans.ai_monthly_usd`, `ai_daily_user_limit`) → platform, resolved once in
  `CompanyAiSettingsService.control` (`inheritLimit`), so the check, the 80/100% notices, the owner's
  share, the role-limit ceiling and «AI nazorat» read one number. Rule: [platform rules](../platform.md) «Plan limits».
- New company AI state: `platform_settings.ai_enabled_for_new` (default on; does not touch
  existing companies; `CompaniesService.create`).
- **AI switch:** `companies.ai_enabled` (entity field `aiEnabled`), super admin only
  (company page → Obuna, `CompanyAiCard`; so AI can become a paid add-on). Off →
  `resolveLlmConfig` throws `AI_DISABLED` (403, mapped in `http-exception.filter.ts`), which
  beats an own key. Chat and voice are refused; the button (`useAiEnabled`, only an explicit
  `false`), «AI'dan so'rash» and page help are hidden; the weekly brief uses the template.
  «Tahlil» and the morning message (no model) keep working.
- **Subscription closes the model too (2026-12-04):** an expired, suspended or archived company
  gets `AiDisabledException('subscription')` from `resolveLlmConfig` (same `AI_DISABLED` code), so
  the customer bot, Instagram and the weekly brief fall back to templates. Rule and reasons:
  [platform rules](../platform.md) («Customer channels obey the subscription too»).

## Own key failure

- `LlmProviderError.reason` is `auth` / `quota` / `model` / `other` — classified by TYPE,
  never by message text (`llm/llm-errors.ts`).
- The employee gets the generic «rahbaringizga ayting»; the owner gets the exact reason
  (`ownKeyFailure`, response `code: AI_OWN_KEY_FAILED`) and a notification `ai_own_key_failed`
  (once a day per reason; none for `other`; also when the weekly brief fails).
- Before saving a key the owner can press «Kalitni sinab ko'rish»
  (`POST /company-ai/settings/test` — the key in the form; written to no account).

## Cleanet key failure

- When the PLATFORM key is rejected (`auth` / `quota` / `model`; never `other` — network and 5xx
  pass), `LlmClient` emits `AI_PLATFORM_KEY_FAILED_EVENT`; `AiUsageService.onPlatformKeyFailed`
  notifies the super admins (`ai_platform_key_failed`, text `platformKeyFailureText`, link
  «Sozlamalar → AI»), once a day per provider × reason (Gemini free tier returns 429 every
  minute). Why (2026-12-07 audit): every channel — staff chat, customer bot, Instagram, weekly
  brief — goes through `LlmClient`, so one dead key silently stopped AI in every company and
  the only person who can fix it never knew. Rejected: catching it in each caller — four paths,
  one would be forgotten. Own-key failures stay with the company owner (above).
- The `quota` text does not claim AI is down for good: Gemini tries every model and only then
  throws `quota`, but a free-tier per-minute 429 lands there too. DeepInfra 404 (wrong model
  name) is `model` since 2026-12-07; before, it was a generic 503 and no one was told.

## Company page and platform screens

- «Sozlamalar → AI yordamchi» (company) is ONE form with `UnsavedChangesBar` at the bottom
  (role limits and key together).
- Super admin results: menu «AI nazorat» (`/platform/ai`, `PlatformAiPage`,
  `GET /ai/assistant/usage?month=`, controller `usageByMonth(@Query('month'))`).
  Each company row is split by channel (`AiUsageRow.channels`, 2026-12-07): `staff` (chat,
  voice), `bot` (customer bot + Instagram, `AI_CUSTOMER_BOT_USER_ID`), `system` (weekly brief,
  `AI_SYSTEM_USER_ID`, no questions); the channel sums equal the row total. Why: one number
  per company hid that customer-facing AI can cost more than the staff chat. Settings: see
  [`providers-keys-pricing.md`](providers-keys-pricing.md).
