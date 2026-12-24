# 0005 — AI assistant, action permissions and internal rulebook: decision log

- Date: 2026-11-30 (decisions inside carry their own dates; moved from the old Uzbek domain docs)
- Status: accepted
- Decided by: project owner (agreed in the sessions named per section)

One log per domain; each `##` section is one decision. Rules stay in
`docs/agents/ai-assistant/` and `docs/agents/permissions-and-rules.md`; this file keeps the WHY and
the rejected variants. Unverified numbers are marked.

## AI limits are three tiers; the company-wide staff total was removed

### Context
Limits used to be 30/100 for everyone: too little for the owner, meaningless for a driver, and 4 active
employees could block the owner (2026-11-12). Usage on an own key filled the Cleanet account. A «staff
daily total per company» was a third number that only confused. «To'xtatish» used to finish the answer
and still count the question.

### Decision
Three tiers: platform (per-person daily maximum for everyone + monthly $), when monthly $ ends only STAFF
stop, and a per-role daily limit set by the owner. On an own key the platform daily maximum and the
per-company one do not apply (`personCeilingFor`; agreed 2026-11-13: the company pays, the owner limits
questions by position). Usage is stored per key source (`ai_usage_days.key_source`, migration
`1793280000000`); only `platform` counts toward the monthly $, the 80/100% notice and the owner share.
The staff-total limit was dropped (migration `1793250000000`, 2026-11-13). «To'xtatish» stops the server
and the question is not counted.

### Rejected alternatives
- One 30/100 limit for all — rejected, see above.
- One usage row regardless of key — a company that returned from an own key to the Cleanet key had own-key
  spend fill the Cleanet account and stop its employees.
- A «staff total per company» daily limit — the monthly $ holds money and the per-person maximum holds one
  person; a third number only confused.
- Counting a stopped question — the old behaviour (the answer was prepared to the end).

### Consequences
`AiUsageService.quota` serves both the check and the screen. Guards: `llm/ai-usage-rules.spec.ts`,
`company-ai/company-ai-rules.spec.ts`. Rules: `docs/agents/ai-assistant/usage-limits.md`.

## AI tasks (chat, search, voice) each have their own provider; no silent fallback

### Context
Earlier «search and voice always use the Gemini key» was a hidden rule in code. Not every provider can do
every task (Claude has no embedding/audio; DeepInfra Whisper accepts only mp3/wav while the browser records
webm). One company's invalid key once disabled search for everyone. Voice used to fall to the Cleanet key
with no limit. One price was applied to every model, so with Claude as the main provider voice was billed at
Claude's price.

### Decision
`llm/ai-tasks.ts`: each task has its own provider/model (pattern: Dify «Default Models», Open WebUI
Audio/Documents; agreed 2026-11-13). `LlmConfig.embed`/`speech` are `AiEngine | null`; a missing key turns
the task OFF — never a silent switch to another key. The search cool-down is per KEY (`keyOfEngine`). Price
is bound to the task (`priceFor`). Provider change does not carry the chat price to the new model
(`pricesAfterProviderChange`).

### Rejected alternatives
- Silent fall to another key — hides spend and ignores the company's choice.
- One price for all models — mis-billed voice.
- A global search cool-down — one bad key switched off search for all companies.

### Consequences
The platform AI tab keeps its explanatory hints and sends only CHANGED fields (the owner rejected an earlier
cut of hints: «yaxshi tushuntirgan joylarni ham olib tashlabsan»). Rules:
`docs/agents/ai-assistant/providers-keys-pricing.md`.

## Azure Speech for STT and TTS (REST); Gemini STT stays selectable

### Context
Staff need better Uzbek speech-to-text and optional read-aloud of answers. Azure supports `uz-UZ` STT
and Madina/Sardor TTS. The browser records webm (DeepInfra Whisper cannot). Adding the Speech SDK would
need a new dependency approval.

### Decision
2026-12-14 (owner): Azure Speech via REST only (`AzureSpeechClient`). STT providers: Gemini **or** Azure
(`AI_TASK_PROVIDERS.speech`). New side-task `tts` (Azure only). TTS is button-only (not auto-play) with
Madina/Sardor picker. Azure is not a chat `LlmProvider`. Keys: `azure_speech_api_key` + region
(platform and company BYOK).

