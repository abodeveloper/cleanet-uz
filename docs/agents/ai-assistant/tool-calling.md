# Tool calling, question types, drill-down and eval

Applies to: `backend/src/modules/ai-assistant/ai-assistant.service.ts`, `backend/src/modules/ai-assistant/tools/**`, `backend/scripts/ai-eval.mjs`, `backend/scripts/ai-eval-questions.json`
Guard specs: `backend/src/modules/ai-assistant/tools/assistant-tool-loop.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-period.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-guide-question.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-suggestions.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-tool-planner.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-data-tools.spec.ts`
Last verified: 2026-11-30

Why the model picks tools, and why data questions force a tool:
[ADR 0005](../../decisions/0005-ai-assistant.md#the-model-picks-tools-itself-and-a-data-question-must-call-a-tool-first).
Tool names and descriptions are in `tools/assistant-tool.definitions.ts` — read that file, not a
copy here. Business checks: [`health-checks.md`](health-checks.md).

## Tool calling is the MODEL'S job (main path, agreed 2026-11-14)

- Provider function calling: `LlmClient.openToolSession` (Claude tool use + `finalMessage`;
  Gemini `functionDeclarations` — thought-signature PARTS are returned unchanged and the model
  is FROZEN after the first step; DeepInfra OpenAI `tools`).
- Pure loop `tools/assistant-tool-loop.ts` (`runToolLoop`): 4 steps, 8 calls in total, no tool
  offered after 40 s, EXACTLY one answer per call in the same order. Schemas
  (`tools/assistant-tool-schemas.ts`) hold only parameters the executor reads.
- Guarantees kept: an order/phone/vehicle number in the question and an analysis question are
  executed in advance with `seedCalls`; model values pass `sanitizeCall`; role permission is
  checked in the executor (`executeEach`).
- Guard `tools/assistant-tool-planner.spec.ts` carries the case «biznes tahlili savoli» (a business-analysis question must force the tool).
- `prepare_action` is offered next to the data tools: [`any-wording.md`](any-wording.md).
- A failed tool mode (other than a key/quota error) and an action question for which the model did
  not call `prepare_action` use the old plan path (`answerWithPlan`). The journal's `retrieval_mode` contains `tools`.
- The question vector waits 4 s (`QUERY_EMBED_BUDGET_MS`) — a dead search used to hold an answer
  for 15 s.
- **Period:** a ready one (`period`) OR an arbitrary range (`dateFrom`/`dateTo`,
  `tools/assistant-period.ts`: the future is cut at today, ≤ 400 days, a broken date falls back to
  the default period). The summary carries a dated label, not a raw code («oxirgi 30 kun
  (2026-10-16 — 2026-11-14)»). The prompt has today's date; the model compares by calling the tool
  with two periods itself.

## A data question MUST call a tool first

- `needsLiveData` («qancha», «nechta», «kim», «qachon», «narx», «bormi»…) → `requireToolFirst`:
  DeepInfra `tool_choice: required`, Gemini `mode: ANY`. Not on Claude (forbidden in thinking
  mode).
- A numeric order question with «kim/qachon/tarix» also gets `order_timeline` in advance
  (`ORDER_HISTORY_QUESTION`).
- **Internal codes in an answer** (`pending_intake`, `company_admin`, `intake_confirm`) go through
  `humanizeCodes` to Uzbek names (only dictionary codes; a single word only inside backtick or
  brackets); prompt rule 16 says the same.
- Suggested questions: a `[[…]]` line without a marker is still split (`splitBracketLines`); old
  saved answers are not redrawn by the screen. When the server fixes the text, the switch from
  stream to final continues from the common start (`continueFrom`) — the answer is not rewritten.

- **All question and intent patterns run through `matchesAny`** (2026-12-22): once on the Latin,
  apostrophe-free fold (`foldText`) and once on the original lower case. Before, a Cyrillic
  question («Бугун нечта буюртма?») was neither a data nor a guide question and got no seed tool,
  and `\b` around a Cyrillic word never matches in JS («кто») — use the lookaround helper in
  `assistant-guide-question.ts`. Rejected: a second set of Cyrillic patterns — the two drift apart.
  Guard: `assistant-question-kind.spec.ts` (it also runs every eval question).

## A guide question gets NO tool

`tools/assistant-guide-question.ts` → `isGuideOnlyQuestion`: «… nima degani», «qayerda ko'raman»,
«qanday qilaman», with no number/list request in the question — «nechta», «kim», «bugun», «#12».
`runToolLoop` runs with `maxRounds: 0`; the answer comes from the knowledge base. A «don't call
tools» prompt rule was ignored by the model (eval: «Kechish nima degani?» called
`finance_summary`).

## Conversation, suggestions, feedback

- Names of links in a previous answer are added to history (`AssistantTurnDto.refs` →
  «(Javobda tilga olingan: Buyurtma #2…)»), so a «ularga…» question is understood even when
  history is cut (`turnChars`).
- The model ends an answer with `[[savollar]]` and 2–3 short questions; the server splits them
  (`tools/assistant-suggestions.ts` → `suggestions`), the marker is hidden in the stream
  (`visibleAnswer`), and a button shows under the LAST answer only. A suggestion the assistant
  cannot do («eslatmani sur», «buyurtmani yop», money) is dropped on the server
  (`isSupportedSuggestion`).
- 👍/👎: `POST /ai/assistant/feedback` (own journal row only, `logId`), columns
  `ai_assistant_logs.feedback|feedback_note|feedback_at` (migration `1793310000000`). UI:
  `AssistantMessageFooter`. The super admin reads them (2026-12-07): «AI nazorat» journal has a
  «Baho» column and filter (`AiAssistantLogsQueryDto.rating`: `down` / `up` / `failed`), the
  page shows a callout with the 👎 count (`stats().disliked`). Before this nobody saw a rating.
  The note is the employee's own text, PII-redacted at write (`setFeedback`); the answer of a
  `data:` row stays hidden as before (`hasTenantData`). The 7-day journal purge keeps 👎 rows for
  `DISLIKED_KEEP_DAYS` (otherwise they vanished before anyone read them); rejected: never purging
  them — the answer text is company data.

## Search and detail tools (stage B)

Separate service `tools/assistant-explore-tools.service.ts` (data-tools routes with
`isExploreTool`). **Numbers come from the SCREEN services**, never recomputed
(`getIncomeTotals`, `findAll`):

- `orders_search` — the «Buyurtmalar» list's `findAll`: stage, status, type, urgent, due,
  search, created period; an open list is in work order; a cancelled one does not state a
  remainder.
- `customer_history` — card, debt, rating, last 10 orders; several customers found → ask to
  clarify.
- `order_timeline` — order log: who, when, what, why (Tashkent time).
- `company_settings` — the company's OWN rules (action permissions, deadlines, place fields,
  working days, dispatch, modules; `tools/assistant-company-settings.ts`, action names are a
  `Record` — a new action makes the compiler ask).
- `staff_detail` — one employee (`formatWorkerStats`, same text as «mening ishim»); office roles
  (owner, manager); pay and balance owner-only.
- `audit_search` — audit log: who, when, from what to what (exact nested key
  `limits.manager: 30 → 20`); owner only; text in `tools/assistant-audit-format.ts`.
- `vehicle_day` — one day of a vehicle (same source as «Kun» on the vehicle page,
  `tools/assistant-vehicle-day.ts`; event speed m/s → km/h).
- `salary_paid` — salary PAID in a period per employee (`employee_payments`; balance is in
  `payroll_balances`); `cash_handovers` — payments an employee collected and the cashier
  received (`isCollectedByStaff`) plus transfers between cash places, with status; not yet handed
  over is `staff_cash_pending`. SQL in `health/business-insights.service.ts`; owner and cashier.
- `finance_income_period` takes TOTAL income from `ReportsService.getIncomeTotals` (same filter
  as the list, `incomeQb`), by method and awaiting-confirmation separately, with a
  `paymentMethod` filter. Before, it summed only the first 8 rows.

### Customer-work tools (2026-12-22)

`tools/assistant-marketing-tools.service.ts` (`isMarketingTool`), same rule — numbers from the
screen services:

- `sms_account` — SMS balance, free quota left, unsent, price; owner only (as `/sms`).
- `promotions_report` — promotions and the bonus programme. The role list is who MAY be granted
  `promotions_manage`; the grant itself is checked in the executor, and revenue goes only to the
  owner and manager, as on the page.
- `sms_campaigns` — promo SMS results from `PromoSmsService.listCampaigns` (right `PROMO_SMS_SEND`);
  `announcements_report` — views, clicks, orders per announcement, owner only. Its numbers come from the
  plain function `announcementStats`: importing the announcements module would close a cycle through the bot.
- `complaints_open` — open complaints with owner and age, reasons for a period.

Missed calls have no tool of their own: they are requests, so `order_requests_queue` says how many
each open request has. Rejected: a separate count — it would differ from the «Murojaatlar» page.

### Own tools: every employee about THEMSELVES (2026-12-24)

`tools/assistant-own-tools.service.ts` (`isOwnTool`), texts in `tools/assistant-own-format.ts`. Before
this a washer or driver could only hear HOW MANY tasks they had. `my_tasks`, `my_pay`, `my_rates`,
`my_attendance`, `my_rewash`, `my_expenses`, `my_vehicle` read the services of the employee's own
pages, so chat and page say the same number.

- **Identity comes only from the token** (`user.userId`). The schema has no name or id parameter:
  the model cannot ask for a colleague's pay. The role list equals the endpoint's `@Roles`.
- **An off state is a sentence** («Korxonada davomat yuritilmaydi»), never a zero: «kechikish 0»
  would be a lie the model repeats.
- **Address: only the area goes to the model** (`areaOnly` drops house, flat, entrance; `cleanNote`
  drops phone numbers). The exact place is one tap away on the order page. Rejected: the full address
  — the owner allowed names to reach the model, nobody decided about home addresses.
- **No seeding.** `getStatement` settles old reimbursements in a transaction, so it runs only when the
  model asks. `DriverRouteService.get` is not used at all: it may re-order the driver's route.
  `OWN_QUESTIONS` makes a tool mandatory (`needsLiveData`) and is the fallback without a model.

`tools/assistant-team-tools.service.ts` (`isTeamTool`): `order_items` (what is inside an order: size,
stage, place, who washed), `calls_report` (telephony counts), `staff_list`, `day_plan` (agreed pickups,
deliveries and visits of one day, future days too; the same query feeds the «plan» reports), `cash_day`
(was the cash closed, by whom, difference), `ads_report` (campaign results). `staff_list` reads the
repository, NOT `UsersService`: importing `UsersModule` closes a cycle through `TelegramBotModule`
and the server does not start. Guard for any such cycle: `backend/src/app-module-imports.spec.ts`.

`orders_search` is open to field roles too: the «Buyurtmalar» page already is,
and `findAll` keeps the same scope (on-site / workshop). A washer and a packager get the list without
sums. `company_settings` stays with the office: it lists who holds which right.

`npm run ai:eval` logs in as the owner, so own tools are guarded by
`tools/assistant-own-tools.spec.ts` instead.

Rules from the real-model run (2026-12-24), for every tool text:
- Own-tool text says «siz», never «men»: the model copies the line, and an answer came back in the
  employee's first person («Hozir qo'limda»). Rejected: a prompt rule — the text itself is the source.
- No raw codes («full», «salary», «express»): the model repeats them. Labels sit in the tool text.
- A question never writes. `my_vehicle` reads `DriverTripService.peek`, not `current`, which restores a
  lost trip and closes yesterday's.
- Time in the current stage comes from the activity log (`statusEnteredAt`); the column guess only
  covers orders without a log row.

`my_leads` (operator, manager) is «Natijalarim» (`getMyLeadResults`): the team only as an average, no names.

`services_catalog` is open to field roles since 2026-12-25: `GET /orders/form-data` already shows them the
same prices, and a customer asks the driver at the door. `tools/assistant-price-list.ts` groups by item, so
the WHOLE list fits. Rejected: the old first-15-rows cut — a company with 42 services got «no such service».

### Desk tools: what waits, what is ready, who does what (2026-12-24)

`tools/assistant-desk-tools.service.ts` (`isDeskTool`): `approvals_pending`, `ready_orders`,
`workshop_now`, `customer_bonus`, `staff_penalties`.

- `approvals_pending` gates EVERY group by its own screen's right (`pendingGroups`); the button under the
  answer leads only to pages that really have something waiting. The report kinds `approvals` and
  `ready_orders` use the same count.
- Handovers are counted with SQL: `findPendingHandovers` repairs legacy rows on the way, and a question
  must not write.

## Drill-down: from finding to CAUSE

`AiAssistantService.drillDown`, `AssistantToolPlannerService.followUp`. On an analysis or «nega?»
question at most 2 more steps (`MAX_DRILL_ROUNDS`, 25 s budget) follow the result. Two sources:
the result's own suggestion (`suggest`, explicit map `FINDING_DRILLDOWN`: lateness →
`problem_orders`, cash shortage → `cash_close_history` …) and the model's choice. If the model
fails the first source still continues; an already fetched or role-forbidden tool is not
returned.

