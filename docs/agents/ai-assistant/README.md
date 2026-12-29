# AI assistant — index, overview, knowledge sync

Applies to: `backend/src/modules/ai-assistant/**`, `backend/src/modules/ai-assistant/knowledge/**`, `backend/src/modules/ai-assistant/tools/assistant-nav-links.ts`, `backend/src/modules/ai-assistant/company-rules-retriever.service.ts`, `frontend/src/modules/ai-assistant/**`, `frontend/src/components/ai/**`, `frontend/src/lib/role-access.ts`
Guard specs: `backend/src/modules/ai-assistant/knowledge/knowledge-sync.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-pages-sync.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-nav-links.spec.ts`
Last verified: 2026-11-30

The AI assistant (AI yordamchi, `backend/src/modules/ai-assistant`) is the in-app
assistant that explains the system to staff, answers data questions with tools,
analyses the business (Insights page, Tahlil) and proposes actions the user confirms.
Decisions and rejected alternatives: [`docs/decisions/0005-ai-assistant.md`](../../decisions/0005-ai-assistant.md).
Money actions exist since 2026-12-07, off by default per company — rules in
[`actions-alerts.md`](actions-alerts.md) «Money actions».

## Which file to read

| File | Read when |
|---|---|
| `providers-keys-pricing.md` | New provider/model/price, embedding or voice, key storage, platform AI tab |
| `voice-talk.md` | Live voice talk («Suhbat»): Gemini Live, minutes, cost, floating bar |
| `usage-limits.md` | Limits, usage accounting, $ budget, AI switch, own-key failure, `AI_LIMIT` UI |
| `analytics-insights.md` | Daily stats, findings lifecycle, forecast, anomaly, weekly brief, morning message, Insights page |
| `health-checks.md` | New or changed `business_health` check, thresholds, finding text |
| `tool-calling.md` | New tool, prompt/model change, question-type detection, eval, drill-down |
| `chat-answers-and-ui.md` | Tables, charts, OpenUI block, streaming, threads, error notices, `/assistant` page |
| `actions-alerts.md` | New AI action, moving an order's time, watches, metric watches |
| `any-wording.md` | The assistant says «qila olmayman»; a new action's kind for the model |
| `after-the-card.md` | What happens after «Bajarish»: result message, memory of done work, corrections |
| `role-help.md` | Help for a driver, washer, operator…: problem report to the office, phone numbers, suggestion buttons |
| `reminders-reports.md` | Repeating reminders, reports by schedule, reminder for a colleague, «Eslatmalar» list |

Short path-scoped reminder that Claude Code loads on its own: `.claude/rules/ai-knowledge.md`.
Codex does not load it — read it when you touch enums, routes or sidebar items.

## Overview of one question

1. Client posts `POST /ai/assistant/ask` or `POST /ai/assistant/ask/stream`
   (SSE) with history and the `pages` menu vocabulary.
2. `resolveLlmConfig` picks the engine (platform key or company own key) or throws
   `AI_DISABLED`; `AiUsageService` checks limits (`AI_LIMIT`, 429).
3. Knowledge retrieval (hybrid: semantic embedding + lexical), then the tool loop
   (`runToolLoop`), drill-down, optional action proposal.
4. Answer, charts, `ui` block, `suggestions`, links go back; usage is metered.

Retrieval is hybrid (semantic Gemini embedding + lexical). Default model
`gemini-3.6-flash` (`platform-settings.service.ts`); the claim «flash beats flash-lite»
is a subjective old note — do not rely on it.

## Knowledge sync (code ↔ knowledge base)

The assistant explains the system to staff, so its knowledge must follow the code.
Short rules live in `.claude/rules/ai-knowledge.md`; do not copy them here.
Mechanics the rule file does not carry:

- **Facts come from code.** `knowledge/system-facts.ts` builds status/role/payment/
  expense/unit/rewash/cancel code lists with `Object.values(...)` over `common/enums`
  and adds them to every request (`SYSTEM_FACT_GROUPS`). Never hand-write this block.
  A new enum category goes into `SYSTEM_FACT_GROUPS` with `Object.values(...)`.
- **Explanations are manual** (`knowledge/index.ts` → `KNOWLEDGE_SECTIONS`) because the
  Uzbek text does not exist in code. `knowledge-sync.spec.ts` fails red and names the
  exact missing code or route (`npm run test:knowledge`).