### Rejected alternatives
- Azure as chat LLM provider — Speech is not a chat model.
- Speech SDK dependency — REST is enough; no new npm package.
- Auto-play TTS — owner chose button-only.
- Drop Gemini STT — keep both; admin chooses.

### Consequences
`POST /ai/assistant/speak`, `GET /ai/assistant/voice-options`, migration `1797900000000-AzureSpeech`.
Rules: `docs/agents/ai-assistant/providers-keys-pricing.md`.

## Live voice talk: Gemini Live is only the voice

### Context
The owner asked (2026-12-24) for a ChatGPT-like voice conversation in Uzbek. The existing voice parts are a
dictaphone: record, transcribe, send, press to listen.

### Decision
2026-12-24 (owner, after a localhost trial): `gemini-live-1` over WebRTC straight from the browser. It has one
tool, the existing assistant, so data, permissions and actions stay ours. Off by default, minutes per person
per company.

### Rejected alternatives
- OpenAI Realtime — Uzbek is not on its supported language list.
- Own chain (STT → assistant → TTS) — a clear pause before every answer, interruption built by hand; stays
  the fallback if Live quality disappoints.
- Azure Voice Live — has Madina/Sardor, but costs more and still needs its own model.
- LiveKit or Pipecat — they only carry the audio and need an extra server; reconsider for phone calls.
- Audio through our server — a real kill switch, but adds delay and a media service.
- `@google/genai` in the browser — one POST and one data channel do not justify a dependency.

### Consequences
`ai_talk_sessions`, `companies.ai_talk_minutes`, migration `1799000000000-AiTalk`, `ai/assistant/talk`.
Rules: `docs/agents/ai-assistant/voice-talk.md`.

## The model picks tools itself, and a data question must call a tool first

### Context
A separate JSON plan used to choose the tool: in the local journal 9 of 23 questions fell back to keyword
guessing, and the plan step alone took about 20 s. On 2026-11-15 an eval with DeepInfra (DeepSeek-V4-Flash)
showed the model INVENTING numbers without data («tushum 2 850 000», «Labo 24 km, Akmal haydagan» — no such
vehicle or employee); a prompt rule was not enough. The prompt rule «tool chaqirmang» for guide questions
was ignored (eval: «Kechish nima degani?» called `finance_summary`). DeepSeek wrote suggested questions as
unmarked `[[…]]` lines in 36 of 101 answers (unverified recount).

### Decision
Provider function calling (agreed 2026-11-14) with a pure loop `runToolLoop`. A data question forces a tool in
the first step (`needsLiveData`, `requireToolFirst`); a guide question gets NO tool (`maxRounds: 0`). The
eval pass rate went from 83% to 98% after forcing (a figure from the old doc; unverified). Internal codes in an
answer are humanized (`humanizeCodes`); unmarked suggestion lines are split (`splitBracketLines`).

### Rejected alternatives
- Separate JSON plan as the main path — slow and fragile (above); kept only for action questions and as a
  fallback (`answerWithPlan`).
- A prompt-only rule — the model ignored it.

### Consequences
`npm run ai:eval` is the regression check (real model; costs money). Rules:
`docs/agents/ai-assistant/tool-calling.md`.

## OpenUI uses the library's own components; never our copies

### Context
On 2026-11-17 the owner agreed «hamma komponentidan foydalansin». Hand-made copy components were rejected as
«OpenUI grafiklariga o'xshamaydi, sayoz». A single-hue chart palette was rejected («hammasi yashil —
g'alati»); text tokens bound to the surface colour made tooltips pitch black.

### Decision
The screen draws the `@openuidev/react-ui` components; the catalog has ONE source (`rich-ui/catalog.ts`,
generated to the backend). `foreground`/`background` mean SURFACES, text is `textNeutral*`. The chart palette
is varied but ordered (blue · green · yellow in the middle, red at the edge), because OpenUI takes colours
from the middle.

### Rejected alternatives
- Our own copy components — shallow and unlike OpenUI.
- A single-hue palette — «hammasi yashil — g'alati».

### Consequences
Regenerate with `npm run gen:rich-ui` when OpenUI updates; `rich-ui-sync.spec.ts` (frontend) fails on a stale
file. Rules: `docs/agents/ai-assistant/chat-answers-and-ui.md`.

## The Insights page follows the owner's questions and keeps problem rows restrained

