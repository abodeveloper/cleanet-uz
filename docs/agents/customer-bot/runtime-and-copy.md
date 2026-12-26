# Customer bot: runtime, copy and message design

Applies to: `backend/src/modules/telegram-bot/**`, `backend/src/modules/companies/customer-bot-healer.ts`, `backend/src/common/settings/customer-bot.ts`
Guard specs: `backend/src/modules/telegram-bot/telegram-bot-split.spec.ts`, `backend/src/modules/telegram-bot/telegram-customer-copy.spec.ts`, `backend/src/modules/telegram-bot/order-flow-panel.spec.ts`, `backend/src/modules/telegram-bot/telegram-customer-format.spec.ts`, `backend/src/modules/companies/customer-bot-healer.spec.ts`, `backend/src/modules/notifications/notification-activity-coverage.spec.ts`
Last verified: 2026-12-26

Read before touching bot text, buttons, the order flow, webhook setup or saving bot
settings. Terms follow [glossary](../glossary.md). Rationale: [ADR 0007](../../decisions/0007-customer-channels.md).

## Two bots, two audiences (never mix)
- The Cleanet (platform) bot serves STAFF only (`telegram-bot.service.ts`). The
  company bot serves CUSTOMERS only (`telegram-customer-bot.service.ts`). The entry
  point (`handleUpdate`) is chosen by runtime.
- In the company bot staff are NOT recognized: the owner is an ordinary customer there.
- The platform bot has no customer flow. A non-staff person gets «korxonangiz botiga
  yozing» (`COPY.platformNotStaff`). The platform bot does not know which company
  the person writes to.
- Customer Telegram messages go ONLY through the company bot (`TelegramChannel`).
  A company without a bot sends no Telegram message; there is NO fallback to the
  platform bot.
- Customer chat is per COMPANY: index `(company_id, telegram_chat_id)`, every lookup
  carries `companyId`. One person may be a customer of several companies.
- Migration `1792700000000-CustomerChatPerCompany` replaced the index and cleared the
  chat of customers of companies with NO bot (linked via the platform bot).
