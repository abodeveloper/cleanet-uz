# Customer bot profile content: greeting, portfolio, contacts, map

Applies to: `backend/src/common/settings/customer-bot.ts`, `backend/src/common/settings/contact-links.ts`, `backend/src/modules/portfolio/**`, `backend/src/modules/companies/companies.service.ts`, `frontend/src/components/settings/CustomerContactCard.tsx`, `frontend/src/components/settings/CustomerBotPortfolioCard.tsx`, `frontend/src/components/settings/CustomerBotWelcomeCard.tsx`
Guard specs: `backend/src/modules/telegram-bot/customer-bot-welcome.spec.ts`, `backend/src/common/settings/contact-links.spec.ts`, `backend/src/modules/portfolio/portfolio.spec.ts`, `backend/src/modules/telegram-bot/telegram-customer-format.spec.ts`
Last verified: 2026-11-30

Read before touching the `/start` greeting, «Ishlarimiz» (portfolio), contact links,
the workshop map point or the bot avatar. Runtime and copy rules:
[runtime-and-copy](runtime-and-copy.md). Rationale: [ADR 0007](../../decisions/0007-customer-channels.md).

## `/start` greeting: structure FIXED, content is the company's
- Settings in `customer_bot_settings`: `welcome: {uz, ru}` (≤ 500 characters, ≤ 6
  lines, plain text, NOT HTML), `welcomePhoto` (`/uploads/...`, only our own upload;
  sent as photo + caption, `file_id` cached — `TelegramApiService.sendPhoto`),
  `descriptionRu` (Russian copy of the bot description, `language_code: 'ru'`).
- NOT configurable (the bot needs them): the name in the heading, the share-number
  call, the menu buttons.
- The default line does NOT name a service («Rasmiy mijoz boti»). If there is no
  text in the customer's language, the default line is shown (a promo text in
  another language is never shown). The linked customer's «Xush kelibsiz» also uses
  the company text.
- UI: «Sozlamalar → Mijoz boti → Telegram bot» (`CustomerBotProfileCard`,
  `CustomerBotWelcomeCard`). The preview opens in a dialog («Namunani ko'rish») and its
  fixed lines live in `BOT_PREVIEW`; `customer-bot-preview.spec.ts` compares them with
  `telegram-customer-copy.ts` (2026-12-23: the old side preview had drifted from the real
  message). Rejected: keeping the preview beside the fields — it halved the inputs.
- Why: [ADR 0007 — bot profile](../../decisions/0007-customer-channels.md#bot-profile-and-webhook).

## Bot avatar
- The logo is fitted on a white square (`botAvatarFromLogo`, SVG/WEBP too) and sent;
  for a bot without a photo the healer sets it after deploy (`botPhotoCount`).
  The round shape is Telegram's.

## Portfolio «Ishlarimiz» (before / after)
- The owner adds pairs in «Sozlamalar → Mijoz boti → Kabinet → Ishlarimiz»
  (`CustomerBotPortfolioCard`): before and after photo, optional name and service,
  show/hide, order (⋮ menu). Table `portfolio_items`, module `modules/portfolio`
  (`/portfolio`, owner only), at most `PORTFOLIO_MAX_ITEMS` (60).
- Photos are NEVER taken from order photos — on purpose (a customer's rug must not
  go to advertising without consent). Why: [ADR 0007 — portfolio](../../decisions/0007-customer-channels.md#portfolio-not-from-order-photos).
- The photo is resized on the server and METADATA is stripped (`savePortfolioPhoto`,
  no `withMetadata`): `/uploads` is public and phone-photo GPS would show a
  customer's home. Only a file in the company's own folder is accepted (`ownPhoto`).
- Bot: «Ishlarimiz» is NOT in the menu. When there is work, it appears UNDER the
  «Narxlar» message: the last 5 as combined «OLDIN | KEYIN» images in an album
  (`combinedPhoto`, `sendMediaGroup`) + a «Hammasini ko'rish» `web_app` button to
  `/tg/<id>/works`. (`customerKeyboard` has no WORKS button; `opts.works` is kept
  for old callers.)
- Mini App: a strip on the home screen; the `works` screen has a swipe comparison
  (`CompareSlider`); if a service is linked, price and «Shunday buyurtma berish»
  (`new?service=` — service preselected). Data is in `catalog.portfolio`, only
  `published` with an active service. Cabinet side: [screens](../customer-cabinet/screens-and-announcements.md).

## Workshop map point: ONE place (`workshopLocation`)
- The «Aloqa» workshop point comes from the attendance setting's workshop place
  (`attendanceRules.location`). It is the company's ONLY point: the customers map
  («Mijozlar → Xaritada») reads it too.
- Edited in two places: «Sozlamalar → Davomat → Sex joyi» (with radius) and
  «Sozlamalar → Korxona → Mijozlar uchun aloqa → Xaritadagi joy» (point only).
- The second writes through `withWorkshopLocation`: attendance radius and other rules
  are untouched. The settings form is ONE form that sends everything on save, so the
  point is sent only when CHANGED in this form (`workshopLocationTouched`) — else a
  place changed later in attendance would be overwritten with the old value.
- Before: the place could be entered only when the attendance phone method was on, so
  a company without attendance was not on the map.

## Extra contacts: `companies.contact_links`
JSONB, `common/settings/contact-links.ts` → `sanitizeContactLinks`. Besides the main
number: at most 3 extra phones and a LIST of socials (`socials: [{kind, handle}]`).
Main number and address stay in `customer_phone` / `address`.
- **Socials are a list, not fixed fields** («Tarmoq qo'shish»): `SOCIAL_KINDS`
  (Telegram, Instagram, Facebook, YouTube, TikTok, website); each kind once, in the
  order the company added. The old shape (`telegram` / `instagram` fields) is
  migrated into the list on read.
- **Store the NAME, not the link** (`@nom`, `t.me/nom`, full URL are all reduced to a
  name); the URL is built on the server (`socialUrl`). A free URL would let the customer
  bot link to any site in the company's name. Website: domain (+ path), always `https://`.
- **In the bot a social is a URL BUTTON, never text** (`socialButtons`, 2 per row):
  Telegram links `@nom` in text as a Telegram account (`@navoiy.gilam` is Instagram).
  Phones on the card: EACH on its own line, as `+998 90 123 45 67` (`prettyPhone`).
- Input: the SEPARATE «Mijozlar uchun aloqa» card in «Sozlamalar → Korxona»
  (`CustomerContactCard`). Every row has ONE shape — icon and name on the left, a
  FULL-width field in the middle, remove on the right. There is NO «bot ko'rinishi»
  preview beside it (tried: halved the fields; the user found it needless).
  Phones are ONE list: first row = main (`customer_phone`), the rest `contact_links.phones`;
  address is on this card too.
- The «Korxona» card has only name, logo and `phone` — that is the number for contact
  with CLEANET (subscription / billing), NOT shown to customers.
- Guards: `contact-links.spec.ts`, `telegram-customer-format.spec.ts`.
