# Customer AI as a sales agent: handoff, leads, memory, Instagram

Applies to: `backend/src/modules/telegram-bot/telegram-chat.service.ts`, `backend/src/modules/telegram-bot/telegram-media.ts`, `backend/src/modules/customer-bot-ai/customer-bot-ai-learning.service.ts`, `backend/src/modules/meta/instagram-ai-agent.service.ts`, `backend/src/modules/order-requests/request-inbox.ts`, `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.ts`, `backend/src/modules/telegram-bot/customer-bot-ai-reply.service.ts`, `backend/src/modules/telegram-bot/kabinet-ai-chat.service.ts`, `frontend/src/pages/customer-app/ask.tsx`
Guard specs: `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.spec.ts`
Last verified: 2026-12-26

Read before touching «Operator kerak», the lead (request) rule for AI chats, chat
memory, consecutive messages or the Instagram AI agent. Facts, price checks and limits
are in [ai-guards](ai-guards.md). The lead inbox UI belongs to the leads docs; the rule
for WHEN a chat becomes a lead lives here. Rationale:
[ADR 0007 — customer AI](../../decisions/0007-customer-channels.md#customer-ai-server-rules-the-model-only-speaks).

Both channels (Telegram and Instagram) follow ONE sales policy (analysis of 2026-11-22).

## Style (`salesStyleRules`), now in Telegram too
- Answer first, then ONE question/offer that moves toward an order; do not repeat the
  same offer in a row; on an objection — understand + benefit; when the customer hesitates
  — no pressure; another service may be offered once per conversation.
- Before, the style existed only on Instagram.

## Express vs standard (2026-12-01)
Owner asked whether the AI explains «tezkor» vs «standart». It did not: only the standard
lead time reached the AI, so every «tezkor bormi?» was handed to the operator.
- `expressFactsText` (fact line): express and standard lead days side by side — from the
  same timings as `leadDaysFor` (`expressLeadDays`, capped at standard). Said only when
  express is really faster, auto-promise is on and the company washes in the workshop
  (on-site has no type — orders docs). Otherwise «operator aniqlaydi».
- Express price (2026-12-01, owner): when the catalog has `Service.expressPricePerUnit`,
  the service line reads «standart X · tezkor: Y» (prompt only) and `expressFactsText` points to it;
  `estimateTotal` uses it when the model sets `orderType` 'express' (the line says
  «(tezkor)»). No express price on any workshop service → the AI never names one
  (an empty column on a new field may mean «not entered», not «same price»). The AI
  never says it «marked» an order express; the customer's words reach the operator in
  the request comment.
- Sales order when express prices exist (owner, 2026-12-01: «avval tezkor va standart
  tarif borligini, farqini, keyin narxlarni aytsin»): one sentence «two tariffs», one
  sentence on the difference (lead days), then the «standart / tezkor» list, then «which
  suits you?». Standard is never belittled — the difference is only the deadline.
- An AI request where the CUSTOMER's own words ask for express (`orderType` 'express' and
  an express word in their text — the model's guess alone is not enough) starts its comment
  with `EXPRESS_COMMENT_MARK`; since 2026-12-08 the request also keeps
  `order_type` when the service has an express price. The bot «Narxlar» list and the Cabinet price tiles show «tezkor: …» next to
  the workshop price (`formatServiceCatalog`).
- Live run on DeepInfra (2026-12-01): the model ignored the tariff order until the rule
  became «MAJBURIY» with numbered parts, and it never returned the optional `sizes` field
  (multi-size estimates vanished) — `sizes` is now `required` in `customerAiSchema`. A short
  «ha, yuboring» / «ha, olib keting» no longer lands in the request comment (`orderComment`).
- The customer's own open orders carry «(tezkor)» / «(shoshilinch — navbatda birinchi)»
  (the bot card shows both too). «Shoshilinch» from a customer means express.

## Add-on services (2026-12-08, owner)
«Solib berasizlarmi?» had no answer: the facts did not carry `services.addons`.
- Facts: one «QO'SHIMCHA XIZMATLAR» block, equal add-ons on one line with their services (`addonFactLines`). No
  add-ons in the company → neither the block nor the prompt rule exists (a condition lives in code).
- The model only NAMES what the customer wants (`addonNames`, required in the schema). The server keeps it when the
  catalog has it AND the customer mentioned it themselves (`mentionsAddon`, uz-latn / uz-cyrl / ru) — an add-on is
  money, like express.
- The model never adds two prices: the sum is not in the facts, so the number guard rejects it. `estimateTotal` adds
  the add-on to the unit price and names it («Gilam yuvish + Solib berish»).
- The draft carries `addons` and `express` to the Cabinet form, the bot confirm card (with the price, before
  «Yuborish») and the Instagram lead. `EXPRESS_COMMENT_MARK` stays: a service with no express price keeps no type.
- Not offered unasked — «one new idea per reply». The bot's step form still does not ask for add-ons.
- Not checked with a live model (`ai:eval` is paid and needs the owner's approval).

## Price answers name the item; one new idea per reply (2026-12-01, owner)
Owner, live bot: «Sizlarda narx qanday» got «Standart — 1 m² uchun … / Tezkor — narxni
operator tasdiqlaydi» (no item, and a tariff line for a company with no express price),
then sexda/joyida on top — «gilammi, palosmi, divanmi — javoblar chalkash».
Cause: the MAJBURIY tariff block and its example had no service name, the model applied
it even when its condition was false, and it fought the «price list» rule.
- `priceRules` — ONE price rule: a service name next to every price; item not named and
  several services → named list (standard price) + «Nimani yuvdirmoqchisiz?», no tariff or
  sexda/joyida in that reply; at most one new idea per reply.
- The tariff part (and its example) is added only when `hasTariffs` (some workshop
  service has `expressPrice`); the TEZKOR rule only when `hasExpressInfo`. A condition
  lives in code, not in the prompt text.
- Server guard `unnamedPrice` (reject `unnamed_price`, uz-latn only): a catalog price
  with no service name in the answer OR the question → one rewrite; on the second attempt
  the answer goes anyway (silence is worse than an unnamed price).
- Objections («qimmat», «boshqa joyda arzon»): a step list, not a quoted phrase (the model
  copied «Tushunaman, narx muhim» every time); benefits only from fact lines, competitors
  never belittled. «nimaning narxi?» / «tushunmadim» → say it simpler, add nothing new.
- Rejected: one more MAJBURIY rule — the prompt is already dense and the model skips
  conditions inside it.

## Knowledge beyond sales (2026-12-01, owner)
Owner: «mijoz qarzini to'lash, mini ilovadan foydalanish, sifat, korxona haqida (tajriba,
joylashuv) so'rashi mumkin — AI tayyor bo'lsin». Before, the facts had only the debt SUM:
«qarzni qanday to'layman?», «kabinet qayerda?», «necha yildan beri ishlaysiz?» went to the
operator or the model invented a button name / a «10 yillik tajriba».
- `howToLines` (Telegram only — Instagram has no buttons): how each thing is done in the bot
  and the Cabinet, button names as in `customerKeyboard` / `CUSTOMER_COPY`. A line is written
  only for what the company really has: Kabinet (`customerAppUrl` is HTTPS), online Click
  (`isCheckoutReady`), «Ishlarimiz» (published portfolio). A guest gets «Raqamni ulashish» first.
- Debt: due date and overdue days next to the sum (`debtDue`, `debtOverdueDays` — the same
  `overdueDays` as the Cabinet); with online Click the line says intent pay (`payButtons` already
  lists closed-order debt). A payment method not in the facts (card transfer, Payme) is never
  said to exist.
- Company: `experienceOf(ai.foundedYear)` puts BOTH the year and the number of years in the facts
  so «11 yildan beri» passes `ungroundedNumbers`; not entered → the facts say «yil yoki raqam
  aytmang». `ai.landmark`, the map point, social NAMES (links stay on «Aloqa»), the customer
  rating — ONE calculation with the Cabinet (`companyRatingSummary`, ≥ `RATING_SUMMARY_MIN`, 365 days).
  The Cabinet tagline joins `aboutText`.
- Prompt rules: complaint — apology, ONE question (which order / item), operator; rewash,
  discount, refund are never promised (the owner resolves — rating-quality doc). Quality —
  only from descriptions / Q&A / about, never «100%». Company facts and «how do I» — only from
  the facts.
- Owner input: «AI biladigan narsalar → Korxona haqida» (year, landmark) and one-click suggested
  questions under the Q&A (the owner writes the answer; an empty answer is dropped by
  `sanitizeFaq`). `keepStoredFaq` keeps the new keys when an old form saves `ai` without them.
- Live run (2026-12-01, DeepInfra): the model put bot buttons «inside» the Cabinet (the
  `howToLines` header now says emoji buttons are the BOT menu), said «boshqa filialimiz yo'q»
  (now: not in the facts → operator, «no branch» is not said either) and promised colour
  safety (server guard `ungroundedAssurances` — ai-guards doc).
- Rejected: free-text «experience» (the model would repeat any number written there as a promise);
  ready-made ANSWERS for quality questions (guarantee, chemicals, rewash differ per company —
  a generic answer would be a promise the company did not make).

## Learning loop — the owner approves (2026-11-30, owner's choice)
Owner: «AI o'zini o'zi yaxshilab borishi kerak (RAG?)». Company knowledge is small
(catalog, Q&A ≤ `CUSTOMER_BOT_FAQ_MAX`) and goes into EVERY prompt in full, so retrieval
was not the gap — the missing piece was a loop back from conversations.
- `CustomerBotAiLearningService.daily` (04:20 Tashkent, AI-enabled companies;
  `runNow` — «Hozir tahlil qilish», once per `LEARN_MANUAL_COOLDOWN_MINUTES`): material
  of `LEARN_DAYS` — an operator reply written from Cleanet (Telegram `sent_by_id`,
  Instagram non-AI out) with the customer messages before it, plus questions the AI did
  not answer / handed off (no answer). The model drafts ≤ `LEARN_MAX_SUGGESTIONS` Q&A;
  the SERVER checks them (`judgeSuggestions`): evidence index required, no phone / order
  number / link / handle, no duplicate of the Q&A or of 90 days of suggestions (rejected
  ones too), an answer only if a source had an operator answer (else empty — the owner
  writes it). Stops while `LEARN_PENDING_MAX` wait.
- Table `customer_bot_ai_suggestions`; owner only (`@Roles` COMPANY_ADMIN) approves with
  edits → appended to `ai.faq` under a row lock; reject only marks. The settings form is
  refreshed from the reply (`CustomerBotSuggestionsCard` in `CustomerBotAiCard.tsx`) — otherwise the
  next page save would drop the added item.
- Rejected: auto-learning (an operator's one-off «sizga 10%» would become a promise to
  everyone); real retrieval (RAG) — revisit when the Q&A outgrows the prompt.

## Tone, prices, service types (2026-11-30)
Owner: «muomala madaniyati o'xshamayapti», prices and «sexda / joyida» told clumsily,
every reply ended with «gilam bo'yicha savolingiz bo'lsa…».
- No generic closing: the prompt forbids it AND the server drops it
  (`withoutFillerClosing`, last sentence only, never a sentence with a digit or the only
  sentence). Rejected: prompt-only — the model kept adding it.
- Price / service list: one service per line («• … — 1 m² uchun … so'm»), ≤ 6 lines; the
  1–3 sentence limit does not apply to it.
- Service types in customer words, also in the catalog lines of `factsText`: «sexda —
  olib ketamiz», «joyida — yuvuvchi uyga keladi». «usta» is never said («yuvuvchi»,
  owner 2026-11-23) — it was still in the prompt.
- Style examples (NAMUNA) in the prompt have NO digits: a number in an example would be
  copied and then rejected by `ungroundedNumbers`.

## «Operator kerak» in Telegram too (`TelegramChatService.handOff`)
- Message `bot_ai_handoff` — to the responsible / `forLead`, with the question text.
  Triggers: AI intent `operator` (discount, complaint, does not know), a limit hit, or no
  answer possible.
- Before, the AI said «operator aniqlab beradi» but nobody was notified and the lead
  stayed in «AI gaplashyapti».
- The mark does NOT stop the AI (the Instagram rule); `failed` / `limit` are cleared on
  the next good reply (`clearAiFailure`).
- The Operator button («Aloqa») and the lead mark + message to the responsible: since
  2026-11-22.
- Section name in the source: «Sotuvchi agent» («Sales agent») — the 2026-11-22 «Operator kerak» mark with a message to the responsible lives here (before, the request was not queued).

## The mark = «Javob kutmoqda» (`aiHandoffWaitingSql`, both channels)
- Holds even if the AI wrote later. It ENDS when: an operator writes (mark cleared), a
  `first_contact_at` / `handled_at` appears after the mark, or «AI'ga qaytarish». «Olish»
  does NOT end it.
- Because the AI is active it does NOT fall into automatic dispatch (dispatch does not
  take an AI conversation). In the response `aiHandoffAt` is now top-level (the bot too);
  the screen's `requestState` reads it. (The inbox side belongs to the leads docs.)

## Telegram memory — from the conversation (`telegram_chat_messages`)
- 7 days / 20 messages, `buildChatMemory` — the SAME function as Instagram. Operator
  messages are tagged «(Operator)», `operatorSaid`, `continuing` (no re-greeting).
- Before, it was the AI log: 2 hours / 3 questions. No conversation → the old log path.

## Who the customer is — history beyond the 7-day memory (2026-11-30)
Owner: «murojaatni yaxshi qilmayapti, eski chatlar va mijoz holatidan kelib chiqib javob
berishda qiynalyapti». Before, the AI knew only the COUNT of completed orders and the last
7 days of chat; a customer writing after two weeks was a stranger.
- Name: the messenger name (`profileName` — Telegram `first_name` now too) sits next to
  the database name; the prompt says first name only (the database often has the surname
  first), no «aka/opa» guessed from a name.
- `lastOrder` (`lastOrderFactsText`): number, day, services, item count, total — grounded
  numbers, the AI may say «o'tgan safar gilam yuvdirgan edingiz».
- `lastRequest` (`lastRequestFactsText`, 90 days, not converted, newer than the last
  order, hidden while a request is open): how it closed and why — marked INTERNAL, never
  said to the customer, only used (price reason → stress value).
- `pastChat` (`pastChatText`, `TelegramChatService.pastChat`, Instagram
  `conversationMemory`): the customer's OWN lines 7–90 days old (`PAST_CHAT_DAYS`,
  `PAST_CHAT_LINES`), small talk dropped. Rejected: old AI/operator replies — an old price
  or promise would become a number source and be repeated as current.

## One person, one memory (2026-12-26, owner)
`otherChannelRows` adds the bot chat, browser Cabinet and Instagram of the SAME customer to `aiMemory`, `conversationMemory` and
`pastChat`, so the AI does not ask again. Only as HISTORY («(Instagram'da) …»), never as the current question; at most
`OTHER_CHANNEL_MESSAGES`; only confirmed Instagram accounts, both ways. Guard: `person-memory.int.spec.ts`.

## A lead only when needed (owner's choice, 2026-11-22; `leadNeedOf`)
- `sales` — order intent, prices, estimate, draft. `human` — operator intent, AI could
  not answer, limit, AI off. The rest (order status, payment, contact, greeting,
  «rahmat») — NO lead is opened.
- Before, every free message (`chat.inbound`) opened a lead: a service question reached the
  funnel as «keldi» and after 3 days closed as «bog'lanib bo'lmadi» — a lost lead.
- The conversation is saved anyway (`request_id` empty); when a lead is opened later,
  the last 7 days of lead-less messages attach to it. An open lead gets the new message as before.
- **A new person's question is a sale** (`leadNeedOf` → `existingCustomer`,
  `isExistingCustomer`): a plain question from someone with no order («gilam yuvasizlarmi?»)
  is a lead too (before, only price/order counted and such a prospect vanished).
  Greeting / thanks (`SMALL_TALK_RE`) and a guest's «buyurtmam qayerda?» — NOT a lead.

## Instagram follows the same rule (`InstagramAiAgentService.claimLead` / `dropIfNotLead`)
- Structure forces a lead row on the first DM, but with AI on and text present the «yangi murojaat» message is DELAYED: after the AI reply — if a sale, `instagram_request`
  (inbox `notifyNewLead`, once, key `igLead:<id>`), if a person is needed, `handOff`.
- A non-lead, human-untouched request (number, ad, service, address, comment, no
  responsible) is DELETED; the conversation stays without `request_id` and attaches to the
  next lead (`store`). A customer who writes a number or comes from an ad is a lead. AI
  off or image only — immediately, as before.
- **Payment LINK on Instagram** (no buttons): for intent `pay` the server appends «To'lash
  № N, summa: <link>» (`CustomerBotAiReplyService.payLinks` → `payButtons` +
  `resolvePayLink`, same rule as the bot, ≤ 3). The model writes no link (rejected).
- **Phone correction is the SERVER's** (`phoneFromMessage`, `findUzPhones`): the last
  NOT-RETRACTED number («76 emas, 77» → 77; before, the first — the mistake — was taken);
  two numbers separated only by a space are split; partial correction («uzr, oxiri 77» —
  only with a correction word and a known number); several messages in a row. The number
  updates on EVERY incoming message (`InstagramAiAgentService.syncPhone`, inbox
  `afterStore`) — also when an operator took the lead or the AI is silent; before, only
  when the AI answered.

## A Telegram voice message is heard and answered (`hearVoice`, 2026-12-25)
Owner: «mijoz bilan gaplashish … hammasini yaxshila». Before, a voice message always went to the
operator with «write it as text», though many customers never type.
- `CustomerBotAiReplyService.hearVoice` → `CustomerBotAiBridge.hear` → `CustomerBotAiService.hear` →
  `SpeechToTextService` (the staff dictation path; same provider and key). The text then goes the ordinary
  free-text way: lead, `leadNeedOf`, estimate, draft card.
- **Order matters:** length and size (`CUSTOMER_VOICE_MAX_SECONDS`) → daily question limits, key, monthly $ →
  `CustomerVoiceQuota` (taken BEFORE the download, so a burst cannot pass it) → download → model. The
  quota lives in process memory; counting log rows was rejected: a row is written after the money is spent.
- **Transcribed BEFORE `chat.inbound`** — the AI reads the question from the conversation (`aiMemory`). The line is
  stored with `voiceChatText` («🎤 …»: staff see it was heard, not typed); memory strips the mark.
- **The customer sees what was heard** (`CUSTOMER_COPY.voiceHeard`) before the answer: a misheard size becomes a
  server price, so they must be able to correct it.
- **A heard text never reaches buttons, `confirmByText`, the flow steps or phone linking** — a misheard «ha» must not
  send an order. Rejected: treating a voice «ha» as «Yuborish».
- Numbers: `CUSTOMER_VOICE_HINT` asks for digits, `spokenSizesToDigits` fixes the rest («uchga to'rt» → «3 ga 4») —
  `groundedEstimate` looks for digits in the customer's words.
- Operator handles the chat → the operator gets the text, the AI stays silent. Not heard (AI off, too long, provider
  error, noise) → the «person needed» path below with the honest reason (`VoiceMiss`); the owner sees it as
  `voice: …` in «Oxirgi savollar».
- The audio goes to the speech provider and is NOT stored. Only `voice` — a sent `audio` file or `video_note`
  is still «person needed». Photos are not seen yet.

### Instagram voice (2026-12-25)
- `InstagramAiAgentService.readMedia` runs before the answer: the text is written into the SAME message row (time and
  order kept), then it is an ordinary message. The file comes only from Meta hosts (`isMetaMediaUrl`, each redirect
  checked) — the link arrives in a webhook body.
- What was heard stands on top of the answer (`withHeard`), not in a separate message: a separate one would count as
  «answered» if the model then failed.
- A phone number is taken only from TYPED text (`syncPhone`): one misheard digit links a stranger's account.
- A lead that started with a voice message is never dropped (`dropIfNotLead`): its «new request» notice has already gone.
- **Fixed:** a photo or an unheard voice in the MIDDLE of an AI talk got silence from both sides — the AI skipped it
  and `handlesAlone` suppressed the operator notice. Now `forwardMedia`: «Operator kerak» + `holdingMessage`.
  Stickers and shared posts are not a question (`hasRealMedia`).

### Kabinet microphone (2026-12-25)
- `AskScreen` shows a microphone while the field is empty; the recording becomes TEXT in the field
  (`KabinetAiChatService.voice`), the customer reads, corrects and sends it himself. Rejected: sending at once — here,
  unlike a messenger, the text can be corrected first. Same limits and key as the bot; nothing is stored.
- One recorder for staff and customers: `useVoiceRecorder`; only the transcribe call differs.

## Unheard voice, photo, video, file in Telegram = «person needed» (`mediaKindOf`, 2026-11-30)
- Before, a text-less message got «Buni tushuna olmadim»: not saved, no lead, no
  operator — the customer who sent a carpet photo or a voice question vanished.
- Now (`TelegramCustomerBotService.forwardMedia`): a line goes to the conversation
  (`mediaChatText`; the caption is appended), a lead opens (`ensureLead`), «Operator kerak» (`handOff`; already marked —
  `notifyOperator`), and the customer is asked to write the question as text
  (`CUSTOMER_COPY.mediaForwarded`). Operator already handling — the usual forward path.
- **Photo (2026-12-25, `lookPhoto` / Instagram `readMedia`):** the model turns it into one short sentence stored as
  «🖼 Rasmda: «…»» + the caption, and the AI answers. The sentence is a guess, not the customer's words:
  `withoutPhotoNote` cuts it before the size, price and phone checks. Rejected: sizes or a price from a photo.
- **The operator opens the file in the conversation** (`ChatMedia`, `TelegramChatService.media`): only Telegram's
  `file_id` is kept (`chatMediaOf`), the bytes come from Telegram on request — no storage, no migration. HTML/SVG are
  download-only (`mediaHeaders`). Over 20 MB — «Telegram'ning o'zida oching». Stickers stay «tushunmadim».

## A reply draft for the operator (`operatorDraft`, 2026-12-25)
- «AI javob yozsin» in the composer (Telegram and Instagram) — only while a person leads the talk and the company AI is on.
  The same facts, price checks and limits as the customer AI; `OPERATOR_DRAFT_RULES` make it speak as the operator and
  leave «[vaqtni yozing]» where a fact is missing. Nothing is sent: the text lands in the field, a bracket left blocks
  sending. In the owner's journal the row starts with «(Operator uchun qoralama)». Rejected: sending it automatically.

## A rejected answer is trimmed, a claim is kept (2026-12-25)
- Twice rejected used to mean silence, though one sentence of four was wrong: `withoutBadSentences` drops only that one and
  judges the rest again (journal detail «trimmed»). «Operatorga yetkazdim» (`saysPassedOn`) always really notifies.

## Notes next to the question (`dialogNote`, 2026-12-25)
- Real-model talks: the AI re-asked a size already given («3×4, to'g'rimi?»), listed the same benefits at every price
  objection, and at 03:36 said «bugun kech bo'ldi». A short note beside the question is followed better than one more
  general rule: known sizes, a REPEATED price objection, night with the working day still ahead.
- «Rahmat» while the prepared request is not sent: the AI reminds to send it instead of «ertaga olib ketamiz».
- **Language and script** (`detectReplyLang` with the talk's previous language): «Чилонзор 5» stays Uzbek Cyrillic (it was
  read as Russian and the customer got no reply), «privet skolko stoit» is Russian. Server-added lines follow the script
  (`inScript`). `orderComment` drops bare questions («necha kunda tayyor»).
- Pickup and delivery have no separate fee in the system; an addon such as «Yig'ib olish» is not one.
- The same estimate is not shown twice: `estimateSaid` ignores the apostrophe kind («so‘m» on screen, «so'm» in the
  calculation) — before, the check never matched.

## Consecutive messages — ONE reply (`aiBusy` / `aiAgain`)
- Per chat, in PROCESS MEMORY (a single server). A message that arrives while a reply is
  being prepared goes to the conversation; then ONE reply to all (unanswered messages
  within 15 minutes / up to 5; if none remain the model is not called — `'nothing'`).
- The AI reply is written with the moment the conversation was READ (`readAt`, Instagram
  too) — else a message that arrived while thinking would land before the reply and go
  unanswered. Before, each message got a parallel reply.

## Kabinet in a browser — the third channel (2026-12-07, owner: «Ha, qur»)

- A customer WITHOUT Telegram opens the Kabinet in a browser; «Savol berish» there opens the AI chat
  (`AskScreen`, route `ask`) when the company's «AI sotuvchi» is on. Inside Telegram it still returns to
  the bot chat — one conversation place (cabinet doc «No AI chat in the app»). Rejected: the chat in the
  Telegram Mini App too — the talk would split in two.
- Same AI, facts and limits as the bot (`CustomerBotAiReplyService.kabinetAnswer`, channel `kabinet`):
  the prompt names Kabinet sections (`kabinetHowToLines`), never bot buttons; order rules are
  `KABINET_ORDER_RULES` — the customer sends the request himself in the Kabinet form.
- Buttons under an answer are Kabinet screens, chosen by the server (`kabinetActionsFor`): «Buyurtma
  berish» opens the form prefilled with the AI draft and the measured sizes (`estimateToForm`); «To'lash»
  only with online pay and a payable sum. Usage counts as the customer bot (`recordCustomerBot`).
- Screen copy (2026-12-07, owner: «avtomatik javob, operator qo'ng'iroq qiladi» was wrong to show):
  the header is the company name only — «Onlayn yordamchi · darhol javob beradi» was removed too (owner:
  «nega kerak»); the home card and the contact row both say «Yordam kerakmi?» (owner's pick), not «Savol berish». Sample questions come from the
  customer's own state (`suggestionsFor`: active order number, debt), never a status question to a
  customer with no order. The answer text is stored as is; the screen only lays it out
  (`parseAiText`): the server's estimate lines become a separate block with the total large.
- Chat layout (2026-12-08, owner: «tepa qismi chatga o'xshamayapti»): a compact sticky messenger header
  (back · company name · call, no logo — owner 2026-12-08; «yozilmoqda…» fades in under the name while waiting and the name never moves, the bubble is dots only; the wait lives in the query cache (`useAiWait`), not the screen — leaving and returning mid-answer lost it), day separators
  («Bugun», «Kecha», date). The time sits on the message's last line and one person's consecutive messages
  form a tight group. The last AI answer's buttons and form draft are saved with it
  (`TelegramChatMessage.extra`) and returned by `status()` while that answer is still the last
  message and younger than `KABINET_EXTRA_TTL_MS` — the AI says «press the button below», so a
  reopened chat must still show it. Older answers get no buttons (price or debt may have changed).
- The conversation lives in `telegram_chat_messages` under `kabinetChatId` (`kabinet:<customer>`): memory,
  `leadNeedOf`, «Operator kerak», «AI'ni to'xtatish» are the bot's. The lead is `bot_chat` with
  `via = 'app'` (inbox label «Kabinet»). Nothing is ever sent to Telegram for this key
  (`isKabinetChat`): the thread returns `canReply = false`, `reply()` refuses, the operator CALLS
  (no browser push — rejected: operator typing into the web chat, the customer would not see it).
  A Kabinet form request fills that lead (`aiChatId` in `CustomerBotRequestService.submit`), so one
  person keeps one murojaat with the chat history.
- An AI chat lead (`bot_chat`) is NOT the customer's «open request» in `customerFacts` — before
  2026-12-07 it was, so after the first sales answer «Buyurtma berish» disappeared (bot and Kabinet).

