# Chat answers, OpenUI blocks, streaming and chat UI

Applies to: `backend/src/modules/ai-assistant/tools/assistant-charts.ts`, `backend/src/modules/ai-assistant/tools/assistant-rich-ui.ts`, `backend/src/modules/ai-assistant/tools/assistant-rich-ui-catalog.generated.ts`, `backend/src/modules/ai-assistant/threads/**`, `backend/src/modules/ai-assistant/assistant-progress.ts`, `frontend/src/components/ai/**`, `frontend/src/pages/AssistantPage.tsx`, `frontend/src/stores/assistant-ui-store.ts`, `frontend/src/modules/ai-assistant/**`, `frontend/scripts/gen-rich-ui-catalog.ts`
Guard specs: `backend/src/modules/ai-assistant/tools/assistant-charts.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-rich-ui.spec.ts`, `backend/src/modules/ai-assistant/threads/assistant-threads.spec.ts`, `frontend/src/components/ai/rich-ui/rich-ui-sync.spec.ts`, `frontend/src/modules/ai-assistant/answer-table.spec.ts`, `frontend/src/modules/ai-assistant/smooth-text.spec.ts`, `frontend/src/modules/ai-assistant/rich-ui-outline.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-answer-visual.spec.ts`, `backend/src/modules/ai-assistant/ai-assistant-stream.spec.ts`, `frontend/src/modules/ai-assistant/ask-stages.spec.ts`, `frontend/src/modules/ai-assistant/ask-error.spec.ts`
Last verified: 2026-12-23

