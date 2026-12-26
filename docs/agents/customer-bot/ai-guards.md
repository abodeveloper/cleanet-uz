# Customer bot AI: facts, guards and limits

Applies to: `backend/src/modules/customer-bot-ai/**`, `backend/src/modules/telegram-bot/customer-bot-ai-reply.service.ts`, `backend/src/modules/telegram-bot/telegram-customer-bot.service.ts`, `backend/src/common/settings/customer-schedule.ts`, `backend/scripts/customer-bot-dialogs.ts`, `backend/src/modules/ai-assistant/gemini.client.ts`, `backend/src/modules/ai-assistant/llm/deepinfra.client.ts`
Guard specs: `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.spec.ts`, `backend/src/modules/customer-bot-ai/customer-bot-ai.service.spec.ts`, `backend/src/common/settings/customer-schedule.spec.ts`, `backend/src/modules/telegram-bot/confirm-by-text.spec.ts`
Last verified: 2026-12-26

Read before touching the free-text AI answer, price/number checks, language, limits,
the schedule (hours / days off) or the order draft from chat. The sales behavior
(handoff, lead rule, Instagram, memory) is in [ai-sales-agent](ai-sales-agent.md).
Rationale: [ADR 0007 — customer AI](../../decisions/0007-customer-channels.md#customer-ai-server-rules-the-model-only-speaks).

## Principle: the AI talks, the SERVER decides
Agreed with the user 2026-11-13. Stage 1 (free-text answer) and stage 2 (order request
from chat) are DONE. Stage 3 (live operator chat) now exists as `TelegramChatService`
([ai-sales-agent](ai-sales-agent.md)); the AI itself still never writes records except
through the rules below (a lead / handoff, a draft that the customer confirms).
- Entry: `TelegramCustomerBotService.answerFreeText` — text that is not a button,
  command or flow. AI off / no key / answer rejected → the old «Tushunmadim».
- Setting `customer_bot_settings.ai` (`enabled`, default OFF — it costs money; `faq`),
  UI «Sozlamalar → Mijoz boti → AI sotuvchi» (`CustomerBotAiCard`). Super admin
  `ai_enabled` wins.
- **Module cycle:** the bot module CANNOT import `AiAssistantModule` (attendance /
  subscription → `CompaniesModule` → `TelegramBotModule`). Direction is reversed:
  `CustomerBotAiModule` registers itself into `CustomerBotAiBridge` on start. Bot side
  (`customer-bot-ai-reply.service.ts`) gathers data and renders the reply; AI side
  (`modules/customer-bot-ai`) does limits, memory, model, validation, usage, log.
- Gemini 3: `lowThinking` (`thinkingLevel: low`) — measured ~3× fewer thinking tokens,
  faster answers; NOT sent to a 2.x model (400). It is chosen by `/^gemini-3/` in
  `ai-assistant/gemini.client.ts`.
- If the connection to DeepInfra drops (not a timeout), one immediate retry
  (`ai-assistant/llm/deepinfra.client.ts`; the first request used to fail with «fetch failed» at ~10 s). Transport detail — see the AI assistant docs.

## How the customer learns the AI exists (`aiChatOn` = setting AND super-admin switch)
- Input placeholder «Savolingizni yozing…» (`input_field_placeholder`, the most
  visible), the greeting, «Bog'landingiz» and «Yordam» with an EXAMPLE line
  (`aiHintLine`). While a number is awaited after /start, non-number text gets an AI
  answer (not «raqam noto'g'ri»). With AI off none of these appear.

## The code provides the data (`factsText`)
- Company, catalog, and ONLY the open orders / debt of the customer linked to THIS
  chat (text from the same source as the bot). A guest gets NO personal data.
- Also: current Tashkent time and «is it open now» («hozir ochiqmi», `tashkentNowText`,
  `customerSchedule`), service-area radius (working area only), payment methods, the
  company's own text (greeting + bot description, `aboutText`; a promo is told only
  from it) and each open order's time — the SAME source as the bot card line
  (`customerScheduleFact`).