### Context
The first variant (a summary, ten identical cards, a text forecast, problems at the very bottom) was rebuilt
after «UX yaxshi emas». The problem row was rejected twice: a coloured side bar, a badge, coloured meta and a
green link looked «bachkana»; painting an opened row merged the card into the page background. The owner also
rejected the analysis as «tahlil tushuntirib berolmayapti» (finding text written for a developer).

### Decision
Order by the owner's questions (problems first, 4 main metrics, one trend chart with the forecast interval,
the rest as a compact list). Colour only on the dot; meta is grey; the page button is a neutral `outline`;
details open in a panel INSIDE the row. Finding text is written for the owner (see `health-checks.md`).

### Rejected alternatives
- Summary + equal cards + problems at the bottom; a separate forecast card; side colour bars, badges,
  coloured meta, green links; row background painting.
- Developer-style finding text («12 / 80», «mediana»).

### Change, 2026-12-23: the page is built by six areas
The owner: «tahlil degan sahifa … juda sodda emasmi, alohida yondashilmagan». The page listed problems and
ten sales numbers; leads, delivery, staff and money had no verdict at all. Now one sentence for the whole
company, the first three actions, then a card per area with its state, numbers and problems. A problem has
one home — its area card; the top shows only the first three. Restrained problem rows stay.

Rejected for this change:
- a tab per area — the owner would have to open six tabs to learn where it is bad;
- a summary written by a model — paid on every open, and it may disagree with the numbers;
- the full problem list on top AND in the areas — the same fact twice;
- one score out of 100 — it does not say what to do.

### Consequences
`InsightsSummaryCard` on the home page copies the first problems (same colours/button names via
`insight-findings.ts`). Rules: `docs/agents/ai-assistant/analytics-insights.md`,
`docs/agents/ai-assistant/health-checks.md`.

## AI actions are proposals executed only after confirmation; explicit requests never wait for the model

### Context
Originally there were two actions, both money-free. On 2026-11-15 a live test: the plan model returned 429
(Gemini quota) and the AI lied «eslatma o'rnata olmayman» / «taklif qila olmadim». DeepSeek wrote «soat 18:00
da» as `minutes: 0`, and the reminder was rejected. A model reads «1 mln» as 1 — the likeliest silent error.
`created_at` has no time zone, so elapsed time read in JS was 5 hours too many in Tashkent. Reminder confirmation
was once limited to 4 roles and a driver could not confirm.

### Decision
The model proposes; the server validates and returns a card with a SIGNED token (the token is the proposal,
no state in the database; 15 minutes); execution calls the ordinary service method. Explicit requests
(urgent, order watch, reminder, note, staff message, metric watch, deletion) are parsed from the employee's
own words WITHOUT the model (`URGENT_INTENT`, `parseReminderRequest`, `parseMetricWatch`, …); metric watches
are never given to the model schema. Time is computed in the database. `scheduleSalesCall` writes no call
journal entry (it opens a lead since 2026-11-19).

### Rejected alternatives
- Model-only parsing of time/amount — silent errors and 429 outages.
- Writing a call journal entry for a planned call — nobody spoke; false evidence.
- Money actions — decided 2026-12-07 (owner «Ha, qur»): three narrow ones, off by default, amount from
  the employee's words, one-time cards; see `docs/agents/ai-assistant/actions-alerts.md` «Money actions».

### Consequences
Guards: `actions/assistant-action.spec.ts`, `assistant-watch.spec.ts`, `assistant-reminder.spec.ts`,
`metric-watch-rules.spec.ts`. Rules: `docs/agents/ai-assistant/actions-alerts.md`.

## Assistant UI: an expanded panel not full screen, a reminders list and server-side threads

### Context
Threads used to live only in the browser for 24 hours (not on another device). A full-screen panel would
cover the page, and a link in the answer could not be followed and returned from. A «changed» watch message
hid the main fact (the new state) in the body. When a waiting and a resolved confirmation card were both
green, you could not tell which awaits a click.

### Decision
Threads are server-side for 30 days (`assistant_threads`, migration `1793340000000`) with a browser cache.
The expanded panel is 44rem on the right, deliberately NOT full screen. «Eslatmalar» is a second tab modelled
on ChatGPT «Tasks» (agreed 2026-11-15). The NEW state goes in the title of `assistant_watch_changed`. A
waiting card stands out, a resolved one is quiet. «Keyingi bosqich: pul amallari» was a status note, not a
decision; the money-actions decision came on 2026-12-07 (see above).

