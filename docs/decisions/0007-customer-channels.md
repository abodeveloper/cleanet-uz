# 0007 — Customer channels: bot, cabinet, SMS (decision journal)

- Date: 2026-11-30 (decisions inside carry their own dates)
- Status: accepted
- Decided by: the project owner and the product user, per the dated entries below; collected from the old
  `customer-bot`, `customer-cabinet`, `sms-kabinet-web` and `eskiz-sms-rules` agent docs during the 2026-11-30 docs split

One journal for the customer-facing channels. The rules themselves live in the area docs:
[customer-bot](../agents/customer-bot/README.md), [customer-cabinet](../agents/customer-cabinet/README.md),
[sms](../agents/sms/README.md). Each section is a decision with the alternatives that were tried or rejected,
so nobody proposes them again.

## Bot split
**Context.** One service used to serve both bots. On the platform bot `/start` looked for a customer first and then
staff; on a company bot «Yordam» / «Bekor qilish» also searched the chat in the staff table. A super admin testing
their own company's bot as a customer was recognized as staff (found by the user). The customer-chat uniqueness was
global, so company B's bot rejected company A's customer as «busy» or silently did not link the chat.
**Decision.** The platform bot is for staff only; the company bot is for customers only; no staff recognition in
the company bot; customer Telegram messages go only through the company bot; a customer chat is per company
(`(company_id, telegram_chat_id)`, migration `1792700000000-CustomerChatPerCompany`).
**Rejected alternatives.** A customer flow in the platform bot — it does not know which company the person writes
to, so a new customer could not order anyway. A fallback to the platform bot for a company without a bot — a message
from the wrong sender identity; no fallback.
**Consequences.** A company without a bot cannot reach its customers on Telegram. Customers of a no-bot company linked
through the platform bot had their chat cleared by the migration. Guard: `telegram-bot-split.spec.ts`.

## Bot profile and webhook
**Context (settings save).** The settings form is one form and every «Saqlash» sends `telegramBotUsername`. The server
used to call `clearCustomerTelegramLinks` whenever a username was GIVEN, so saving any setting (deadline, rack, hours)
disconnected ALL customers, and rewrote the bot profile to Telegram each time (`setMyName` is strictly rate-limited).
**Decision.** Act only when a VALUE changes (`botChanged`, `customerBotProfile` compared before/after). The profile text
has one place; the healer fixes the bot after deploy (it used to be written only on «Botni saqlash»); commands menu has one
source `CUSTOMER_BOT_COMMANDS` (the list used to be hard-coded in two places and new commands never reached the menu).
**Context (local environment).** A local DB held a production token: «Saqlash» locally moved the webhook to ngrok and the
server's bot stayed «in the old state» until it was saved again on the server (found by the user).
**Decision.** Outside production `webhookOwnedElsewhere` refuses to move a webhook of a bot linked to another non-temporary
host; the healer does not run locally.
**Context (greeting).** The `/start` text was identical for every company and hard-coded «Gilam va parda yuvish» — a
company that does not wash curtains promised a service it did not have.
**Decision.** The greeting STRUCTURE is fixed and the CONTENT is the company's (`welcome`, `welcomePhoto`, `descriptionRu`).
**Rejected alternatives.** Keep the global text with a toggle; a promo in another language shown as a fallback.
**Consequences.** Guards: `customer-bot-healer.spec.ts`, `customer-bot-welcome.spec.ts`.

## Restrained bot look
**Context.** 2026-11-14 the user called the bot «bachkana» (tasteless): an emoji at the start of every message
(👋 📦 🔍 📱 ⏳ 🧾 …), every fact with an emoji and a bold label («📱 Telefon: …»), the greeting repeated the menu buttons
in text, a full «Aloqa» block ended every message — the user said it was not beautiful. The order flow made a new message
per step (7–8 in the chat). The color buttons and rating buttons: 3-button rows did not fit in production and were cut;
the rating row «1⭐ … 5⭐» had unclear «3» and tiny buttons (2026-11-21 the owner showed the Oqtepa bot).
**Decision.** Headings without emoji (`head()`), ONE emoji in a heading at most, facts in a card, one green primary action,
buttons short and ≤ 2 per row, ONE flow panel edited in place, labelled rating buttons one per row, no face emoji.
**Rejected alternatives.** `icon_custom_emoji_id` (needs Premium on the bot owner). A main-menu «Ishlarimiz» button (8
buttons already take half the screen, and the menu shape would depend on whether a portfolio exists). A «bot ko'rinishi» preview
beside the contact form (halved the fields, the user found it needless).
**Consequences.** `iconLine` / `iconBullet` / `sectionPad` are forbidden in customer text (guard
`telegram-customer-copy.spec.ts`). New steps use `showPanel`.