- A new configurable action also needs its «who can do it» text there — see
  [permissions-and-rules.md](../permissions-and-rules.md).
- **Only the relevant part of a section goes into the prompt** (`knowledge/focus.ts`, 2026-12-22):
  `menus-pages` alone is longer than the whole budget (`MAX_CHARS`), so page texts either pushed
  everything else out or never arrived, and the model invented «how to open a promotion».
  `focusContent` keeps the sentences that match the question (rare words weigh more) or the open
  page, up to `SECTION_FOCUS_CHARS`. Rejected: a bigger budget — several times the tokens on every
  question. A section with its own howto (`marketing-sms`) still beats a long page line: the
  semantic vector of a very long section says little.
- **Which guard runs where.** `npm run test:ai-sync` (the backend `prebuild`) matches only
  `*-sync.spec.ts` inside `backend/src/modules/ai-assistant/`: `knowledge-sync.spec.ts` and
  `assistant-pages-sync.spec.ts`. `frontend/src/components/ai/rich-ui/rich-ui-sync.spec.ts`
  runs in frontend `npm test` / `npm run build`, NOT in backend prebuild.

### Page vocabulary ↔ routes

- **Single source of truth is the user's MENU** (`role-access.ts` → `getNavItems`). The
  client sends `pages: [{href, label}]` on every request
  (`frontend/src/modules/ai-assistant/nav-pages.ts`); the model uses only those names.
- **Route access ≠ present in the menu.** `/my-reports` opens but is in nobody's menu —
  the assistant must not name it and the frontend must not link it (it caused the
  «Mening hisobotim» bug).
- **The server does not trust the client.** `resolveAvailablePages(role, pages)`
  re-checks every path with `canOpenAssistantHref`, cleans the label, drops duplicates
  and external URLs. No list (old client, mobile) → fallback `PAGES`
  (`tools/assistant-nav-links.ts`; `PREFIX_TO_HREF` maps route prefixes).
- **Label equals the sidebar name** (`i18n/locales/*` → `nav.*`). The frontend turns a
  **bold** name in the answer into a link by menu match and shows the menu name, not what
  the model wrote (`components/ai/AssistantMessageBody.tsx`, `getAssistantNavPages`);
  matching works across all locales. No two equal labels inside one role — the link
  target would be ambiguous.
- **Do not mix two things:** `pagesForRole(role)` is the prompt vocabulary (all pages of
  the role); `collectAssistantLinks(...)` produces the «Ochish» buttons under the answer
  and only from the data source actually used (found order/customer, tool page). Never add
  guesses (current page, a keyword in the question) — an unmentioned button misleads.
- `assistant-pages-sync.spec.ts` compares fallback `PAGES` with the MENU (not with routes),
  both ways: no phantom page absent from the menu; every menu page is in the vocabulary.

### Company rulebook is the third knowledge layer

`company-rules-retriever.service.ts` stays separate from `KnowledgeRetrieverService`:
that one has a process-wide embedding cache fitted to a static corpus; mixing would leak
one company's rules into another's answer. Cache key is `companyId + rules_version`
(`rules_version` grows on every edit; stored on `company.entity.ts`). An answer whose prompt
contains rules is NOT cached (the 15-minute answer cache would show stale rules —
`assistant-answer-cache.service.ts`). Rules define working order, never permission: the
prompt says permission always comes from `action_permissions`. Why:
[ADR 0005](../../decisions/0005-ai-assistant.md#the-company-rulebook-is-a-separate-retriever-and-never-grants-permission).
Rulebook content rules: [permissions-and-rules.md](../permissions-and-rules.md).

## Conventions across this folder

- Every model call goes through `LlmClient`; a new call path that bypasses it hides usage
  ([`usage-limits.md`](usage-limits.md)).
- Findings, chat tools and notifications share one source (`business_day_stats`,
  `business_health`); chat and page must say the same number.
- A model never decides numbers, ids or permission; the server checks (`checkRichUi`,
  `executeEach`, `canOpenAssistantHref`).
- Money is shown to the owner and cashier only (`HEALTH_AREAS_BY_ROLE`, `canAccessFinance`);
  the manager never gets income or expense through the assistant.