Drill-down tools: `problem_orders`, `rewash_breakdown`, `cash_close_history`, `lapsed_customers`
(SQL in `business-insights.service.ts`) and, from existing reports, `staff_performance`
(`getWorkforce`; pay owner-only), `services_report`, `pnl_report` — numbers equal the report
pages. Frontend wait is 90 s (`ASK_TIMEOUT_MS`).

## Eval: `npm run ai:eval`

`backend/scripts/ai-eval.mjs`, questions `ai-eval-questions.json`: a real question → the expected
tool (`anyTools` / `allTools` / `noTools`), a percentage at the end. It calls a REAL model (money,
quota), so it is not part of `npm test`, and it is on AGENTS.md's «needs permission» list. Run
it when the prompt, a tool description or the model changes and compare the percent. Quota/key
errors are not counted. On a free quota use `npm run ai:eval -- --delay 20` (a pause between
questions).

## «Was it created?» — the answer comes from the database (owner, 2026-12-25)
The owner created an order by voice, pressed «Bajarish», asked «Buyurtma yaratildimi?» and was told it was not found.
Three causes, all fixed:
- The pressed card lived only on the screen. Now every history turn carries its cards (`AssistantTurnDto.cards`), web
  and the staff Telegram bot alike; `withCardResults` writes the result into the text. A finished card stands at the
  START, so `askIdOf` no longer recognises the turn and the order dialog is closed (before, «ha» or «manzili …» after
  a created order prepared a SECOND order card).
