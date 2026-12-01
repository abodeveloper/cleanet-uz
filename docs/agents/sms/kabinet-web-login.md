# Cabinet in a browser: phone + SMS code, Telegram ticket, session

Applies to: `backend/src/modules/customer-app/customer-app-login.service.ts`, `backend/src/modules/customer-app/web-login-rules.ts`, `backend/src/modules/telegram-bot/kabinet-web-login.service.ts`, `frontend/src/pages/customer-app/web-login.tsx`, `frontend/src/pages/customer-app/code-login.tsx`, `frontend/src/modules/customer-app/browser-webapp.ts`
Guard specs: `backend/src/modules/customer-app/web-login-rules.spec.ts`, `backend/src/modules/customer-app/customer-app-login.int.spec.ts`, `backend/src/modules/customer-app/customer-app.spec.ts`, `frontend/src/modules/customer-app/customer-app.spec.ts`
Last verified: 2026-11-30

Read before touching signing in to the cabinet from a plain browser, the login code, the web
session or the Telegram-ticket login. SMS texts and policy: [customer-sms](customer-sms.md); the
contract: [../eskiz-sms-rules.md](../eskiz-sms-rules.md). Cabinet token and guest mode:
[../customer-cabinet/auth-and-access.md](../customer-cabinet/auth-and-access.md). Rationale:
[ADR 0007](../../decisions/0007-customer-channels.md#kabinet-in-a-browser-phone--sms-or-a-telegram-ticket).

## One app, a browser entry (agreed 2026-11-24)
- A customer with no Telegram opens the cabinet in a normal browser. There is ONE cabinet — no second
  app: `/tg/<company>` opened OUTSIDE Telegram shows guest mode and «Telefon raqami bilan kirish»
  (`CustomerAppPage` → `bootWeb`), not «Telegramda oching»; the short link `/c/<company>` goes there.
  Link and QR — «Sozlamalar → SMS» (`KabinetLink`).
- NO company choice: a «which company am I a customer of» («qaysi korxonada mijozman») list by number would reveal a stranger's number.
- The ONE switch is `companies.customer_sms_enabled` («Mijozlarga SMS»): off → in the browser only
  guest mode (`webBoot.webLogin`), and a code request is 403 `WEB_LOGIN_OFF`.

## Sign-in AND sign-up — two methods (agreed 2026-11-26)
This REPLACES the earlier decision «yangi odam brauzerda ro'yxatdan o'tmaydi» («a new person does not sign up in the browser»).
The sheet is `WebLoginSheet` (`web-login.tsx`).
1. **Phone + SMS code** — the code goes to EVERY number (whoever asks confirms his own number) and the
   answer is the SAME for every number (`CodeSentView`) — the response does not reveal who is a customer.
   A correct code and no card → `registerWebCustomer` (a name-less card, `sourceNote = 'Kabinet (brauzer)'`, the number lock is the same as the bot's; «Soxta» can delete it —
   `isUnusedKabinetSignup`); the response has `isNew` → «Hisobingiz ochildi». Only in a company with the
   «Kirish kodlari» group on (`webLoginAvailable`).
2. **Via Telegram** — free: a ticket (`customer_app_tg_logins`, `KabinetWebLoginService`, 10 minutes,
   nonce hash) and a link to the company bot `t.me/<bot>?start=wl_<nonce>`; on «Start» the linked chat
   goes immediately, otherwise the number is asked (`linkForKabinet` — a new person gets a card); the ticket
   becomes `ready` and the browser, polling (`login/telegram/poll`), gets a session once. Only when the
   company has a bot (`webBoot.telegramLogin`), INDEPENDENT of the SMS setting.
- Both methods open the session through ONE path (`openSession`). The Telegram «Login Widget» is absent
  on purpose (a domain per bot in BotFather).
- **Tokenless routes** (sign-in only — the guard `customer-app.spec.ts` pins the list): `login/code`,
  `login/telegram`, `login/telegram/poll`, `login/verify`, `session`, `web`. Everything else needs a token.

## Delivery
- A card linked to Telegram — the company bot (free); otherwise SMS, ONLY through
  `CustomerSmsService.claim` (company switch, `sms_opt_out` — no exceptions, monthly limit, trace
  `login_code` / `family_code`, at the company's expense). If delivery fails the response is still the
  same. A code in the bot goes by SMS too under «hammaga» ([customer-sms](customer-sms.md)).
- The code is sent in the BACKGROUND (`track`, `settled()` in tests): if Eskiz or the bot were awaited, an
  existing number would answer slower and reveal who is a customer by timing.
- Code SMS (`login_code`, `family_code`, `phone_changed`) carry the PLATFORM name `SMS_PLATFORM_NAME`
  («Cleanet ilovasiga kirish uchun tasdiqlash kodi …»), not the company name (owner, 2026-12-01): the
  Eskiz API drops the template note, so a company-name template was approved with one fixed name and
  every other company's login SMS was rejected. One fixed text → one template for all, submitted via API.
  Rejected: approving each company name separately. The family SMS still has the phone tail → `manual`.
- The family SMS shows the last digits of the requester's number («**-45-67», `smsPhoneTail`),
  not his name ([family](../customer-cabinet/family-profile.md)).

## Code rules (`customer-app/web-login-rules.ts`, pure)
- 4 digits (`crypto.randomInt`), 5 minutes, 5 attempts (atomic `attempts < 5` UPDATE), a 60 s wait and 5 a
  day per number, 50 login SMS a day per company (counted BEFORE the number is checked, so the monthly
  limit shared with notifications is not eaten), IP `@Throttle`.
- The code is hashed bound to the row (`customer_app_codes` — DELIBERATELY separate from the staff
  `auth_otp_codes`), one-time, NEVER in a response; in logs outside production. Errors carry a `code`
  (`CODE_WRONG`, `CODE_COOLDOWN` …) — the screen says it in its own language (`code-login.tsx` →
  `codeError`). Constants (all in `web-login-rules.ts`): `CODE_DIGITS`, `CODE_TTL_MS`, `CODE_MAX_ATTEMPTS`,
  `CODE_COOLDOWN_MS`, `CODE_PHONE_DAILY_MAX`, `CODE_COMPANY_DAILY_SMS_MAX`, `FAMILY_REQUESTER_DAILY_MAX`.

## Session on the server (`customer_app_sessions`, 60 days — every login is a paid SMS)
- The token carries `sid` (no `chat`); `resolve` → `CustomerAppSessionsService.assertOpen`: the row is
  open AND the card's main number is still the one the code went to. «Chiqish» (`POST /customer-app/logout`) or a number change kills the token at once; on a merge the row moves
  (`CUSTOMER_REF_TABLES`). `SESSION_TTL_DAYS` = 60.
- The browser stores the token in `web-session-store.ts` (`cleanet-kabinet-<company>`) — ONLY that file
  touches `localStorage`; the Telegram token stays in memory. 401 → the page returns to guest.

## A customer with no chat (`ctx.chatId = null`)
- A fake chat id is written nowhere. On a request, chat-based lookups are skipped (AI-conversation lead,
  ad link, chat linking) — `chat_id IS NULL` would find another person's lead; the «Soxta» block is per card
  (`isCustomerBlocked`). Language only in the browser; the main number is changed in the browser by an
  SMS code ([family-profile](../customer-cabinet/family-profile.md)).

## Signing in with ANOTHER number inside Telegram (2026-11-27)
- On the «Kirish» card under «Telegram raqami bilan kirish»: «Boshqa raqam bilan kirish» — only when the
  company's SMS is on (`catalog.smsLogin`). With a guest token (chat from Telegram's signature,
  `telegramGuestOf`): `POST /customer-app/telegram/link/code` — the code ONLY by SMS
  (`requestLoginCode(..., { smsOnly })`: the bot would send it to ANOTHER Telegram linked to the card),
  `…/link/verify` → `linkTelegramByCode`: the card is found or opened name-less, this chat is linked to it
  (if linked to another Telegram, it moves to this one — the code proves number ownership), then the page
  reloads into an ordinary Telegram session.

## Cabinet window and UI rules
- **Code entry and sign-in — a CENTERED window** (`CenterSheet`, `ui.tsx`; 2026-11-28, owner: «pastda juda
  qisilib qolyapti»): `CodeSheet` (SMS code, number change, family code) and `WebLoginSheet`. Height from
  Telegram `--tg-viewport-height` — with the keyboard open the window stays fully above it. Long choice
  lists stay in `BottomSheet`.
- **Confirmation — the cabinet's OWN window** (2026-11-27, owner: «alert ishlatish to'g'rimi?»):
  `confirmAsk(webApp, { title, text?, confirm, danger? })` → a small CENTERED window `ConfirmHost`
  (`confirm.tsx`, state `confirm-store.ts`; forms and choices stay from the bottom — `BottomSheet`). The
  browser `confirm` («app.cleanet.uz says») and Telegram `showConfirm` are NOT used. Text is short —
  the question in the title, a note only for a real consequence (e.g. signing out of Telegram: «xabarlar kelmay qoladi»).
- **Telegram SDK shim** (`browser-webapp.ts`): screens call `webApp` as before; the difference is in one
  place — «Orqaga» is an on-screen button (`BrowserBackButton`, header lowered by `--ca-hero-top`), links
  open in a new window, «Savol berish» goes to the company bot (no row without a bot). No `if (telegram)`
  spread across screen files — `AppCtx.web` only for text and «Chiqish».
- **Code field:** iPhone — `autocomplete="one-time-code"` (suggestion above the keyboard). The Android WebOTP
  line («@domen #kod») is NOT in the SMS since 2026-11-27 — not added to the agreed text (the
  `navigator.credentials.get({ otp })` call in `CodeSheet` was left as harmless).

## Not built
- The «Xabarlar» feed is empty for a customer without Telegram (it is written only from Telegram
  messages); no push in a browser.