## Rating, complaint and quality call are one job
**Context.** The rating was only written to the DB and shown nowhere; the quality call knew nothing about it: a customer who
gave 5 stars was called again the next day, one who gave 1 star and a comment was called by an operator who did not know the
problem. Code review on 2026-11-22 (with the owner) found: a complaint had neither a responsible person nor a state, one
complaint gave two notifications, a silent low rating stayed silent, numbers ignored the period, and 4 stars counted as «rozi».
**Decision.** `CUSTOMER_RATED` drives the quality call (4–5 closes it, 1–3 puts it in the queue now); a complaint is a JOB
(`quality_complaints`: responsible person, resolution, reopen); one 1–5 scale everywhere, «rozi» = 4–5; the handover check
«Hammasini joyida» closes nothing — the staff's word is not the customer's (a driver would hide an objection about his own
lateness or manners); attribution is a signal, not a penalty.
**Rejected alternatives.** Auto-closing the call from the staff's «hammasi joyida». A main-menu «Shikoyat» button.
Automatic money entry on the `discount` resolution (the text says no entry is made).
**Consequences.** Guards: `quality-bot-rating.spec.ts`, `quality-attribution-rules.spec.ts`, `quality-complaints.int.spec.ts`.

## One payment request: the staff sets the amount
**Context.** When a driver opened an advance or payment link it lived only on his screen (a QR) and the bot knew nothing.
Two bot buttons did different things: «To'lash» rewrote the driver's «20 000 Click, the rest cash» link to the whole
remainder — the driver's QR was then rejected by Click for a sum mismatch and the agreement silently broke. A URL button
carried the OLD amount after the staff changed it. An open link used to LOCK the driver's finish window and the card said
«Click to'lovi kutilmoqda» — though a customer pressing «To'lash» and not paying is normal and a link has no expiry. The
customer balance: bot and Mini App looked only at `waived_amount`, so debt was 260 000 on home and 268 000 inside the order
(found by the user). «Kechish» / «Списано» read as «debt written off» and stood above «Yakuniy summa» so it did not add up.
**Decision.** Every bot pay button passes one function (`sendPayLink`); the server decides under a lock; the button carries
the ORDER (`cpay:<orderId>`), not the link; the only exception is the customer's DELIBERATE «Hammasini to'lash»; the screen
locks only on `inProgress`; the customer sees the server balance (pending waiver subtracted); discount and waiver are one «Chegirma».
**Rejected alternatives.** Auto-sending the link to the bot (the staff agrees the sum). A URL button. Keeping a forgotten partial
link (it would force the customer to pay twice).
**Consequences.** Staff UI keeps the two concepts separate. Guards: `customer-pay-flow.spec.ts`, `click-link-state.spec.ts`,
`telegram-order-format.spec.ts`.

## Portfolio not from order photos
**Context.** The owner wanted a before/after showcase. The user: «portfolio joylash uchun qism bo'lsa bo'ldi» — a part for
placing it is enough; a customer's rug photo must not go into advertising without consent.
**Decision.** Portfolio pairs are uploaded separately in settings; never taken from order photos; metadata (GPS) is stripped
(`/uploads` is public). Social links: a LIST of kinds, not fixed fields (most companies have blank fields that bloat the form —
the user asked for the variant of adding); the NAME is stored and the URL built on the server (a free URL would let the bot link to
any site in the company's name); in the bot a social is a URL button, never text (`@navoiy.gilam` is an Instagram name that Telegram
would link as a Telegram account). The contact card shape: one row shape, no «bot ko'rinishi» (see above).
**Rejected alternatives.** Pulling photos from orders. Fixed `telegram` / `instagram` fields.
**Consequences.** Guards: `portfolio.spec.ts`, `contact-links.spec.ts`.