- «Yaratildimi?», «tasdiqladim», «bajardingmi» were read as the next step of the open order dialog and produced
  another card. `asksActionResult` stops that in `directCommandOf`.
- No tool knew «what was just created». `my_recent_actions` reads `assistant_action_uses` (24 h, this person) and the
  newest orders; `seedCalls` runs it for every result question, so the model cannot answer from memory — an old open
  page that sends no cards still gets the truth.
- Voice: the fallback chain says the result aloud (`tellTalk`); the Google Live model is told to always ask
  `ask_cleanet`. Not done: pushing the result into the Live talk — the event shape is not documented.

## Spoken time and fixing an order card (owner, 2026-12-25)
Owner: «ertaga obedga soat 1larda» became 01:00, «13:00 ga o'zgartir» was answered «o'zgartirdim» while the card kept 01:00,
and the card showed only the end of the phone.
- `plainTime` (`actions/spoken-time.ts`) runs before every time parser (order, reminder, call, reschedule): «obed», «soat
  birda», «bir yarimda», «kunduzi 1 da», «01:00 emas 13:00». `dayHour`: 1:00–6:59 is the afternoon unless the person said
  morning or night — speech-to-text writes «soat 1 larda» as «1:00». A reminder typed «05:30» stays 05:30 (`literalZero`).