### Rejected alternatives
- Browser-only threads (24 hours); full-screen expanded mode; new state hidden in the body; two equal green
  card states.

### Consequences
Rules: `docs/agents/ai-assistant/chat-answers-and-ui.md`, `docs/agents/ai-assistant/actions-alerts.md`.

## The company rulebook is a separate retriever and never grants permission

### Context
`KnowledgeRetrieverService` has a process-wide embedding cache fitted to a static corpus. The 15-minute answer
cache would show stale rules after an edit. A guide text saying «kassir buyurtmani o'chira oladi» could become
a way around the protection layer.

### Decision
`company-rules-retriever.service.ts` is separate; cache key `companyId + rules_version`; an answer whose prompt
carries rules is not cached; the prompt states that rules set working order and permission always comes from
`action_permissions`.

### Rejected alternatives
- Mixing company rules into the shared retriever — one company's rule would land in another's answer.
- Letting rule text imply permission.

### Consequences
Rules: `docs/agents/ai-assistant/README.md`. The prompt sentence about `action_permissions` was not located by a
grep during the audit (unverified in `ai-assistant.service.ts`).

## Warehouse and dispatch are one configurable action

### Context
`warehouse_place` and `dispatch_confirm` were separate; if they drifted apart the permission worked by half — a
person could put a carpet on the shelf but could not hand the same item out. Existing employees must not lose
rights when the two merge.

### Decision
One action `WAREHOUSE_DISPATCH` (`warehouse_dispatch`), merged by migration `1790100000000` as a UNION of the
old JSONB keys. Intake (`INTAKE_CONFIRM`) stays separate. The old codes remain readable in the audit log
(`audit-format.ts` keeps their translations).

### Rejected alternatives
- Keeping two actions; an intersection merge (existing employees would lose the right and work would stop).

### Consequences
The related warehouse-page decisions (why «Omborda» follows physical state; the two sections; visibility for
everyone who can open the page) are in the workshop decision log. Rules: `docs/agents/permissions-and-rules.md`.

## Manager permissions: eight switches; an action x role matrix was rejected

### Context
Agreed with the owner 2026-11-09: the manager is CONTROL — viewing open, every write action off by default.

### Decision
`MANAGER_PERMISSION_GROUPS` (eight groups) with `@ManagerGate` checking only the manager; other roles get
existing actions in the «Kim nima qiladi» POSITION cards; the manager only in «Menejer huquqlari» (the manager
card is absent from the matrix on purpose).

### Rejected alternatives
- A full action x role matrix — rejected as «juda sodda».

### Consequences
Guards: `manager-permissions.spec.ts`, `action-permissions-sync.spec.ts`. Rules:
`docs/agents/permissions-and-rules.md`.

## Internal rulebook: separate table, template in code, restricted markdown, edit on the page

### Context
`field_rules`/`timing_rules` are tens of bytes while a guide is tens of kilobytes, and the `companies` row is
read on almost every request. The server used to send every section and the page split it into «Menga tegishli /
Hammasi» («hammasini ko'rsatish shart emas»). `mobile/` uses `frontend/src/modules/*` with the very same files;
a `contentEditable` editor does not work in React Native, and user HTML is an XSS surface. Saving would notify
the whole team on every edit if automatic. A guide is long text and hard to type on a phone.

### Decision
Text lives in `company_rule_sections`; the template is `DEFAULT_RULEBOOK` in code with «no key = default»; an
employee gets only their own sections; the format is restricted markdown (not WYSIWYG); notification is a
separate action `POST /rules/announce`; mobile is read-only (the owner writes on a computer, staff read on a
phone); editing is on the `/rules` page itself, settings hold only the switch and the edit right.

### Rejected alternatives
- JSONB on `companies`; seeding the template into the database; sending every section to everyone; a
  WYSIWYG/`contentEditable` editor; automatic notification on every save; editing inside the narrow settings
  column (it would create two copies of the screen).

### Consequences
Guards: `default-rulebook.spec.ts`, `rulebook.spec.ts`, `rule-text.spec.ts`. Rules:
`docs/agents/permissions-and-rules.md`.
