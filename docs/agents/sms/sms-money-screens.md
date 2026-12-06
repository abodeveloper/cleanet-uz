# SMS money on screens — one home

Applies to: `frontend/src/components/subscription/SubscriptionSettingsPanel.tsx`, `frontend/src/components/subscription/SmsBalanceBillingCard.tsx`, `frontend/src/components/notifications/SmsBalanceActions.tsx`
Guard specs: `backend/src/modules/sms-balance/sms-balance.int.spec.ts`
Last verified: 2026-12-06

Money rules (balance, reserve, gift, prices): [promo-and-balance](promo-and-balance.md). This file says WHERE
the owner sees SMS money. Decided by the owner on 2026-12-06 after the «hammasi sochilib yotibdi» audit:
the same balance showed in full (sum, top-up, history) on three pages with two different «≈ N ta SMS».

- The home is the owner's «Sozlamalar → To'lovlar» (tab key `subscription`, was «Obuna»; mock-up
  `docs/mockups/2026-12-06-tolovlar.html`). Top: subscription and SMS balance side by side (`SmsBalanceTile`:
  balance, BOTH per-SMS prices, «To'ldirish»); then the subscription payment card; then «SMS balansi —
  harakatlar» (`SmsBalanceHistoryCard`) with this month's spend from the balance — order SMS
  (`serviceThisMonth`) and promo (`promoThisMonth`: campaigns started this month, `cost` + the `reserved` of
  unpriced ones — the same rule as the promo page's «Sarflandi · ushlab turilibdi», not a ledger sum, so the
  two pages cannot disagree); then subscription payments and contacts. Elsewhere one identical line
  (`SmsBalanceLine` in «Mijozlarga xabarlar»; the promo page keeps its approved card with «Xabarnomaga N so'm ·
  ≈ M ta SMS», the only place a promo SMS count is shown). Top-up always opens in place (`SmsBalanceActions`);
  the history exists only in «To'lovlar». Click returns to the page the top-up started on (`back` in
  `POST /sms-balance/topup`, closed list `SMS_TOPUP_BACK_PATH`; `useSmsPaidReturn` shows the note and
  refetches). Rejected: «Mijozlarga xabarlar» as the home (12-05: money not in a settings page); the
  balance with «≈ 343 ta SMS» (order price) next to the promo page's «≈ 112 ta» — one sum, two counts, read
  as an error; top-up + history copies on three pages. Super admin: «Obuna va to'lovlar» on the company page
  (the history: last 100 rows, 10 at a time); all companies' top-ups also sit in «Tariflar va obuna →
  To'lovlar» next to subscription payments (`PlatformPaymentsService`, 2026-12-06). Alerts
  `sms_balance_low/empty` link to `?tab=subscription&topup=1`.

## History: one send — one row (owner 2026-12-06)

The ledger keeps `reserve` + `settle` (the hold is a real deduction, so two parallel sends cannot
spend the same money twice), but the owner read «−814, then +55» as «took it and gave some back».
`ledgerRows` folds each send into ONE row: finished → `spent` (net price), still sending → `held`
(grey, no sign, «haqiqiy narxi shu yerda turadi» hint), released → no row (the money never left).
Only the view changes; balance and ledger rows are untouched. Rejected: writing no ledger row until
the price is known — the balance would show money that is already promised to Eskiz.