- «Vaqtni o'zgartir» with no value never reaches the model (it claimed a change it cannot make): `fixRequestOf` /
  `fixMissing` → one precise question (`create_fix_time`, `create_fix_address`, `create_fix_phone`, `create_fix`), the
  next message fills it.
- A fix without a day keeps the day said before (`sameDay`).
- A corrected card carries `replaces`; the screen closes the old one (`withReplacedCards`, state `replaced`). In the history it
  stays «not confirmed», so the dialog goes on. Two open cards were the reason «nothing changed».
- The card shows the full phone (`fullPhone`); the text given to the model still has only its end (`phoneTail`).
- `lostParts`: only the part of the sentence with the lost number goes into the note, not the whole command.

## Who is talking and what is remembered (owner, 2026-12-25)
The owner asked «Men kimman?» and got only a role, then «security does not let me see your name»
(invented); after three questions the assistant asked again for what was said at the start.
- **Person:** `AssistantPersonService` reads name, role and company from the DATABASE (the token keeps an old
  name) for chat (`personLines`, `PERSON_RULE`) and live talk (`talkInstruction`). No guessed «aka/opa».
- The answer cache key has `userId`: an answer may hold the name, a colleague with the same role must not get it.
- **Memory inside one chat:** the model gets the last `MODEL_TURNS` messages, not six. Older ones are short: staff
  text longer (it holds facts), our answers shorter (`rememberedTurns`). Rejected: everything in full — the
  prompt is resent on every tool step. The rule chain for commands still reads `DIALOG_TURNS`.
