# Customer cabinet: identity, guest mode, linking, write path

Applies to: `backend/src/modules/customer-app/customer-app.service.ts`, `backend/src/modules/customer-app/customer-app.controller.ts`, `backend/src/modules/customer-app/telegram-init-data.ts`, `backend/src/modules/telegram-bot/telegram-customer-lookup.ts`, `backend/src/modules/telegram-bot/customer-bot-request.service.ts`, `frontend/src/modules/customer-app/**`, `frontend/src/pages/customer-app/**`
Guard specs: `backend/src/modules/customer-app/customer-app.spec.ts`, `backend/src/modules/customer-app/customer-app-guest.spec.ts`, `backend/src/modules/telegram-bot/pick-customer-to-link.spec.ts`, `backend/src/modules/telegram-bot/kabinet-contact-intent.spec.ts`, `backend/src/modules/telegram-bot/kabinet-signup.int.spec.ts`, `frontend/src/modules/customer-app/customer-app.spec.ts`, `backend/src/modules/face-auth/face-login-flow.spec.ts`
Last verified: 2026-11-30

Read before touching the cabinet token, guest mode, phone linking or how the cabinet
writes. The cabinet (customer-facing Mini App, «Kabinet») lives BESIDE the bot, not in
place of it. Screens and texts: [screens-and-announcements](screens-and-announcements.md);
browser login: [../sms/kabinet-web-login](../sms/kabinet-web-login.md); family:
[family-profile](family-profile.md). Rationale: [ADR 0007](../../decisions/0007-customer-channels.md).

## What stays in the chat and what the cabinet takes
- Since 2026-12-26 the bot OPENS the Kabinet: [runtime-and-copy](../customer-bot/runtime-and-copy.md).
- Chat keeps what it does well: notifications and number sharing. The cabinet takes what a
  chat does badly. Tabs: Bosh, Buyurtmalar, Narxlar, Profil, with a «+» in the middle (new
  order); inner screens (order detail, new order, works, contact, payments, addresses)
  open with Telegram's «Orqaga» button.