- Why: [ADR 0007 — bot split](../../decisions/0007-customer-channels.md#bot-split).

## Copy: one file per audience
- Customer text and buttons live in ONE file: `telegram-bot/telegram-customer-copy.ts`
  (`CUSTOMER_COPY`, `cbtn`, `matchCustomerButton`). Staff text: `telegram-copy.ts`
  (Uzbek). Mixing them gives a Russian-speaking customer a half-translated bot.
- Button copy table: `CBTN` / `cbtn` in the same file; a button is matched in BOTH
  languages (the old keyboard may stay on screen after a language switch); old
  captions are kept in `aliases` because a customer's phone may show an old keyboard.

## Language is context, not a parameter (`telegram-locale.ts`)
- Every update runs inside `withBotLocale`; text is `L('uz', 'ru')`.
- The choice is stored in `telegram_chat_prefs` — NOT in the session (cleared after
  every action) and NOT on the customer row (a guest with no row also chooses).
- Not chosen: Telegram's language. The platform (staff) bot is always Uzbek.
- Customer NOTIFICATIONS: the router gives `{uz, ru}` (`meta.textRu`),
  `TelegramChannel` picks by chat language. SMS is Uzbek.
- This is the BOT language only (uz/ru). The cabinet language (`app_locale`, five
  values) is separate — see [cabinet screens](../customer-cabinet/screens-and-announcements.md).

## Settings: `companies.customer_bot_settings`
- JSONB, `common/settings/customer-bot.ts`: `ordering`, `rating` (default **true**),
  `hours` (null = not set), `ai` (see [ai-guards](ai-guards.md); `enabled` default OFF).
- `rating: true` is a deliberate exception to the general "defaults keep today's
  behavior" rule: it changes no flow, it only adds a record. Defaults change only
  by that rule elsewhere; here only the values are listed.
- UI: «Sozlamalar → Mijoz boti → Buyurtma va vaqt» (`CustomerBotFeaturesCard`); `hours`, `staffName` and `ai.nudge` —
  «Ish qoidalari → Murojaatlar» (`LeadRulesCards`, 2026-12-27).
- Greeting, portfolio and contact settings: [profile-content](profile-content.md).

## Saving settings must not disconnect customers
- Disconnecting the bot is its own action («Ulanish → Uzish», `disconnectCustomerBot`) and
  keeps the bot description (2026-12-23). Before that an empty username nulled
  `telegramBotDescription`, so a company WITHOUT a bot lost the text on every save.
  «Qayta ulash» — `POST /companies/me/telegram-bot/reconnect` (`reconnectMyBot`) re-links
  with the stored token; «Saqlash» with nothing changed never did that.
- The settings form is ONE form and every «Saqlash» sends `telegramBotUsername`.
  Never call `clearCustomerTelegramLinks` because a username was merely GIVEN.
- Act only when a VALUE changed: `botChanged` (token or username). The bot profile
  is compared before/after through `customerBotProfile` (Telegram's `setMyName` is
  strictly rate-limited).
- Why: [ADR 0007 — profile and webhook](../../decisions/0007-customer-channels.md#bot-profile-and-webhook).

## Command menu, healer, local environment
- Commands menu has ONE source: `CUSTOMER_BOT_COMMANDS` (uz + ru). `companies.service`
  writes it on save and `CustomerBotHealer` on server start.
- After deploy the bot heals itself (`CustomerBotHealer` → `CompaniesService.healCustomerBots`,
  ONLY `NODE_ENV=production`): re-link the webhook if the URL differs, write
  commands; description / short description / name only when they DIFFER; profile
  photo only on save. Bot avatar: see [profile-content](profile-content.md).
- Bot profile text has ONE place: `customerBotProfile` (used by both save and check).
- A local environment must NOT steal a running server's bot (one token = one webhook).
  Outside production, `webhookOwnedElsewhere` refuses to move the webhook if the bot
  is linked to another non-temporary host (`DEV_WEBHOOK_HOST`) and says «test bot oching». Why: a local «Saqlash» (save) once moved the production bot's webhook to ngrok, and the server's bot stayed «eski holatda» («in the old state») until saved again on the server (found by the owner). The healer also does not run locally.

## Bot replies: no emoji in headings (decided 2026-11-14)
- Menu sections, flow steps, errors use `head()` — bold only, NO emoji. Emoji only
  on menu buttons (`cbtn`) and in the «Yordam» list of buttons.
- Greeting is by name («Assalomu alaykum, Ali Valiyev!»), not «Siz X mijozisiz».
- ONE apostrophe mark: `esc` → `typeset` (company/AI/DB text `'` → `‘`).
- «Ishlarimiz» is NOT in the menu; it sits under the «Narxlar» message
  ([profile-content](profile-content.md)).
- «So'rovingiz yuborildi» (not «qabul qilindi» — not true yet).
- AI down: «Savolingiz operatorga yuborildi» (`aiUnavailable`); «Tushunmadim» only for a
  company with AI off.

## The bot opens the Kabinet (owner, 2026-12-26, `kabinet-links.ts`)
- Owner: «botda mini app ga yo'naltiradigan qilish kerak». Rule: the CHAT is for talking (AI, operator, notifications,
  rating, number and location), the KABINET is for doing (order, prices, orders, debt, bonus).
- `kabinetOn()` = `FRONTEND_URL` is HTTPS AND the company has the `kabinet` feature — it comes with the bot in every plan ([platform](../platform.md)) (`TelegramBotRuntime.kabinet`, set by the
  webhook; outside the bot — `TelegramChannel`, announcements, the menu button — the caller asks `CompanyFeaturesService`).
  First version forgot the plan: a customer would get buttons to a Kabinet the server refuses to open. Then: no bottom menu (`customerKeyboard` / `prospectKeyboard` return
  `remove_keyboard`), short `/start` (`welcomeKabinet`, item names from the catalog) with two `web_app` buttons, AI answer
  buttons open Kabinet screens (`buttonsFor` with `companyId`), an old bottom button answers `menuMoved` once.
- `/start` also sets the menu button for THIS chat and removes the old bottom keyboard (`openKabinetMenu`, a temporary
  message, deleted at once): the Telegram app caches the default button, and a greeting with inline buttons cannot remove a keyboard.
- NOT HTTPS (local) or not in the plan → the old menu and the step-by-step order in the chat stay as the fallback: never delete them.
- Buttons are INLINE: a `web_app` button in the bottom keyboard gives no signed `initData`, and the Kabinet knows the customer
  only by it.
- A customer notification gets its Kabinet button in ONE place — the channel (`withKabinetButton`): order → that order,
  debt → account, gift → bonus. Own buttons (rating, pay) come first; family copies get none.
- «Raqamingizni ulashing» still needs the number button: `linkKeyboard` / `contactOnlyKeyboard`.
- The settings preview mirrors `welcomeKabinet` (`customer-bot-preview.ts`, guard reads the server file).
- Rejected: moving the AI chat into the app — many customers never fill a form, they write «2 ta gilam bor».

## Order flow: ONE panel (`OrderDraft.panelId`, `showPanel`)
- A button step (type, services, time, map choice) EDITS the same message in place.
- When the customer writes or sends a location, or a bottom keyboard is needed
  (location button works only there: phone, name, location, comment), the old panel
  is DELETED and a new one appears at the bottom.
- Submit and «Bekor qilish» (inline and bottom — `dropFlowPanel`) remove the panel.
- New step: use `showPanel`, never `sendMessage`. Before: every step was a new message
  (7–8 in the chat).
- Guards: `order-flow-panel.spec.ts`, `telegram-customer-copy.spec.ts` («vazmin ko'rinish»).

## Message design: ONE emoji in the heading, facts in a CARD
(`telegram-copy.ts` → `fact`, `card`, `foldCard`)
- Emoji only in the heading. A fact is «Yorliq: <b>qiymat</b>» (the eye goes to the value).
- Related facts go in one `card` (Telegram blockquote — colored bar).
  `iconLine` / `iconBullet` / `sectionPad` are NOT used in customer text (guard).
- An item row is TWO lines: name — <b>sum</b>, below in italics the proof
  (size × price; if not measured, «·» not «×»).
- Open order remainder is «To'lanadi»; «Qarz» only when closed (same rule as «Hisobim»;
  see [payments-balance](payments-balance.md)).
- Menu buttons are repeated in text only in «Yordam»; «Aloqa» only on its own button.
- Do NOT append a full «Aloqa» block to every message.

## Colored buttons (Bot API `style`)
- ONE main action per screen is green (`success`: «Buyurtma berish», «Yuborish»,
  pay with Click); cancel is red (`danger`); the rest are default.
  `TelegramApiService.inlineKeyboard` passes `style` through.
- `icon_custom_emoji_id` is deliberately NOT used (needs Premium on the bot owner).
- After changing a message, LOOK at it (Telegram-style preview page + headless screenshot).

## Buttons: short, at most 2 per row (`MAX_BUTTONS_PER_ROW`)
- On a phone a row splits width equally; a long caption was cut (production: a
  3-button row did not fit).
- The language button is not in the linked customer's menu — it is under the «Yordam»
  message and in `/til`. For a not-yet-linked guest `prospectKeyboard` DOES put
  `LANGUAGE` in the menu.
- Guard: `telegram-customer-copy.spec.ts`.

## Rating buttons and notification guards
- Rating keyboard and reasons: [rating-quality](rating-quality.md).
- New customer notification kinds need all four languages (notification guards);
  `notification-activity-coverage.spec.ts` lists `customer-rating.service.ts` as a writer.