- **Between chats** only the saved memory is known (next section); the prompt forbids promising anything else.
- **A repeated order command continues the unfinished order** (`resumedOrder`): the live voice model restates the
  whole request, and each restatement used to start over and lose the address. Only for the same person
  (`samePersonSaid`) and while the card is not pressed or cancelled (`cardSettled`).
- Staff not found by full name → people with the same first name are offered (`nearStaffText`): voice hears surnames wrong.

## Lasting memory (owner, 2026-12-25)
The owner agreed to a ChatGPT-like memory and asked that it stay cheap.
- `assistant_memories`: the person's OWN words, up to `MEMORY_MAX` lines of `MEMORY_CHARS`. Every query filters by user and company.
- **Saving, listing and forgetting use no model** (`parseMemoryAsk`, `AssistantMemoryService.answer`), so they work when the
  question limit is used up. The only cost is the extra lines in each question.
- **The model never saves by itself** (rejected: automatic extraction). It costs a call per message and stores guesses the
  person did not ask for. The prompt also forbids it to say «eslab qoldim» or «unutdim».
- `memoryLines` stands NEXT TO THE QUESTION, not in the system rules: there «bitta gap bilan yoz» lost to the general
  answer format in a real-model run. It never changes permissions, numbers or safety rules.
- «Meni … deb chaqir» is saved without «eslab qol»; there is one such line, a new one replaces it.
- A sentence with a day («ertaga …») is offered as a reminder; passwords, codes and card numbers are refused.
- «Hammasini unut» only shows the list: a misheard voice phrase must not wipe it.
- Screen: tab «Xotira» next to «Suhbatlar» and «Eslatmalar» (`AssistantMemoryList`). Live talk gets the same lines when it opens.
- The answer cache key includes the memory lines.