Why OpenUI's own components and why the chat UI is shaped this way:
[ADR 0005](../../decisions/0005-ai-assistant.md#openui-uses-the-librarys-own-components-never-our-copies) and
[ADR 0005](../../decisions/0005-ai-assistant.md#assistant-ui-an-expanded-panel-not-full-screen-a-reminders-list-and-server-side-threads).

## Tables and charts (stage C)

- 3+ rows with the same fields: the model writes a markdown TABLE (prompt: ≤ 6 columns, ≤ 30
  rows). The screen draws a real table with «Excel'ga yuklab olish»
  (`modules/ai-assistant/answer-table.ts`, existing `downloadExcelTable`).
- **A chart is NOT from the model** — it comes from a tool result (`tools/assistant-charts.ts`):
  `kpi_trend` daily (income for the owner, orders for the manager), `services_report`,
  `staff_performance` (horizontal bars). The answer carries `charts` (≤ 2); UI
  `AssistantChartView`.
- A chart question («grafik», «diagramma», «dinamika» — `CHART_QUESTION`) takes the chart-capable
  tool IN ADVANCE (`chartToolFor`: service → `services_report`, staff → `staff_performance`,
  else `kpi_trend`); before, the model called a list tool and no chart appeared. A status question
  → `orders_report`.
- Trend income is zero → orders; all zero → no chart. The model learns a chart exists from the
  data line «[Ekranda … grafigi BOR]» (otherwise it said «grafik chiqmaydi»).
- The `orders_search` link opens the page with EXACTLY that filter (`ordersListLink`, the
  `OrdersPage` URL keys); with a filtered link present the page's generic link is not shown
  (`collectAssistantLinks`).

## OpenUI visual block

After the summary sentence of a numeric answer the model writes an ` ```openui ` block; the screen
is drawn by `@openuidev/react-ui` (`components/ai/rich-ui/RichUiView.tsx`, `lazy`). **We keep no
copy components of our own.**

- **One catalog source:** `rich-ui/catalog.ts` (every library component; exclusions with reasons:
  image ones — the model invents URLs; `Modal`, `EditableTable` — no `$state`/save).
  `cd frontend && npm run gen:rich-ui` writes
  `tools/assistant-rich-ui-catalog.generated.ts` into the backend (allow-list + library prompt
  signatures, without `Query`/`@Filter`/`$` hints). Guard `rich-ui-sync.spec.ts` (FRONTEND
  `npm test`, not backend prebuild) fails on a stale file. Regenerate when OpenUI updates.
- **Server check** (`tools/assistant-rich-ui.ts` → `checkRichUi`, own parser with objects and
  `@ToAssistant`/`@OpenUrl`): only catalog components; `$state`, `Query`, functions like `@Count`,
  ternaries — the element is dropped; `@OpenUrl` only `/…`. Numbers: inside data components (chart,
  table, cards, `MetricIndicator*`, `Tag`, `Text`) EVERY number must appear EXACTLY in the facts
  (question + tool results + knowledge base); plain text may carry ≤ 10 whole numbers; form
  settings are not checked. If one value in a values list is unfounded the WHOLE list is dropped
  (otherwise values shift onto another label). A table key (column 1) must be in the facts; an
  all-zero chart is dropped. Radar only on one scale (`RADAR_MAX_SPREAD`) — a so'm+piece mix is
  dropped. Rewritten in normal form → the answer carries `ui` + `uiAt`.
- **Chart data goes to the model** (`chartDataLine`); server charts (daily trend, services, staff,
  expense categories and a status donut — `pnl_report`, `orders_report`, `pending_orders`) join
  the block via `chartToOpenUi` with the REQUESTED kind (`requestedChartKind`; «pie/doiraviy» →
  only pie).
- **Theme tokens in OpenUI's sense:** `foreground`/`background` are SURFACES (tooltip, carousel,
  date picker background), NOT text (text is `textNeutral*`); bound to text colour the tooltip
  turned pitch black (guard). The chart palette is varied but ORDERED because OpenUI takes
  colours from the MIDDLE: blue · green · yellow in the middle, red at the very edge (else two
  series would be green + red). A single-hue palette was rejected («hammasi yashil — g'alati»).
  Hard-coded English text and dotted percent (`Select a date`, `46.2%`) are adapted inside the
  block by `localizeOpenUiText`.
- **Screen:** Cleanet theme light/dark (`rich-ui/theme.ts`, `ThemeProvider` follows `html.dark`);
  text tokens are fixed to «Inter 16px» — `rich-ui/typography.css` matches the app font and chat
  size. `@ToAssistant` sends a question to chat (with form values), `@OpenUrl` opens an internal
  page. The raw block is never drawn from the stream (`withoutRichUiBlock`): an unchecked number
  must not flash. Its place is only at a line boundary (`richUiBreak`). Devtools off (`silence-devtools.ts`), install telemetry off
  (OPENUI_TELEMETRY_DISABLED in the Dockerfile).
- Excel export and the «№ 12» link in a table are NOT present in the OpenUI table yet.

## Answer STAGES on screen

`POST /ai/assistant/ask/stream` (`text/event-stream`). At every REAL step the service calls
`progress()` (`assistant-progress.ts`: understanding → data (tool names) → drill-down → action →
writing the answer), then `ui` (see below), ending with `result` or `error`. There is NO timer-driven fake stage. Web
(`ask-stream.ts`, web only — not in the barrel) picks the caption by tool area (`ask-stages.ts`,
`assistant.stages.*` in four locales); finished ones get ✓, the current one a shimmer, the new
answer appears softly (`assistant-reveal`). Plain `POST /ask` remains — mobile uses it (mobile is
stopped; no new work).

## Answer TEXT streams too (`delta`, `reset`)

`LlmGenerateInput.stream` (`onText`/`onReset`): Claude `beta.messages.stream` + `finalMessage()`
(the server fallback keeps the partial text and continues — no reset); Gemini
`streamGenerateContent?alt=sse` (a mid-way failure calls `onReset`; time limit 25 s BETWEEN
chunks, 75 s total); DeepInfra `stream: true` + `include_usage`; shared reader `llm/sse-data.ts`.
Usage, journal and cache come from the final result as before. Text opens SMOOTHLY even when chunks
are uneven (`smooth-text.ts` → `revealStep`; a half `**`, list marker or link is hidden), a cursor at
the end. The server slightly edits the final text (`percentComma`, `humanizeCodes`), so the reveal
position is kept (`settledAt`); a real rewrite comes as `reset` and restarts (`continueFrom`).

## One answer, one component, top to bottom (owner, 2026-12-23)

Complaint: «birdaniga o'zgaryapti, bir tartibga kelmayapti» — the text looked finished, then a chart
dropped into the middle and pushed the rest 260–650 px down. Rules:

- **`AssistantAnswer` is one element from send to history.** The answer id is created with the
  question; the in-flight answer and the stored one share the key. Never swap components between
  streaming, revealing and history: a swap rebuilds the chart and moves the text.
- **Order:** status line (`AssistantRunLine`, one fixed-height row that turns into «N soniyada
  tayyorlandi») → text → block → rest of the text → actions, links, buttons. Nothing below is shown
  until what is above has settled: `revealLimit` holds the text at the block until it is drawn.
- **`ui` event.** As soon as the block closes, the server checks it and sends it
  (`streamWithVisual`), so the chart does not wait for the end of the answer. The early and final
  blocks come from ONE function (`answerVisual`). `null` — nothing survived the check. The client
  also works without the event (it waits for `result`); `reset` clears the block.
- **Waiting looks like the content.** `RichUiSkeleton` draws bars, table rows or cards from the
  component NAMES in the block (`richUiOutline`), at the real sizes; the library load uses the same
  shape. Rejected: a grey rectangle (it looked like nothing and vanished before the chart came).
- While the answer is not stored yet, the library loads with a plain import (`prefetchRichUi`):
  `loadChunk` may reload a stale tab and the answer would be lost.
- A block that fails to load or draw shows a notice in its own place (`RichUiSlot`), not a blank app.
- **Scroll** (`use-stick-to-bottom.ts`) follows the content SIZE while the user is at the bottom, and
  stops at once when they scroll up. Rejected: scrolling on every state change — even 👍 jumped.
- The answer goes to the thread where the question was asked, even if another one is open by then.

## Threads: server-side, 30 days

`assistant_threads` (migration `1793340000000`, `threads/assistant-threads.service.ts`,
`/ai/assistant/threads`).

- Messages are the screen view in JSONB (`cleanMessages` keeps only known fields, ≤ 40 messages,
  ≤ 400 KB; limits in `threads/assistant-thread-rules.ts`); the id comes from the client (uuid).
- Every action touches only the user's OWN thread (`user_id` + `company_id`); a PUT with someone
  else's id is 404. Delete is soft (`deleted_at`, toast «Qaytarish»); every night threads older
  than 30 days and deleted more than 24 hours ago are removed for good. Search is server-side
  (name, first question, whole text).
- The browser is a cache (`assistant-ui-store`: last 12 threads with messages, the rest
  `loaded: false` — fetched from the server on open); sync `use-thread-sync.ts` (a changed thread
  is PUT after 1.5 s, on list open and on window return). UI `AssistantHistoryPanel` (Bugun /
  Kecha / Oxirgi 7 kun / Oldinroq, rename, delete).
- **A deleted chat stays deleted** (2026-12-24). A stale copy in another browser used to PUT it
  back to life. The server answers 410 to a PUT older than the delete (a question written AFTER the
  delete does revive it); the browser drops a chat it once synced (`syncedAt`) that the server no
  longer lists, unless it has unsaved messages. Rename, delete and restore keep `updated_at`
  (`KEEP_TIME`), otherwise a renamed chat jumped to «Bugun».
- **The list replaces the chat** (2026-12-24): back arrow, title «Suhbatlar va eslatmalar», no
  typing field — a question typed under the list went to a hidden chat; sending now closes the list.
  Every row (`AssistantListRow`, shared with «Eslatmalar») has an always-visible «⋯». Rejected:
  icons on hover (nobody knew delete existed). Time stands in the row, because titles repeat.
  Deleting the open chat opens a new empty one, not some older chat.
- Search looks in message TEXT, not in the raw JSON (the word «text» matched every chat), treats
  all apostrophes alike (`foldSql`) and returns the place found (`snippetOf`).
- Empty, loading and failed are three different states (`ThreadListState`).
- Edit of the user's question (✏️, `AssistantUserMessage`) and regenerate the last answer (↻) cut
  the conversation after that question (`truncateFrom`) and re-send it.

## Error notice and run meta

`modules/ai-assistant/ask-error.ts` → `classifyAskError`, `AssistantErrorNotice`: limit, AI off,
company key, timeout, connection, busy, server — each has its own title and next step; the last
error has «Qayta urinish» (not for limit / AI off). «To'xtatish» keeps the written part; after 8 s
the wait seconds appear; above the answer «N soniyada tayyorlandi · N ta qadam»
(`AssistantRunLine`).

## `/assistant` page and the panel

`AssistantPage`, not in the menu — the panel's «Alohida sahifada ochish» button; every employee.
ONE chat logic, two views: `AiAssistantWidget mode="page"` — on desktop a thread column on the left
(new thread, search), `max-w-3xl` chat in the middle; on a phone threads open with a header
button. No floating panel and `main` has no padding on this page (`DashboardLayout` →
`onAssistantPage`); height is full screen minus the header and the phone bottom menu, and the chat
scrolls, not the page. The panel stays for quick questions.

**Desktop panel (owner, 2026-12-18)** is docked to the right edge under the header, full height
(`use-assistant-dock.ts`). When there is room the page NARROWS (`--ai-dock`), so the figures the
question is about stay visible; on a narrower screen the panel lies over the page. «Kattalashtirish»
(`expanded`, remembered) makes it wider. Not full screen on purpose. Rejected: the floating window,
which covered the right table columns. On a phone it is a bottom sheet.

Empty chat (owner, 2026-12-24, picked from drawings): `AssistantStart` is the same with or
without voice talk: the robot (`AssistantRobot`), a greeting by first name, up to four kinds of
work with one example each (`getAssistantStarters`, by role) and «Nima so‘rash mumkin?».
- No time word («Bugun…») in the greeting: the chat is opened many times a day.
- Rejected: a drop mascot (childish), a human operator (reads as a real person on the line),
  today's numbers (they already live on the home page and in the menu).
- The question about the open page is no longer on this screen (this replaces the 2026-12-20
  rule); it is the first example in the help panel.

Header: new chat, threads, «⋯» (help, separate page, expand), close — six icons in a row cut the name.
On the confirmation card the WAITING
state stands out and a resolved one is quiet (see [`actions-alerts.md`](actions-alerts.md)).

## Weekday next to a date (2026-12-25)
- The model guessed «28-dekabr (yakshanba)» (it is a Monday). `fixWeekdays` recomputes a weekday that stands right next to a date,
  in staff and customer answers; a weekday or a date alone is left as written.