- About a service (what is included, stains, drying) the AI speaks only from two sources:
  the service DESCRIPTION (`services.description`, «Xizmatlar» form, migration
  `1793350000000`) and the company's Q&A (`customer_bot_settings.ai.faq`, ≤ 30, one
  language — the model translates; «Mijoz boti → AI sotuvchi»). Not there →
  «operator aniqlaydi».
- **The AI KNOWS the open request** (`openRequest`, `requestFactsText`): what was sent
  (service, type, day, address, comment), when («18-noyabr 10:20» — `tashkentWhenText`)
  and its state (operator has not called / N times no answer / spoke / callback time). Before, the AI only said «so'rovi bor» («has a request») and had no answer to «so'rovim nima bo'ldi?» («what happened to my request?»).
  Source: the one the customer sent (bot, Cabinet / Mini App), else his open lead from
  ANOTHER channel (call, Instagram) — one person, one lead. With an open request: NO card and NO
  «Buyurtma berish» button (it would open a duplicate), «Yuborish ni bosing» is rejected
  (`OPEN_REQUEST_RESEND_RE`), «belgiladim / qo'shib qo'ydim» is a false claim. Extra info
  (intent `order`) goes to the responsible as `telegram_message`
  (`reply.hadOpenRequest` → `notifyOperator`), so «operatorga yetkazdim» is true.
- Service-question facts: status and time from the data; for a customer who wants to
  pay, pay buttons RIGHT AWAY (`flow.payButtons` — same rule as «Hisobim», ≤ 3, `pay:`
  path); for an order with a non-final sum (`payable: false`, outside `PAYABLE_STATUSES`)
  say «o'lchanmoqda, to'lov keyin»; online pay only for the final sum. No order
  number is asked from a customer with no open order (he may have used another number —
  the operator). `completedOrders` = new / returning / regular customer. Internal terms
  («tizimda qayd etilgansiz») are not spoken. «#12» / «№12» in a reply is normalized to
  «№ 12». The current time is a number source but does not justify a percent/term.

## Bonus and gifts (2026-12-26, owner)
- `perksForAi` ← `customerPerks`, the same numbers as staff see: bonus and the part that burns next, automatic gifts, personal
  promo codes. Program off and no gifts → neither the block nor the rule (`perkRules`) exists; program on and 0 → «hozir yo'q».
