# SMS money on screens — the «SMS» section

Applies to: `frontend/src/pages/sms/**`, `frontend/src/components/notifications/CustomerSmsAutoTab.tsx`, `frontend/src/components/notifications/CustomerSmsSettingsTab.tsx`, `frontend/src/components/notifications/SmsBalanceHistoryCard.tsx`, `frontend/src/components/notifications/SmsBalanceActions.tsx`
Guard specs: `backend/src/modules/sms-balance/sms-balance.int.spec.ts`
Last verified: 2026-12-06

Money rules (balance, reserve, gift, prices): [promo-and-balance](promo-and-balance.md). This file says WHERE
the owner sees SMS. Owner, 2026-12-06: «obuna alohida narsa, SMS balansi boshqa narsa»; promo AND order SMS
are paid from ONE balance, so everything about SMS lives in ONE section (mock-up
`docs/mockups/2026-12-06-sms-bolimi.html`).

- Sidebar: ONE item «SMS» inside «Mijozlar bilan ish» (replaced «SMS xabarnoma»; `alsoActivePaths` keeps
  it lit on `/promo-sms`), company admin only. Three tabs, path-based (`SmsSectionHeader`, underline style)
  because the promo page has its own `?tab=texts|rules` segment tabs:
  - «Hisob» `/sms` (`SmsAccountPage`) — the ONE money home: `SmsVerdict` (same sentence as «Avtomatik SMS»),
    three tiles — balance (gift mentioned once under it from `overview().gift`; NOT a separate balance, owner:
    «balans bitta bo'laversin, boshida qancha taqdim etilganini bilsa bo'ldi»), the plan's free SMS left
    this month (same numbers as `SmsMonthCard`), both per-SMS prices — then `SmsBalanceHistoryCard`
    (this month's spend: order SMS `serviceThisMonth`, promo `promoThisMonth` = the promo page's rule, plus
    the history). «To'ldirish» is in the header; `?topup=1` opens it (alerts `sms_balance_low/empty` link
    to `/sms?topup=1`). No «≈ N ta xabarnoma» here — it depends on the order-SMS reserve.
  - «Xabarnomalar» `/promo-sms` — the promo page; its balance is ONE line (`PromoSmsStatusStrip`: sum,
    «≈ N ta SMS» by `promoSmsLeft`, the same as the send form, a «tarix» link to `/sms`, in-place top-up).
  - «Avtomatik SMS» `/sms/auto` (`CustomerSmsAutoTab`) — the SMS side of customer messages: the switch,
    «Bu oy», which topic goes by SMS (+ login codes), who gets SMS, the SMS name, the Kabinet link.
- «Sozlamalar → Mijozlarga xabarlar» keeps only the Telegram column and one SMS line linking to
  `/sms/auto`. The topics table is saved WHOLE by the server, so each page refetches it and replaces only
  its own channel. «Sozlamalar → Obuna» is subscription only.
- Top-up always opens in place (`SmsBalanceActions`); Click returns to the tab it started on (`back`:
  `account | promo | auto`, closed list `SMS_TOPUP_BACK_PATH`; old keys `subscription`/`sms` map to the
  new tabs; old `/settings?tab=subscription|sms` links with `topup`/`smsPaid` redirect).
- Rejected: «Sozlamalar → To'lovlar» as the home (one day, 2026-12-06 — subscription and SMS mixed);
  «Mijozlarga xabarlar» as the home (12-05: money not in a settings page); three sidebar rows or a group
  inside a group; moving the whole Telegram + SMS table to «SMS» (Telegram is not SMS); four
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
