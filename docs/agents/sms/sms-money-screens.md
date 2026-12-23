# SMS money on screens — the «SMS» section

Applies to: `frontend/src/pages/sms/**`, `frontend/src/components/notifications/CustomerMessagesTab.tsx`, `frontend/src/components/notifications/SmsBalanceHistoryCard.tsx`, `frontend/src/components/notifications/SmsBalanceActions.tsx`
Guard specs: `backend/src/modules/sms-balance/sms-balance.int.spec.ts`, `backend/src/modules/promo-sms/promo-sms-access.spec.ts`
Last verified: 2026-12-07

Money rules (balance, reserve, gift, prices): [promo-and-balance](promo-and-balance.md). This file says WHERE
the owner sees SMS. Owner, 2026-12-06: «obuna alohida narsa, SMS balansi boshqa narsa»; promo AND order SMS
are paid from ONE balance, so everything about SMS lives in ONE section (mock-up
`docs/mockups/2026-12-06-sms-bolimi.html`).

- Sidebar: inside «Mijozlar bilan ish» a collapsible «SMS» submenu (a `NavItem` with `children`, drawn by
  `SidebarNavSubmenu`) with three pages, company admin only. Each page has its own header; no section
  tabs (owner 2026-12-06 rejected, the same day: one «SMS» row with page tabs — a shared header and a tab
  row made it unclear where buttons go; a separate top-level «SMS» group; invented underline tabs):
  - «Hisob» `/sms` (`SmsAccountPage`) — the ONE money home: `SmsVerdict` (with SMS off, a button to «Avtomatik xabarlar»), «To'ldirish» in the balance tile (never in
    a shared header),
    four `StatusTile`s (the shared card, `components/common/StatusTile.tsx`) — balance (gift mentioned once under it from `overview().gift`; NOT a separate balance, owner:
    «balans bitta bo'laversin, boshida qancha taqdim etilganini bilsa bo'ldi»), the plan's free SMS left
    this month (same numbers as `SmsMonthCard`), and the two per-SMS prices as SEPARATE tiles (owner 2026-12-06) —
    then «Bu oy SMS'ga balansdan» as three tiles (`SmsMonthTiles`) and `SmsBalanceHistoryCard`
    (this month's spend: order SMS `serviceThisMonth`, promo `promoThisMonth` = the promo page's rule, plus
    the history). `?topup=1` opens the top-up (alerts `sms_balance_low/empty` link
    to `/sms?topup=1`). No «≈ N ta xabarnoma» here — it depends on the order-SMS reserve.
  - «Xabarnomalar» `/promo-sms` — the promo page; its balance is ONE line (`PromoSmsStatusStrip`: sum,
    «≈ N ta SMS» by `promoSmsLeft`, the same as the send form, a «tarix» link to `/sms`, in-place top-up).
  - «Avtomatik xabarlar» `/sms/auto` (`CustomerMessagesTab`, mock-up
    `docs/mockups/2026-12-06-avtomatik-xabarlar.html`) — EVERY message the customer gets by itself, Telegram
    AND SMS together (owner: «hammasini bir yerdan boshqaramiz, SMS'ga kirmagan taqdirida ham»): two channel
    cards (Telegram: bot connected, active customers in the bot `overview().telegram`, free; SMS: switch,
    sent / free left / not sent + «nega?», as `StatusTile`s), then «Qaysi xabar qayerga ketadi» — a table by
    stage (`AutoMessagesTable`, owner picked it 2026-12-23): when it goes, a real sample text
    (`customerTopicSmsSamples`), Telegram, SMS, each in its OWN column. Before, name, timing and sample were
    three grey lines in one cell («hamma narsa aralashib ketibdi»). A channel that does not work shows its
    switches OFF with the reason in the column head; the saved choice is kept. The one sentence above the
    table follows the channel state (`messageRoute`). Rejected: a card per stage, a list with folded samples,
    per-row framed pills. Then who gets SMS,
    the SMS name, the Kabinet link. «Sozlamalar → Mijozlarga xabarlar» is gone; `?tab=sms` redirects here.
    The topics table is saved WHOLE by the server, so this page and «Xodimlarga xabarlar» refetch it and
    replace only their own topics. «Sozlamalar → Obuna» is subscription only.
- Top-up always opens in place (`SmsBalanceActions`); Click returns to the page it started on (`back`:
  `account | promo | auto`, closed list `SMS_TOPUP_BACK_PATH`; old keys `subscription`/`sms` map to the
  new pages; old `/settings?tab=subscription|sms` links with `topup`/`smsPaid` redirect).
- Rejected: «Sozlamalar → To'lovlar» as the home (one day, 2026-12-06 — subscription and SMS mixed);
  «Mijozlarga xabarlar» as the home (12-05: money not in a settings page); three sidebar rows or a group
  inside a group; SMS column in «SMS» and Telegram column in settings (one decision on two pages, built
  and replaced the same day); four
  `CUSTOMER_SMS_GROUPS` switches (the UI never exposed them — a second control for the same decision).
  Manager access to «Xabarnomalar» (owner said yes) needs its own configurable action — not done yet.
- Super admin: «Obuna va to'lovlar» on the company page; all top-ups also in «Tariflar va obuna →
  To'lovlar» (`PlatformPaymentsService`).

## History: one send — one row (owner 2026-12-06)

The ledger keeps `reserve` + `settle` (the hold is a real deduction, so two parallel sends cannot
spend the same money twice), but the owner read «−814, then +55» as «took it and gave some back».
`ledgerRows` folds each send into ONE row: finished → `spent` (net price), still sending → `held`
(grey, no sign, «haqiqiy narxi shu yerda turadi» hint), released → no row (the money never left).
Only the view changes; balance and ledger rows are untouched. Rejected: writing no ledger row until
the price is known — the balance would show money that is already promised to Eskiz.

## Manager access (2026-12-07)

The «Xabarnomalar» page (`/promo-sms`) is guarded by the configurable action
`COMPANY_ACTIONS.PROMO_SMS_SEND` (2026-12-07; owner 2026-12-06: «rahbar ruxsat bergan menejer faqat
Xabarnomalarni ko'radi») — default owner only, the manager gets it from «Menejer huquqlari» (group
`promo_sms`). It is assignable to the manager ONLY, not the operator: a public message in the company's
name and the company's SMS money are a supervision decision. The manager sees a flat «Xabarnomalar» menu
item, not the «SMS» submenu («Hisob» and «Avtomatik xabarlar» stay the owner's). Two things stay owner-only
even with the right: accepting the rules (`acceptRules`, the company's legal commitment — the manager sees
«Qoidalarni korxona rahbari qabul qiladi») and topping up (`/sms-balance`, money — `SmsBalanceActions`
shows no button to others). The one promo notification, `promo_sms_stopped` (2026-12-07 audit: a scheduled
announcement that could not start — balance, Eskiz, no consenting customers — was cancelled silently),
goes to everyone holding the right (`NotificationRecipientsService.byAction`, `SmsAlertsService.onPromoStopped`);
balance alerts are about money and stay the owner's.
Rejected: giving the manager the whole «SMS» section (it holds money and the customer-message settings).