## Customer AI: server rules, the model only speaks
**Context.** Agreed with the user 2026-11-13; stage 3 (a live operator chat) was «hozircha qilma» on 2026-11-14 and later came
as `TelegramChatService`. The AI is the company's voice: what the bot says is the company's promise (the Air Canada rule). Findings:
2026-11-18 the AI drew an order card from a mere wish («gilam yuvdirmoqchi edim» → «nechta?» + a card) — rejected by the user; the
`ai:dialogs` run found wrong multi-size math, a false «qabul qildik», a repeated question to a customer with an open request, a doubled
operator comment, and «robotmisan?» answered «no». In production EVERY question became «Tushunmadim» because Gemini's 12 s JSON
default was too short for a thinking model on a long Uzbek reply. The AI said «operator aniqlab beradi» but nobody was notified, and
the lead stayed in «AI gaplashyapti» (before 2026-11-22). Every free message opened a lead (`chat.inbound`): a service question reached the
funnel as «keldi» and after 3 days was closed as a lost lead (owner's choice 2026-11-22: a lead only when needed). A message that arrived
while a reply was prepared got a parallel reply.
**Decision.** The server computes sums, validates every number, owns the buttons and the lead rule; the model only writes words. A draft
is the existing confirm card, never a card from a wish. Timeout 30 s. «Operator kerak» works in Telegram as it does in Instagram, and
consecutive messages get ONE reply.
**Rejected alternatives.** Letting the model write the sum. A second new order flow in chat (deliberately not written). A cached reply.
**Consequences.** A paid real-model dialog test exists (`npm run ai:dialogs`); read the dialogs after any prompt/model change. Guards:
`customer-bot-ai-rules.spec.ts`, `confirm-by-text.spec.ts`.

## Cabinet visual direction (Toza suv)
**Context.** 2026-11-22 the user and the owner agreed on a mock-up. The earlier blue → indigo → violet gradient looked like «technology», every
company looked the same, and emoji icons rendered differently on each phone.
**Decision.** Deep water blue or the company's own color; no gradients, glass or emoji icons; richness from pictures (realistic volumetric
stage scenes since 2026-11-23); header with the logo on white, a useful greeting, no customer photo (time-of-day greeting «Xayrli tong» is
meaningless at night); menu of 5 places with «Profil» (until 2026-11-22 «Men» — rejected as unclear); «Aloqa» shows EVERYTHING (every number,
every social with its full `@name`; two columns truncated); every step of the order form is optional (as in the bot — the operator calls anyway,
forcing would make a customer pick something without thinking); the brand color arrives with the first response and is cached (2026-11-27, owner:
«avval ko'k, keyin o'z rangi»); code entry and sign-in in a CENTERED window (2026-11-28, owner: «pastda juda qisilib qolyapti»).
**Rejected alternatives.** The gradient; stars, speed lines and a toy house in scenes; an AI chat in the app («Savol berish» closes the app and
returns to the bot chat); a «Baholarim» section; showing another workshop's before/after; a reward promise in «Do'stlarga tavsiya qilish»; the washing
method in text («qo'lda yuvamiz» — strictly rejected by the user).
**Consequences.** Guards: `brand-color.spec.ts`, `customer-stage-scene.spec.ts`, `customer-app-locales.spec.ts`.

## Kabinet in a browser: phone + SMS or a Telegram ticket
**Context.** A customer without Telegram must reach the cabinet (2026-11-24). On 2026-11-26 the owner REPLACED the earlier «a new person does not sign
up in a browser» decision: sign-in and sign-up are two methods (phone + SMS code, and a free Telegram ticket). 2026-11-27 Eskiz agreed a template for the
login code: ONE platform template with the company name as the variable part (the earlier «a template per company» was removed, table
`company_sms_templates` dropped, migration `1793790000000`) because each company has its own app. 2026-11-27 the owner asked «nega faqat Telegram orqali?» —
a different-number sign-in inside Telegram; and «alert ishlatish to'g'rimi?» — a confirmation in the cabinet's own window.
**Decision.** Phone + SMS code for every number with an identical answer (no leak of who is a customer); a Telegram ticket with a nonce; one session path;
a session on the server (60 days — every login is a paid SMS).
**Rejected alternatives.** Choosing the company by number (would reveal a stranger's number). The Telegram «Login Widget» (a domain per bot in BotFather).
A template per company. The browser `confirm` («app.cleanet.uz says») and Telegram `showConfirm`. WebOTP on Android (not added to the agreed text).
**Consequences.** The login-code SMS currently still uses a temporary fallback (open debt — see [customer-sms](../agents/sms/customer-sms.md)).
Guards: `web-login-rules.spec.ts`, `customer-app-login.int.spec.ts`.

## Promo SMS is a separate path, only to people who agreed
**Context.** 2026-11-28 Eskiz support said promo SMS is possible through «Mening matnlarim» on a separate tariff; the owner's follow-up message was
«qo'shimcha shartnoma kerak emas» (not a written confirmation; contract 2.10 bills all sent SMS). Measured read-only on 2026-11-29: Eskiz charges the
no-VAT list price from the balance (Ucell 160, Uzmobile 145; a September advertisement — 340); these numbers age (the contract price table is in
[eskiz-sms-rules](../agents/eskiz-sms-rules.md)). The user and owner decided on 2026-11-29 that the xabarnoma is NOT part of announcements: an announcement sits in the
cabinet and bot, the xabarnoma is a one-time paid distribution, and one form would confuse people.
**Decision.** Promo SMS goes only through `modules/promo-sms` to people with `promo_sms_consent_at`, never through service templates; a separate page
`/promo-sms` with three parts (texts, distribution, result); consent is asked in three places, with the operator's checkbox checked by default (the owner's decision).
**Rejected alternatives.** One form for announcement + SMS; a «Rad etish» line in the text (owner: opt-out is the cabinet switch and the card's
«SMS yubormaslik»); bulk marking of consent; a draft state for distributions.
**Consequences.** Not built: VAT, an incoming-SMS («STOP») API (Eskiz has none), Click top-up is still OFF. Guards: `promo-sms-rules.spec.ts`,
`promo-sms-audience.spec.ts`, `customer-sms.spec.ts`.
