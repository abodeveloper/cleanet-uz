# Promo SMS («SMS xabarnoma»), consent and the company SMS balance

Applies to: `backend/src/modules/promo-sms/**`, `backend/src/modules/sms-balance/**`, `backend/src/modules/sms/promo-sms-rules.ts`, `backend/src/entities/promo-sms-template.entity.ts`, `backend/src/entities/sms-balance-entry.entity.ts`, `backend/src/entities/platform-settings.entity.ts`
Guard specs: `backend/src/modules/sms/promo-sms-rules.spec.ts`, `backend/src/modules/sms/customer-sms.int.spec.ts`, `backend/src/modules/promo-sms/promo-sms-rules.spec.ts`, `backend/src/modules/promo-sms/promo-sms-audience.spec.ts`, `backend/src/modules/promo-sms/promo-sms.int.spec.ts`, `backend/src/modules/promo-sms/promo-sms-flow.int.spec.ts`, `backend/src/modules/sms-balance/sms-balance-rules.spec.ts`, `backend/src/modules/sms-balance/sms-balance.int.spec.ts`, `backend/src/modules/promo-sms/promo-sms-access.spec.ts`
Last verified: 2026-12-07

Read before touching promo SMS (advertising by SMS), the consent to receive it, or the company
SMS balance. This is a SEPARATE path from the service SMS ([customer-sms](customer-sms.md)); it is
allowed by the Eskiz agreement of 2026-11-28 — the legal wording and the prohibitions for the
service path are in [../eskiz-sms-rules.md](../eskiz-sms-rules.md). Rationale:
[ADR 0007 — promo SMS](../../decisions/0007-customer-channels.md#promo-sms-is-a-separate-path-only-to-people-who-agreed).

## Who may receive: consent (`customers.promo_sms_consent_at`)
- ONLY a person with consent. Source `kabinet` | `staff`, with who wrote it
  (`customers.promo_sms_consent_source`). Placing an order is NOT consent.
- **Consent is never on by default** (owner asked 2026-11-30, rejected): the same decision (in force
  2026-11-01) allows promo SMS only after the person's WRITTEN or ELECTRONIC consent, and the Eskiz contract
  fines SMS to a non-consenting person (2.2, 4.1.8). Open question for a lawyer: the operator's checkbox
  (checked by default, `staff`) is oral consent.
- ONE decision place: `modules/sms/promo-sms-rules.ts` → `canReceivePromoSms`. Consent belongs to the
  NUMBER: it is cleared when the main number changes (customer card, bot profile, a request's number correction — `attachPhoneFor`) or «SMS yubormaslik» is pressed; it does NOT move on a
  merge. No bulk marking.
- The service SMS templates (`customer-sms.ts`) and their «chegirma» guard are unchanged — promo never
  goes through them.
- The customer can switch it off in the cabinet «Profil» (`POST /customer-app/profile/promo-sms`) and
  staff on the customer card «⋯» («SMS yubormaslik»; the trace is `opted_out`). The count of consenting
  customers is on the «SMS xabarnoma» page («SMS olishga rozi»; the by-source split left «Sozlamalar» on
  2026-12-05).
- **Where consent is asked** (2026-11-30, agreed with the owner):
  1. In the bot after a HIGH rating, one question «Ha, yuboring / Kerak emas» (`psc:` callback, `bot`),
     ONCE — `promo_sms_asked_at` (`claimPromoSmsQuestion`: SMS-enabled company, no consent, not opted
     out, not blacklisted, an Uzbek mobile number);
  2. A checkbox on the cabinet order form, NOT checked by default (`kabinet`, only the customer's own card);
  3. A checkbox when an operator opens an order, CHECKED by default (owner's decision) — the operator asks;
     if «yo'q», removes it (`staff`, who wrote it is stored).
  4. In the cabinet consent sheet before sign-in / once for old customers (2026-12-01, `kabinet`, NOT
     checked; only when company SMS is on and the person has not agreed or opted out) — see
     [auth-and-access](../customer-cabinet/auth-and-access.md#personal-data-consent-2026-12-01-owner-like-qatepa-lavash).
  A customer who agreed or opted out is not asked again.

## Company SMS balance (`modules/sms-balance`, 2026-11-29)
- Prepaid, an append-only ledger (`sms_balance_entries`: topup, reserve, settle, release, adjust; balance =
  SUM). Top-up record `sms_topups` — the platform's Click account (the third kind of the Click webhook,
  `sms_topup`) or the super admin by hand (with a reason). NOT written to the cash register.
- Hand top-up/correction (`SmsBalanceService.manualAdjust`, 2026-12-01 — a double click wrote +5 000 twice):
  under the company lock an identical row (same admin, amount and reason) from the last `MANUAL_TWIN_MS` is a
  repeat — nothing is written, the overview is returned. The card also blocks a second click at once (a ref;
  `isPending` arrives a render later). Rejected: a client request key — an old open page sends none.
- Where it shows — ONE home, «SMS → Hisob» (`/sms`, owner 2026-12-06): see
  [sms-money-screens](sms-money-screens.md).
- Settings in «Platforma → SMS»: markup (20%), minimum top-up (100 000 — `sms_topup_min`), login-codes
  reserve (300 000), the Click top-up switch — default OFF (until the send path is ready). The price of
  «one part» is a platform setting (default 370).
- On send: first an ESTIMATE hold (`reserve`, company lock, never below zero); then `total-by-dispatch`
  real price + markup `settle`; if nothing is sent, `release`.
- Eskiz has NO incoming-SMS («STOP») API. VAT: the owner reports that an Eskiz top-up lands on the Eskiz
  balance in full and no separate VAT invoice comes (2026-12-05), so the Eskiz deduction is the whole cost;
  Cleanet's own tax on company top-ups is an accounting question, not code. Click top-up: the owner said
  «yoqiq turaversin» (2026-12-05) — keep the Eskiz balance above the reserve + company balances
  (`eskizShortfall`).
- **Free plan SMS first, then the balance (2026-12-05, owner's decision):**
  - Service SMS (order messages, login codes) first use the plan's monthly free parts (`policy.limit`,
    `inheritLimit`: company → plan → platform). Once they are used up, each SMS is held from the company
    balance (`servicePayer` → `balance`) at `sms_service_part_price` (platform, default 170) + the company
    markup and settled at the real Eskiz price + markup (`settleServiceCosts`). Unused free parts do NOT roll
    over. `sms_messages.billed` says who paid: `quota` / `balance` / `cleanet`.
  - No balance → the SMS is `no_balance` (not sent; Telegram still goes). The ~~`limit`~~ status is no longer
    written (old rows keep it).
  - A **login code never stops**: with neither free parts nor balance it still goes and Cleanet pays
    (`billed = cleanet`), up to `FREE_LOGIN_CODES_MONTHLY_MAX` parts a month per company (the endpoint is open;
    the daily `CODE_COMPANY_DAILY_SMS_MAX` is the other brake).
  - **Reserve for service SMS:** a promo distribution may not take the last `PROMO_SERVICE_KEEP` of the
    balance (`CustomerSmsService.promoKeep` → `reserve(..., keep)`), only in a company whose service SMS can
    draw on the balance (limited free parts or `at_cost`; with unlimited free parts the money would be stuck).
    The promo form gets `spendable` / `serviceKeep` and checks the same sum. The rule is `promoServiceKeep`:
    there is no reserve when customer SMS is off or no SMS group is ticked. Before 2026-12-06 that money stayed
    frozen for SMS that never go. With a reserve, the balance card line says how much money promo has and
    how many SMS it buys (`status.forPromo`: «Aksiyaga 60 000 so'm · ≈ 147 ta SMS»). The reserve and the
    price of one SMS are in (i); the reserve is also under the «4 qadam» balance step (`status.keep`).
    Rejected (owner 2026-12-06): «≈ 147 ta SMS · 20 000 so'm buyurtma SMS'iga» next to «80 000 so'm» —
    80 000 does not divide into 147, so the owner read it as a mistake.
  - **One-time promo gift** (owner 2026-12-06). The first time the owner opens the promo page
    (`PromoSmsService.ownerOverview`, never plain `overview`), Cleanet credits `sms_promo_gift` so'm
    (platform setting, default 20 000, 0 = off; super admin «SMS» page). Conditions: promo is open
    (`promoOff`) and the company has no campaign yet. The credit is a ledger row of kind `gift`, ref
    `promo-gift:<company>`, so the unique (`kind`, `ref`) index makes it once per company even under parallel
    requests (`grantPromoGift`). It is not a `topup`: no `SMS_TOPUP_PAID_EVENT`, not revenue. The response
    carries `giftGranted` once, and the page shows a toast; the history row is «Cleanet sovg'asi».
    - The reserve counts only the company's own money: `promoServiceKeep` returns 0 until a `topup` exists
      (`hasPaidIn`: Click or super admin manual, both write `topup`). Otherwise all 20 000 so'm of the gift
      would sit in the reserve and promo would get 0.
    - It is ordinary balance money: in an `at_cost` company, or after the free parts run out, order SMS can
      also spend it.
    - Rejected: a monthly free promo quota in the plan. One button uses it up every month, and the cost is
      Cleanet's. Also rejected: a separate gift pot, because settle and release would have to split refunds.
  - **Excluding people by hand** (owner 2026-12-06: «hamma rozilarga, lekin qaysinidir chiqarib tashlashim
    kerak»). `PromoAudience.exclude` holds customer ids, at most `PROMO_EXCLUDE_MAX`. They come in the
    preview URL, and `sanitizePromoAudience` keeps only UUIDs. `promoAudienceSql` adds `NOT IN` to any
    selection, so the count, the price, the list and the send all use one condition. The id list is saved in
    the campaign's `audience`. The people sheet (`AudiencePeopleSheet`) has a checkbox on each row and a
    server-side name/phone search (`listRecipients` `q`). It still lists excluded people, unticked, so a
    mistake can be undone. The footer shows «N kishiga boradi» and how many were excluded. Rejected: rows that
    link to the customer card, because a click could mean «exclude» or «open».
  - **Promo SMS does not depend on the owner's «Mijozlarga SMS» switch** (owner 2026-12-06): `promoOff`
    ignores the `company` reason, and so do the `promo_sms` entitlement and the consent questions (Kabinet
    `askPromo`, branding `promoSmsOn` in the order form). Only the platform switch, Cleanet's `smsAllowed`
    and the `promo_sms` plan feature close it. Rejected: one switch for both, where a company that turns
    off order SMS loses promo too.
  - **Markup per company** `companies.sms_markup_pct` (`null` = platform; `markupFor`: own → `at_cost` 0 →
    platform). The owner said «ba'zisida bor, ba'zisida yo'q». The company owner never sees the percent or
    the Eskiz price: the owner's API returns only the final per-part price «taxminan»
    (`serviceSmsPrice`, `promoSmsPrice`, promo `partCost`); `markupPct` comes only in the super admin
    responses (`overview(id, true)`, `adminOverview`). The word «tannarx» is not shown to the owner.
  - Rejected: the old silent stop when free parts ran out (customers missed «tayyor» SMS, browser login
    closed, the owner was not told); prepaid-only with no free parts (most companies would never top up, so
    customers would get no SMS); rolling unused parts over (harder to explain, Eskiz is paid monthly); a fixed
    platform price per SMS (a hidden markup — rejected 2026-11-30 too).
- **Billing mode `companies.sms_billing` (2026-11-30, owner's decision):** `included` (default) — service SMS
  use the free plan parts, then the balance (above); promo SMS from the balance with the markup. `at_cost` —
  no free parts, EVERY SMS (service, login codes, promo) from the company balance; markup 0 unless the company
  has its own (`markupFor`, `SmsBalanceService.configFor`), `policy.limit` = 0. Only the super admin sets it (company
  card «SMS → Tannarxda, balansdan», asks first; audit via `PATCH /companies/:id`).
  - `CustomerSmsService.claim`: on a FRESH row only (a queue retry writes no row — never charged twice) it holds
    `segments × part price` (`reserve`, ref `sms:<sms_messages.id>` — `serviceSmsRef`); not enough → the row is
    `no_balance`, the SMS is not sent.
  - `finish`: `not_configured` or a clear Eskiz rejection (`EskizSendRejectedError`, now also thrown by
    `deliver`, also for an invalid number and a failed Eskiz login — nothing was posted) → `release`; any other error (network, 5xx, 408 — it may have gone and been billed) → the
    estimate becomes final (`settle` with delta 0). Rejected: refunding every failure — with zero markup each
    refunded SMS Eskiz still billed is the platform's loss.
  - `settleServiceCosts` (every 5 min, `CustomerSmsCostScheduler`): `status_by_id` → `parseSmsPrice`
    (`total_price`, or `price × parts_count`, only in a FINAL state; 0 counts as «not known yet» — the doc's
    own example is DELIVERED with 0, and taking it would refund the whole hold) → `settle`, `sms_messages.cost`;
    rows rotate by `updated_at`, a give-up logs the raw response. No price
    after `SERVICE_SMS_SETTLE_GIVEUP_HOURS` → the estimate stays. Rejected: a flat platform tariff for service
    SMS (a hidden markup) and splitting Eskiz monthly totals (the Eskiz account is shared by every company).
  - The balance history hides the per-SMS rows (`ref LIKE 'sms:%'`, they would bury top-ups within a day);
    the month's count and net sum come as `serviceThisMonth`.
  - The promo settle uses the mode at settle time (a switch between send and settle applies the new one).
  - The shared Eskiz account: every company balance (not only `at_cost`) may now be spent on service SMS,
    so the platform owner must top up Eskiz in step with company top-ups (`eskizHealth` sums all balances).
  - **Alerts** (`SmsAlertsService`, separate `modules/sms-alerts` — notifications inside `SmsBalanceModule`
    would make a module cycle): the owner of a company whose SMS are paid from the balance (`at_cost`, or this
    month an SMS went `billed = balance` / `no_balance`) gets `sms_balance_low` (balance below
    `SMS_BALANCE_LOW`) or `sms_balance_empty` (an SMS was `no_balance` today), once a day each
    (`companyBalanceAlert`); a company still inside its free parts gets none. The super admin gets
    `eskiz_balance_low` once a day when the Eskiz balance is below the login-codes reserve + all company
    balances + what is left of this month's free plan parts at `sms_service_part_price` (`eskizShortfall`,
    `freeLeftCost`; free parts were added 2026-12-06 — Cleanet pays them from Eskiz too, so the old sum was
    too low; unlimited free parts cannot be estimated and are left out). Two more signals, at once, not
    daily (2026-12-06, owner: «korxonalar to'ldirishi mumkin, men hali Eskiz'ga to'lamagan bo'lishim
    mumkin»): a paid company top-up while Eskiz is short (`SMS_TOPUP_PAID_EVENT` → `onTopupPaid`, one per
    top-up) and a promo distribution stopped as `eskiz_low` (`PROMO_ESKIZ_LOW_EVENT` → `onPromoEskizLow`,
    one per distribution; the owner only sees «vaqtinchalik cheklov»). Since 2026-12-06 the check also runs
    BEFORE sending (`eskizCoversPromo`, `PromoSmsSenderService.eskizCheck`): the form's audience preview says
    `serviceLimited` and shows «Xabarnomani birozdan keyin yuboring» («SMS xizmati yangi xabarnomaga
    tayyorlanmoqda») — calm, with no «xato» / «cheklov» and no word about the balance: nothing was sent yet
    (owner 2026-12-06: the first text «xatolik chiqdi deganday»), «Yuborish» is off, and `createCampaign` refuses with `PROMO_SMS_SERVICE_LIMIT`; a scheduled one is
    checked again when it starts. When the company's own balance is ALSO short, the bar shows the balance line
    first (`notEnoughKeep`): the owner can fix that one; the service message used to hide it (owner 2026-12-06,
    «nega cheklanyabdi»). Owner (2026-12-06): «Cleanet hisobida pul bo'lmasa yubormasin, oldin
    cheklov» — rejected: queueing it and sending once Eskiz is topped up (confusing, it would go at an
    unexpected time). Events, not calls: the balance and
    promo services cannot inject `SmsAlertsService` (module cycle). The super admin home shows a warning
    with the missing sum while Eskiz is short. Rejected: stopping company top-ups while Eskiz is short —
    the gap is Cleanet's to fix, the company would not understand why; auto-retrying SMS Eskiz rejected —
    which Eskiz answer means «no money» is not verified, a wrong guess could send an SMS twice. Free plan parts (`checkQuota`, 2026-12-05, owner's
    request): the owner of an `included` company with limited free parts gets `sms_quota_near` at
    `SMS_QUOTA_NEAR_PCT` % and `sms_quota_used` when they run out (`quotaAlert`), ONCE a month each (the key
    carries the Tashkent month); the text says the balance and what happens next. Rejected: a daily repeat
    after 80 % (the same notice every day is noise). Rejected: a notice per
    `no_balance` SMS (hundreds on the day it runs out).
  - «Platforma → SMS» card «Eskiz hisobi» (`GET /platform/sms/eskiz-health`) shows both sums; «Eskiz narxini
    tekshirish» (`POST /platform/sms/price-check`) asks `status_by_id` for the last sent SMS and says whether
    `parseSmsPrice` recognizes it — press it before switching a company to `at_cost`. Only the price fields
    come back (the phone and text are personal data).
- Two minimums are different things: the Eskiz contract's «at least 300 000» (contract 3.2, platform →
  Eskiz) and our internal `sms_topup_min` 100 000 (company → platform).

## SMS xabarnoma (`modules/promo-sms`, 2026-11-29)
Menu «Marketing → SMS → Xabarnomalar», `/promo-sms`. Who: `COMPANY_ACTIONS.PROMO_SMS_SEND`
(default owner; manager via «Menejer huquqlari») — details in `sms-money-screens.md` «Manager access». DELIBERATELY SEPARATE from
announcements (an announcement sits in the cabinet and bot; the xabarnoma is a one-time PAID distribution;
one form would confuse). Three parts (mock-up in the project notes; Eskiz «Mening matnlarim», the
Mailchimp/Brevo pattern):
- **TEXTS** (`promo_sms_templates`, tab «Matnlar», migration `1793870000000`): a text goes to
  moderation as soon as it is written; an approved one DOES NOT CHANGE and is reused, a rejected one is
  fixed; if the SMS name changes — «Qayta yuborish kerak» (`stale`).
- **A text is FULL, with no variable part (2026-12-02, owner's decision):** it goes to Eskiz by API
  (`EskizSmsService.submitTemplate`), and the API drops the moderator note — so the moderator approves
  every word as fixed. The «Moderatorga izoh» field and its suggestion (~~`suggestPromoComment`~~) were
  removed; a different percent or date is a new text. The `comment` column stays for old rows (no
  longer written; the DTO still accepts and ignores it so an old open page does not get a 400). Rejected:
  submitting promo texts by hand in my.eskiz.uz — every company would need the platform's Eskiz login.
- **DISTRIBUTION** (`promo_sms_campaigns`, `/promo-sms/new`, 3 steps: text → to whom → when): only from an
  approved text, `scheduled` as soon as it is opened (NO draft); a copy of the text (`text`, `full_text`) is
  stored — the result stays even if the text is deleted (`template_id` → NULL).
- **RESULT** (`/promo-sms/:id`): read-only; a scheduled one has «Bekor qilish» (asks first — a cancelled one
  cannot be restored) and shows the current audience estimate, a sent one «Shu matnni boshqa guruhga yuborish».
  Not-sent rows (consent withdrawn, Eskiz rejected, expired) are ONE block with reasons; «unknown» is a separate
  line — those may have gone out. The list card «Shu oy yetkazildi» sums `delivered`, not «ketdi».
- State `scheduled → sending → sent`, `cancelled` + `error`; delivery `promo_sms_deliveries`. Migration
  `1793860000000` drops the SMS columns of announcements and `announcement_sms_*`.
- Server text «<SMS nomi>: <matn>», or the text alone if it names the company (`promoTextNamesCompany`, 2026-12-06)
  (`composePromoSms`, Latin only, at most 2 parts; NO
  «Rad etish» line — owner's decision; opting out is the cabinet switch and the card's «SMS yubormaslik»).
  EXACTLY this text (`full_text`) goes to moderation and sending. State: cron, Eskiz list (per text).
- **TO WHOM** (`promo-sms-audience.ts`): all consenting · those who ordered · not yet ordered · N days since
  the last order (7–730, quick picks 30/60/90/180/365) · regular (3+ finished) · lapsed (one rule with
  «Mijozlar → Yo'qotilgan» — `lapsedForStage`). ALWAYS intersected with `promoSmsRecipientSql` (equal to
  TS `canReceivePromoSms` in an int test). Estimate = parts × recipients × «one part price» («bir qism narxi») (platform, default
  370) + markup. Limits: `promo-sms-rules.ts` (a text up to 400 characters, 2 parts, 200 per batch).
- **Send** (`PromoSmsSenderService`): «Hozir» or a time; NEVER 18:00–09:00 (Tashkent) — moved to the next
  09:00 (`promoSmsSendTime`); the tick neither starts nor sends batches then (`isPromoSmsQuietHour`), so a
  half-sent one resumes at 09:00. Source: the Presidential decision of 2026-07-15 (in force 2026-11-01) bans
  promo calls and SMS over mobile networks 18:00–09:00. Rejected: the bot's 21:00–09:00 (`BOT_QUIET_FROM_HOUR`,
  used until 2026-11-30 — it broke the law 18:00–21:00); the Telegram bot is not mobile SMS and keeps it. On start (a 30 s tick): the text is approved and still the same, the company SMS
  policy, recipients (at most N to one customer in 30 days — `PromoSmsSenderService.monthlyMax`: the company's own number set by super admin, else the platform's, default `PROMO_SMS_MONTHLY_MAX`; 2026-12-06, rejected: the owner editing it — spam hurts the shared Eskiz account), the Eskiz balance −
  price ≥ the login-codes reserve (`eskiz_low`), then an estimate HOLD on the company balance (ref =
  the xabarnoma). Then: a snapshot of recipients, `dispatch_id` (`promo_sms_dispatch_seq`), `send-batch` in
  chunks of 200, `callback_url` `/sms/eskiz-callback/<secret key>`. A row is `submitted` BEFORE the request;
  an unanswered batch becomes `unknown` and is NEVER resent. The callback writes only the state. Settle: once no
  row is `submitted`/`unknown` (callback, poll), at the latest `PROMO_SMS_SETTLE_AFTER_HOURS`. Sum of per-SMS prices
  (`dispatchPriceSum`, all known — the `total-by-dispatch` total lagged, owner 2026-12-06), else `total-by-dispatch`
  (`is_ad=1`, raw `settle_raw`, `parseDispatchSpent`); unrecognized → the hold STAYS. Nothing went → `release`.
- **Send fixes (2026-11-30):**
  - Start is per xabarnoma: an error while preparing (Eskiz balance request failed and so on) puts it back
    to `scheduled` if no money is held yet; if the hold exists, it is released and the xabarnoma stops with
    `send_failed` (the hold is ONE per xabarnoma — `UQ_sms_balance_entries_kind_ref`, it cannot be taken
    twice). A `sending` one with no `dispatch_id` after 10 minutes (`recoverStuck`) — the process stopped
    mid-preparation — gets the same treatment. Rejected: retrying with a new hold ref (two ledger refs for
    one xabarnoma).
  - On start the text is checked again (`templateStillApproved`): a text that became «Eskiz'da topilmadi»
    or rejected after scheduling → `not_approved`. A text deleted from our system does not stop it (Eskiz
    keeps it).
  - A clear 4xx from `send-batch` (`EskizSendRejectedError`) → rows `rejected`: NOT counted as sent, NOT in
    the settle, shown separately in the result; 429 → back to `pending`. Network errors, 5xx and 408 stay
    `unknown` (the SMS may have gone). The result also shows the `unknown` count.
  - The 30-day cap also counts `pending` rows of other running xabarnomas.
  - The `eskiz_low` check also subtracts the not-yet-sent parts of every other running xabarnoma
    (all companies — the Eskiz account is shared; `get-limit` does not see them yet).
  - A new text goes to Eskiz FIRST and is saved only if Eskiz took it; an Eskiz error is a 400
    (`PROMO_SMS_ESKIZ_FAILED`), not a 500. Rejected: save first and mark «not sent» — a retry made a
    second copy.
  - The service-SMS setting «no SMS to Telegram users» (`customerSmsAlsoTelegram`) does NOT apply here: the
    xabarnoma never goes by Telegram, so the filter excluded every bot-consenting customer. Rejected: sending
    the xabarnoma to them through the bot (that is an announcement, a different path).
  - If SMS cannot be sent at all (platform switch off, not configured) for more than
    `PROMO_SMS_STALE_HOURS`, the remaining rows become `expired` and are not sent late (a promo
    the next day is stale); nothing went → `release`. Rejected: waiting until SMS is back on.
  - `canReceivePromoSms` also checks `isActive`, exactly like `promoSmsRecipientSql`.
  - A blacklisted customer (`isBlacklisted`) gets NO promo SMS even with consent (owner's decision,
    2026-11-30). Rejected: leave it to the owner to pick the audience — one forgotten filter sends a
    promo to someone the company refuses to serve.
  - The «SMS xabarnoma» page fact «SMS olishga rozi» is the plain consent count; the exact
    recipient count (30-day cap applied) is on the new-distribution form.
  - The form blocks a time already passed today (the server would silently send «now») and when SMS
    is off; «N days» also takes any number 7–730, not only the quick picks.
  - **Delivery state without the callback (2026-11-30):** every 10 minutes, until the settle
    (`PROMO_SMS_POLL_HOURS`), `pollStatuses` reads `get-user-messages-by-dispatch` (paged, `is_ad=1`)
    and applies each row's `status` by `user_sms_id`; a row Eskiz lists is at least «ketdi» (an
    `unknown` one too). `user_sms_id` is the short `ref` (BIGSERIAL, migration `1793900000000`) — Eskiz
    allows at most 12 characters; the uuid used before did not fit, so callbacks did not match.
    Rejected: `status_by_id` per SMS (one request per message).
  - `settleDue` takes the ones whose Eskiz answer was not recognized (`settle_raw` set) LAST, so they do not
    block new settlements.
- Moderation submit and send run ONLY in production (or `PROMO_SMS_DEV=1`). It does not touch the service
  SMS path (`claim`, `SmsChannel`) — guard.

- **Link to a promotion (2026-12-02):** when the text contains a promotion code, the
  campaign is linked to it on creation (`promo_sms_campaigns.promotion_id`,
  `promoCodeInText`). The campaign page then shows «Jo'natmadan keyin N kishi … bilan buyurtma
  berdi». The rule lives in [`orders/promotions.md`](../orders/promotions.md) («Report and
  SMS link»).

## Rules for companies — «Qoidalar» tab (2026-11-30, owner's request)
- The third tab of `/promo-sms` (`PromoSmsRulesTab`, texts `smsCampaigns.legal.*`): the advertising law
  O'RQ-776 (art. 6 language, 16 content, 21 prize promotions, 30 telecom = prior consent, 49 responsibility),
  the Presidential decision of 2026-07-15 (written/electronic consent, 18:00–09:00) and the Eskiz contract,
  in the company's words, each card with its source. Why: the COMPANY is the advertiser and answers for the
  content (art. 49); Cleanet as the distributor answers for time and channel.
- Before the first distribution the owner accepts them once (`POST /promo-sms/rules/accept`; who, when and the
  version on `companies.promo_sms_rules_*`, migration `1793920000000`); `createCampaign` refuses with
  `PROMO_SMS_RULES_NOT_ACCEPTED` otherwise. When the rules change in substance, bump `PROMO_SMS_RULES_VERSION`
  — every company accepts again. Rejected: asking on every send (owners click without reading); scattering the
  rules across hints (no single place to read them).
- A price in a foreign currency is refused on the server (`PROMO_SMS_CURRENCY_RE`, problem `currency` — art. 16).
- The text dialog shows a live checklist (`promoTextChecks`): Latin, parts, a deadline, a phone, unproven «eng …»
  claims, currency, prize words. Only currency and length block saving. Eskiz does NOT publish its moderation
  rules (searched 2026-11-30), so the items come from the law and the contract. Rejected: the old static
  «Moderatsiya qoidalari» dialog — it did not look at the text being written.
- «Ancha vaqtdan beri kelmaganlar» is one sentence with a dropdown in human units (`PROMO_INACTIVE_PRESETS`:
  2 weeks … 1 year) plus «Boshqa muddat» for any 7–730 days. Rejected: «30 kun / 60 kun» chips plus a
  separate, truncated number field.

## One home per fact on «SMS xabarnoma» (2026-12-06, owner's request and approved mock-up)
Complaint: «hammasi har xil joyda» — the page did not show the balance before the first send, one balance
read «≈ 67 aksiya SMS'i» here and «≈ 245 ta SMS» in settings, the top-up link led to a page without a top-up,
and the rules were one 11-item list.
- **Status row, ALWAYS** (`PromoSmsStatusStrip`; layout since 2026-12-23 in [sms-money-screens](sms-money-screens.md)):
  the balance in promo SMS (`promoSmsLeft` = `spendable` / `partCost`, the same number as the send form), consented
  with sources and «Ko'paytirish» (a sheet: Kabinet link + QR via `KabinetLinkRow`, bot, staff, each with its
  count). «Shu oy» only once a campaign has started — the 2026-11-30 rejection of zero tiles stands.
- **Setup has 4 steps**: rules → approved text → consent → balance (`setupStage` `balance`: `promoSmsLeft`
  below the consented count; the button opens the top-up). With nobody consented the balance step only says what
  the balance covers (before 2026-12-23 it claimed «rozilarning hammasiga yetmaydi» with money on the balance),
  and the button of the consent step opens the `ConsentGrowSheet`.
- **Rules tab is one column** (owner 2026-12-06 rejected two side-by-side columns — «ikki qator»), in reading
  order: «Tizim o'zi cheklaydi» (`PromoSmsLimitsList` — only what the server enforces:
  consent, 09–18, 2 per 30 days, Eskiz approval, currency, balance) and the legal list (collapsed rows, same
  texts and `PROMO_SMS_RULES_VERSION`). The send form opens the same list (`PromoSmsLimitsPopover`).
  Cyrillic is NOT listed — it only warns (price ×2), it does not block.
  Last comes `PromoRulesSignature`, like the end of a document (owner picked it 2026-12-24): three commitments,
  then company, owner, date and ONE button; the signed state stays. Rejected: checkbox + dead button, sticky row.
- **«Matnlar»** shows the SMS name and edits it in place (`SmsNameDialog`, [sms-money-screens](sms-money-screens.md)).
- **Balance elsewhere is one line** (~~`SmsBalanceLine`~~ until 2026-12-06; now the «SMS» section, see
  [sms-money-screens](sms-money-screens.md)). Rejected: the big card with both counts side by side; promo counts live only on this page.

## Status cards, in-place top-up and the send form (2026-12-06, second pass)
The first status row was rejected as «tartibsiz» (money smaller than the count beside it, a green «≈ 0», two-line
grey text in cards, mixed button styles, unequal widths) and «To'ldirish va tarix» jumped to the «Obuna» tab
(«hamma narsa chalkash»). Now:
- Every value the same size, one small outline action top right (still true in the 2026-12-23 layout).
- **Top-up and history open in place** (`SmsBalanceActions`: the same `SmsTopupDialog` and `SmsBalanceLedger` as
  «Obuna»), on the promo page, its setup step, the send form and the «SMS» section. With online top-up off
  the button opens a panel that says «Cleanet bilan bog'laning». Click returns to the tab it started on
  (`smsPaid=1`, see [sms-money-screens](sms-money-screens.md)). Rejected: links away to another page.
- **Send form**: texts under moderation are listed (not selectable); «Yangi matn yozish» opens `TemplateDialog`
  in place; each «Kimga» card shows its count (`GET /promo-sms/audience/counts`, `audienceCounts`); the preview
  says how many consented are at the 30-day cap (`audienceSummary` → `capped`); «Qachon» is one line («Bugun
  10:00 da ketadi. Ro'yxat va narx o'shanda hisoblanadi.» — `prepare` counts and reserves at send time); the
  button is «Rejalashtirish» or «Hozir yuborish», the latter after a short confirm (SMS and money don't come back).
- **Server**: a «Hozir» campaign is refused when the spendable balance does not cover it (`PROMO_SMS_BALANCE`,
  `assertBalanceCovers`); before, only the form checked and `prepare` stopped it with `balance` later.

## Campaign result and list (2026-12-06, approved mock-up)
- Sub-pages use `PromoSmsSubHeader` (`PageHeader` + «← SMS xabarnoma»; rejected: `DetailHeader`). The result says
  it in words; held money is an amber notice with the latest settle time; a scheduled one shows `ScheduledCard`.
  «Kimlarga yuborildi» (`CampaignRecipients`, `GET /promo-sms/:id/recipients`): `promoRecipientGroup` +
  `promoRecipientReason`; table, search, `PROMO_RECIPIENTS_PAGE`.
  The «Kimga boradi» sheet lists capped people apart with their next date (`listCapped`, 2026-12-06).

## Eskiz API limits for texts
- Eskiz has NO delete and NO edit of a text (only `POST /api/user/template` and `GET /api/user/templates`,
  checked from its docs 2026-11-30). So: a text deleted from our system STAYS in the Eskiz cabinet (the
  delete dialog says so); one deleted from the Eskiz cabinet (in moderation or approved) that is not in the
  list for more than 15 minutes becomes «Eskiz'da topilmadi» (`moderation_raw = 'missing'`) and no
  distribution can be opened from it. Compared by cron (10 minutes) and when «Matnlar» opens (once a minute
  per company).