- Notifications are no longer «chat only»: a copy of every Telegram message to the
  customer is kept in the «Xabarlar» feed (see [screens](screens-and-announcements.md#messages-feed-xabarlar)).

## Entry and route
- Route `/tg/:companyId/*` (`pages/customer-app/`), NOT in the staff menu. The bot menu
  button is «Kabinet» (`setChatMenuButton`, set on save and by `CustomerBotHealer`; not
  set when `FRONTEND_URL` is not HTTPS).

## Identity and token
- Identity ONLY from the `initData` signature, with the COMPANY bot's token
  (`verifyTelegramInitData`, valid 24 hours). Then a 12-hour CUSTOMER token (`sub` + `cid` +
  `chat`; `TOKEN_TTL = '12h'`) with a secret and audience different from the staff token
  (`JWT_SECRET:customer-app`). Guard `face-login-flow.spec.ts`: a customer token is never
  signed with the staff secret.
- On EVERY request the customer is checked to be still LINKED to that chat (if unlinked from
  the bot, the old token dies).
- A customer with no linked number gets NO customer token: guest mode below.

## Guest mode (agreed with the owner 2026-11-23)
- A person with no linked number sees the cabinet FULLY for browsing: prices, calculator,
  works, contact, the order form. `session` gives a GUEST token (`GUEST_AUDIENCE`, its own
  secret; `resolveViewer`).
- With a guest token only an explicit allow-list of routes opens: `me` (`guestOverview` —
  home with no personal data), `catalog`, `locale`, `geo/search`, `geo/reverse`,
  announcements and the Telegram-link-by-code pair. The authoritative list is the guard
  (`customer-app.spec.ts`, `customer-app-guest.spec.ts`) — do not copy it here; a new guest
  route must be added there on purpose. Order, payment, address, profile: NEVER for a guest.
- Personal sections (Buyurtmalar, order, Xabarlar, To'lovlar, Manzillarim, Profil) show a
  «Kirish» card (`sign-in.tsx`; the screen wrapper `…Inner` keeps hook order stable).
- Sign-in and sign-up are ONE button «Telegram raqami bilan kirish» (`useSignIn`): a number in
  the DB goes to the old card, otherwise a new account. After sign-in the home shows «Xush
  kelibsiz — N ta buyurtmangiz topildi» or «Hisobingiz ochildi» + «Ismni tekshirish» (`?edit=1`).
- The order form asks for the number ONLY at «Yuborish»; the form stays filled and the
  request goes by itself after sign-in; a guest address is not saved (`AddressEditor local`).
- «Chiqish» exists inside Telegram too (2026-11-27, owner's request): the customer detaches from
  this Telegram account (`POST /customer-app/telegram/unlink` →
  `CustomerProfileService.unlinkTelegram`, logged); the confirm says «xabarlar Telegram'da kelmay qoladi»; then the cabinet returns to guest. An old server (no guest token) keeps the earlier «wall»: the frontend still has `NotLinked` (`frontend/src/pages/customer-app/CustomerAppPage.tsx`) and the cabinet does not open until the number is linked; on a current server the guest sees the whole cabinet (`LinkedApp guest`).

## Which card a number links to (`pickCustomerToLink`)
- If the MAIN number matches — that card. If only an EXTRA number matches — only a card
  with Telegram NOT yet linked (the customer types the extra number himself; otherwise B
  signing in would land on A's card and silently unlink A).
- Guard: `pick-customer-to-link.spec.ts`.

## Asking for the number in the cabinet (2026-11-22)
- `NotLinked` → `WebApp.requestContact` (Telegram 6.9+; in an old app — go to the bot).
  The number arrives at the bot as an ORDINARY contact. First the cabinet sends `expectContact`
  to `session` (`kabinet-contact-intent.ts`, in memory, 3 minutes, one-time); the bot links
  that contact for the cabinet BEFORE the flow session (`linkForKabinet`, ONLY the person's
  OWN number).
- In the DB → linked; not → the person is saved AT ONCE (`registerFromKabinet`, creation is
  the same as `resolveCustomer`, name from Telegram or `nameUnknown`, source from the ad
  link if any); no name-asking flow opens in the chat. The cabinet re-asks `session` every
  30 s and opens itself.
- A cabinet sign-up that did nothing is still a NEW customer on the next request
  (`isUnusedKabinetSignup` — «Soxta» can delete it). A number in the callback is NOT trusted.
- Guards: `kabinet-contact-intent.spec.ts`, `kabinet-signup.int.spec.ts`.

## WRITING only through the bot's RULES — no second rule
- Request: `CustomerBotRequestService.submit` («Murojaatlar», fake-request block, one open
  request). Payment: `TelegramCustomerFlowService.resolvePayLink` — ONE decision with the bot's
  `pay:` / `cpay:` (a staff-agreed partial link is unchanged; «Hammasini to'lash» is a
  deliberate choice; two buttons in the app) —
  [payments-balance](../customer-bot/payments-balance.md). Rating: `CustomerRatingService`
  (stars and comment come TOGETHER; a low-rating event is written at once with the comment →
  quality call) — [rating-quality](../customer-bot/rating-quality.md).
- Service name and price come from the SERVER; the customer sends only an id.
- Editing a request by the customer: see [screens](screens-and-announcements.md#editing-a-request).
- The order form: EVERY step is optional (as in the bot): the operator calls anyway; if forced,
  the customer would pick something without thinking.

## Personal data consent (2026-12-01, owner: «like Qatepa Lavash»)
- ONE rule place: `privacy-consent.ts` (`PRIVACY_POLICY_VERSION`, `hasPrivacyConsent`). Columns
  `customers.pd_consent_at / _version / _channel` (`telegram` | `web`); old rows stay empty — no backfill,
  only the customer gives it.
- **Server gate:** `CustomerAppService.resolve` throws `CONSENT_REQUIRED` (403) when the PERSON (`selfId`,
  also while viewing a family card) has no consent of the current version. Open without it
  (`consentFree`): `me` (returns `privacy`), `POST profile/privacy`, `logout`, `telegram/unlink`,
  and every `resolveViewer` route. Guard: backend `customer-app.spec.ts`.
- **Before sign-in** a sheet (`ConsentSheet`): personal-data box EMPTY and the button stays off until
  ticked (owner's decision); promo SMS box empty too (law: prior consent), shown only when company SMS is
  on. The choice is kept in `sessionStorage` (`consent-store.ts`) and written after ANY login path.
  Rejected: a consent flag on each login endpoint — four paths, and bot/operator-created customers never
  see a login screen.
- **Sheet look and the policy link** (2026-12-01, owner: «checkbox'lar xunuk», the link closed the sheet):
  own check boxes in a bordered list (whole row taps); the policy is a link INSIDE the consent sentence and
  opens full-screen OVER the sheet (`PolicyOverlay`, own back arrow + Telegram back) — back returns to the
  sheet with the ticks kept. Rejected: navigating to the `privacy` route — the sheet unmounted and sign-in
  started over.
- **Once for old customers** (owner's choice): signed in without consent → `ConsentGate`, cannot be
  closed, only the policy can be read.
- **No switch in the Profil** (2026-12-01, owner: no app shows a personal-data switch; consent is taken at
  sign-in). Profil keeps only «Xabarnomalar» (promo consent) and a «Maxfiylik siyosati» row in the company
  group. Withdrawing personal-data consent — through the company (the policy says so); the withdraw endpoint
  was removed (rejected: a self-service switch). Staff can NOT set consent — the customer card only shows
  a badge.
- Consent belongs to the PERSON: kept on a number change (promo consent belongs to the number); NOT moved
  on a merge (the kept card asks again).
- **Version 2 (2026-12-25, owner: «matnni qo'y»):** the policy says that messages and voice sent to the automatic
  assistant go to an AI service (for example Google), possibly abroad, and that the voice itself is not stored. Everyone
  is asked once more. Open: a lawyer's review; the bot and Instagram ask for no consent before the AI answers; phone CALL
  recordings are stored and the policy does not mention them yet.
- **Policy page** `/tg/<company>/privacy` (`GET customer-app/privacy`, open to a guest): text in code,
  `privacy-policy-text.ts`, with the COMPANY's name and phone (the company owns the data, Cleanet only
  stores it). A text change bumps the version → everyone is asked again. The same-day rewording (2026-12-01, owner: say «aksiyalar haqida xabarnoma», not «SMS»;
  the wording must read like a real product) kept version 1 — the meaning did not change. Where data is stored is NOT
  written on purpose (no decision). Needs a lawyer's review.
- Not covered: customers who only use the bot and never open the cabinet.

## Frontend
- The cabinet frontend does NOT use the common `api` client or the language store (a staff
  token and staff language must not mix); the token is only in memory (`customer-app.api.ts`).
- Translation keys are written IN FULL in code (`customerApp.…`) — `check-i18n-keys` searches
  that way (a short key broke the build). Guard: frontend `customer-app.spec.ts` (isolation).
- Backend guard `customer-app.spec.ts`: signature, stages, every endpoint with a token, requests
  bounded by company + customer, no self-writing to the DB, a dropped customer token.