- The AI never computes how much comes off an order: the server does it at recalculation.
- `bonusLimitAsDiscount` (reject `bonus_limit`): the pay-with-bonus cap («30%») is a number in the facts, so the number guard
  would pass «sizga 30% chegirma» — a promise nobody made. Passes when a gift or an announcement really has that percent, or
  when the answer DENIES it («30% chegirma bo'lmaydi»). Cashback percent — the same rule.
- Real model run, 2026-12-26: with no gift it invented when gifts are given → the facts now say «ma'lumot yo'q»; the bonus sum
  equal to a catalog price was taken for an unnamed price (`ownSums`); a message without sizes got an estimate missing one rug
  (`groundedEstimate` now needs ALL sizes of the chat); Russian replies kept «so'm bonusov» (`russianMoneyWords`).

## Whose data (2026-12-26)
- Telegram: only the contact Telegram itself verified. Cabinet: the signed-in customer. **Instagram: anyone can type a number**,
  so while «Shu odammi?» is unanswered (`customer_match_check`) the AI gets no customer at all (`confirmedCustomer`,
  `identityPending`): before, a stranger who typed someone's number was told that person's debt and orders.
- The question survives closing: a new Instagram lead inherits `customer_match_check` until a person confirms it or an order is
  opened. Guard: `instagram-inbox.int.spec.ts`.

## Reply language — from the customer's MESSAGE, not the bot language
- `detectReplyLang`: Russian, Uzbek Latin, Uzbek CYRILLIC (ў/қ/ғ/ҳ and words); with no
  letters the previous message of the conversation, then the bot language. A reply in
  another script is rejected and rewritten (`language`).
- Card and buttons follow the reply language (`withBotLocale`); with Uzbek Cyrillic the
  card stays Latin (bot text is only uz/ru). A word mixing Latin + Cyrillic («tumanда»)
  → `language` reject and rewrite. (Before, a Russian writer got an Uzbek reply.)

## Price: the Air Canada rule (what the bot says is the company's promise)
- The model does NOT write a sum: it returns `estimateServiceId` + size, the SERVER
  computes (`estimateTotal`) and adds the «yakuniy summa o'lchangandan keyin» card.
- Every number in a reply must be in the data or the customer's message
  (`ungroundedNumbers`); a link is rejected — otherwise a template.
- Allowed sources: data, the customer's message, a product COMPUTED from his numbers
  (`derivedCustomerNumbers`: «3×4» → 12 — before, «3 × 4 = 12 m²» was rejected; only
  next to `m²`, else a «24 soat» promise would pass for «2 ta 3×4»), and our earlier
  replies in this conversation (the log stores the server estimate —
  `historyAnswerText`). A catalog price × quantity (a total) does NOT count.
- A small-number promise is checked too (`promiseNumbers`): a number beside percent /
  term (even ≤ 7) and one written in words («ikki soatda», «пять дней») must also be a
  PERCENT/TERM in the source — the customer's «2 ta gilam» does not justify «2 kunda tayyor».
- Rejected → the model rewrites ONCE with the reason (`retryInstruction`, total 45 s —
  `CUSTOMER_AI_TOTAL_BUDGET_MS`), logged as `retried: …`.
- Discounts and exact dates are forbidden (prompt + number check). A promo/discount the
  company WROTE (announcements, «KORXONA O'ZI HAQIDA», Q&A) is said with its terms
  (2026-11-30: the prompt allowed only «KORXONA O'ZI HAQIDA» while the announcements
  block said «only from here» — the model could hide a real promo). Leading zeros are
  ignored (`9:00` = `09:00`); the current-time line is NOT a source («14:20» must not
  pass «20% chegirma»).
- A QUALITY promise the company never wrote is rejected too (`ungroundedAssurances`,
  reason `assurance`, 2026-12-01): «xavfsiz vosita», «rangi o'chmaydi / zarar yetmaydi»,
  «kirishmaydi», «hid qolmaydi», «kafolat beramiz» (uz-latn, uz-cyrl, ru) pass only when
  that topic is in a service description, the Q&A, «o'zi haqida» or an announcement. Only
  a positive claim is caught — «kafolat haqida operator aytadi» passes. Why: in the live
  run the model said «xavfsiz vositalar, rangga zarar yetmaydi» despite the prompt ban.
- The same estimate card does not appear again (`notRepeated` — if the previous reply had
  that computation). «Sexda yuvamizmi yoki olib ketamizmi?» is forbidden (it is one thing).
- On-site price: for a service offered both ways, when the customer says «joyida»
  (`orderMode`) the estimate uses the on-site price.
- A multi-size estimate: `sizes` → `parts` («3 × 4 + 2 × 3 = 18 m²»); a size not in the
  customer's words, or a last-message size missing from the sum, drops the sum
  (`groundedEstimate`).

## The server places the button (`intent` → `ai:*` callback → an EXISTING section)
Order, prices, contact, my orders, my account — payment from the `resolvePayLink` there.
«Operator» is the «Aloqa» button AND (since 2026-11-22) an «Operator kerak» mark on the
lead + a message to the responsible ([ai-sales-agent](ai-sales-agent.md)).

## Order draft from chat — the EXISTING confirm card (stage 2)
- With `intent = order` and a linked customer the model returns `order*` fields; the server
  validates (`judgeOrderPrefill`: service in the catalog and of that type; «bugun /
  ertaga» in the customer's OWN words — `TODAY_RE`/`TOMORROW_RE`; the address INSIDE the
  customer's text, else dropped); the bot calls
  `TelegramCustomerFlowService.startOrderFromAi` → `askConfirm` — the ordinary flow's
  card and blocks (orders off, blocked chat, open request). Submit ONLY via «Yuborish»,
  through `submit`.
- **A wish alone is NOT a card** (rejected by the user 2026-11-18: to «gilam yuvdirmoqchi
  edim» the AI asked «nechta?» and also drew a card). A card only when the customer asks
  OPENLY («olib keting», «rasmiylashtiring», last message «ha» — `ORDER_GO_RE` /
  `ORDER_YES_RE`) or the service is clear AND a detail is given (count/size, address,
  day). Otherwise the AI asks one question with a «Buyurtma berish» button below; if the
  text says «tayyorladim» it is rewritten via `order_text`.
- Comment = the customer's messages in this conversation (`orderComment`, without
  greeting and «ha»; unanswered questions too — `customerWords`), not just the last.
  A saved place goes on the card with its address text. Detail = a size or a COUNT
  («2 ta»), not any digit («soat 18»). The day also from the last message («ertaga» even
  if the model said 'agree'). A guest uses the ordinary contact flow. No second new flow —
  deliberately.
- «ha», «yuboring», «да» typed while a card is open = «Yuborish» pressed (`confirmByText`,
  `CONFIRM_YES_RE`); before, the text went to the AI and a new card was drawn.

## Day off still accepts a request; the customer is told what cannot be today
(decided 2026-11-17) ONE pure function: `common/settings/customer-schedule.ts` →
`customerSchedule`, but TWO separate questions:
1. When does the OPERATOR answer — bot hours (`customer_bot_settings.hours`), closed on a
   holiday (`openNow`, `next`, reason `closedReasonText`, sentence `operatorCallText`,
   grammatical even without an hour).
2. Which day can PICK-UP happen — the workshop calendar (`attendance_rules.workDays` /
   `holidays`; `canToday` / `canTomorrow` / `earliestPickup`, note `pickupLimitText`).
Joined, a company where the operator works Sunday but the workshop rests would say
«yopiq». One missing → the other; both missing → unknown, nothing forbidden.
- Used by: the «Qachon?» step (no button for an impossible day; why and the earliest day
  in the caption, «Ertaga (dushanba)»), the «So'rov yuborildi» message, «hozir ochiq» in
  «Aloqa», AI data (`closedNote`, `pickupNote`; «so'rov HOZIR HAM qabul qilinadi») and
  the request: an impossible day (old button, Cabinet, AI draft) becomes «qo'ng'iroqda kelishiladi» in `CustomerBotRequestService.submit` via `feasibleWhen`.
- For «is it open now» call THIS function, NOT `isWithinCustomerHours` (it knows no
  holidays or workshop calendar). The Cabinet form does not yet hide «Bugun» — the server
  drops it. An old client that does not know the Q&A: `keepStoredFaq` keeps the saved one.

## Limits (in code, rolling 24 hours, from `customer_bot_ai_messages`)
- Chat 100, guest 15, company 400 (`customer-bot-ai-rules.ts`). Chat was 20 until 2026-12-08 (owner: too
  low; rejected: no limit — one person would spend the whole company's day). Guest was 5 until
  2026-11-30: a guest is a NEW prospect and a price → size → address → day talk did not
  fit 5 answers (rejected: guest = linked — an unlinked chat is cheap to create). Only an ANSWERED question
  counts toward the chat limit (`answered`); a failed/rejected one does not eat it. The
  company limit counts EVERY model call. Total attempts in a chat are capped at limit × 3
  (`CUSTOMER_AI_ATTEMPTS_FACTOR`), never above `CUSTOMER_AI_ATTEMPTS_MAX` (100).
- «Yozmoqda…» is resent every 4 s until the reply is ready (`AI_TYPING_REPEAT_MS`).
  Stops when the monthly $ on the Cleanet key runs out.
- Usage: the `AI_CUSTOMER_BOT_USER_ID` row in `ai_usage_days` (`recordCustomerBot`) —
  not in the staff list; the owner sees a «Mijoz boti» row. The log is memory (last 3
  questions, 2 hours) and a 30-day trail. Replies are NOT cached.
- **Timeout 30 s** (`CUSTOMER_AI_TIMEOUT_MS`, `LlmGenerateInput.timeoutMs`): Gemini's
  12 s JSON default was too short for a long Uzbek reply from a thinking model —
  EVERY question became «Tushunmadim» in production. Gemini JSON now counts
  `maxOutputTokens` (it was cut at 512).
- **The reason is visible** (`customer_bot_ai_messages.detail`, `GET
  /customer-bot-ai/recent`, «Oxirgi savollar» on the card): each unanswered question has
  a reason code (`model:`, `numbers:`, `config:`, `budget:`, `facts:`). An EMPTY list
  means the AI was never called (a setting). `key=` is hidden in error text.

## Testing with the real model (paid — see AGENTS.md before running)
- `npm run ai:dialogs` (`backend/scripts/customer-bot-dialogs.ts`; `-- --only <exact
  name>`, e.g. `chegirma-etiroz`, `xotira-operator`; `npm run ai:dialogs -- --channel instagram` = the
  Instagram agent path: same facts, `buildChatMemory`, `instagramReplyText`):
  multi-step scenarios through `CustomerBotAiReplyService.reply`. `--only` runs the real
  bot path: a message is written with `chat.inbound`, a reply with `outboundAi`; a line
  «OP: …» is an operator message. The monthly $ limit is disabled in the test, chats
  are `__eval_` and are deleted at the end. After a prompt/model change READ the dialogs.
- Findings fixed on 2026-11-18: wrong multi-size math; false «qabul qildik» claim
  (`claim` — only a request noun / first-person verb; «Buyurtma qabul qilindi» as a STATE
  name passes); a repeated question to a customer with an open request (`open_request`);
  operator comment twice; «robotmisan?» now answered HONESTLY «AI yordamchiman». Both
  are `CUSTOMER_AI_RETRYABLE`.
- Guard: `customer-bot-ai-rules.spec.ts` — the sum is on the server, an ungrounded number
  is rejected, guest scope, buttons, the service writes only its own log.

## Found in the paid live run of 2026-12-25 (32 dialogs, owner agreed) — fixed on the server
Recorded answers are replayed in `customer-ai-dialogs.spec.ts`. A second paid run the
same night confirmed all six and showed two new faults, fixed and covered by the spec only: the card vanished when
the kind was unknown (`judgeOrderPrefill` now accepts an item name with a day or address, or a fix right after «olib
keting»), and the m² price list repeated above the totals (`withoutPriceList`).
- **Price without a kind.** «3x4 va 2x3 qancha?» got only «qaysi turdagi?», or the model silently took «Oddiy». Now
  `estimateOptionsText` writes the total for EVERY catalog kind («Gilam yuvish (Oddiy)», «(Jun)»…) under the answer;
  sizes come from the model or, when it left them empty, from the text (`sizesFromText`; an unclear count → no sum). A kind
  the customer never named is not put on the order card either (`isGuessedVariant`).
- **Late order.** «17-dekabr tayyor bo'ladi» was said on 25 December. `customerScheduleLate` marks the fact; the prompt says
  apologise, give the state, the operator gives a new time. The order card in the bot is unchanged.
- **Address lost.** The model added a comma, the strict comparison dropped the address while the text said «qo'shdim»:
  `looseText` ignores punctuation.
- **Uzbek Cyrillic answer to a Russian customer** passed the script check: letters that exist in only one of the two
  languages now decide.
- **An open ORDER taken for an open request** («yangisini ochmaymiz» above a new card): reject `no_request`.
- **Silence on a change to an open request:** after two `claim` rejects `openRequestNoted` sends a true sentence, and the bot
  passes the message to the operator.
- Express asked, no express price in the catalog → the sum is named «(standart narxda)».

## Refused days and moved visits (2026-12-25)
- «Ertaga emas, indinga», «bugun emas, ertaga»: `withoutDeniedDays` drops the refused day first; a day the draft cannot hold
  («indinga», «juma», «послезавтра») becomes `agree`, never «ertaga».
- «Hozir kelmang, ertaga keling» from a customer with an open order is a moved visit (`movesOpenVisit`): no new-order draft,
  intent `operator`. If a new item was mentioned in the last messages it is about that item.
- «Unda bekor qilaman» with an open ORDER (`cancelsOrder`): the customer cannot cancel it (only a request), the AI once pointed to a
  button that does not exist. It asks the reason and the operator is told.
