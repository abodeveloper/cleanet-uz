# SMS money on screens — the «SMS» section

Applies to: `frontend/src/pages/sms/**`, `frontend/src/pages/promo-sms/**`, `frontend/src/components/notifications/CustomerMessagesTab.tsx`, `frontend/src/components/notifications/SmsBalanceHistoryCard.tsx`, `frontend/src/components/notifications/SmsBalanceActions.tsx`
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
  - «Hisob» `/sms` (`SmsAccountPage`) — the ONE money home. Layout picked by the owner 2026-12-23 («katta
    balansli»), instead of seven equal tiles where nothing stood out:
    - `SmsBalanceCard`: the balance, how many order SMS it buys, the SMS state as a chip with one sentence
      (`smsVerdict`), «Balansni to'ldirish», both per-SMS prices. With SMS off, a button to «Avtomatik xabarlar».
    - `SmsMonthSpendCard`: the plan's free SMS with a bar, then what this month took from the balance. The rows
      add up to the total: a promo price that is not final yet is counted in its own row.
    - `SmsBalanceHistoryCard`: the activity. The gift is one row there, not a separate balance (owner:
      «balans bitta bo'laversin, boshida qancha taqdim etilganini bilsa bo'ldi»).
    - An unconfirmed Click payment younger than 72 hours is announced on top (`freshUnconfirmed`): the money may
      have left the card without reaching the balance. Before, only Cleanet saw it.
    `?topup=1` opens the top-up (alerts `sms_balance_low/empty` link to `/sms?topup=1`). No «≈ N ta xabarnoma»
    here — it depends on the order-SMS reserve. Rejected: one card with three equal columns; numbered steps
    «avval tekin SMS, keyin balans» (empty first step in an `at_cost` company).
  - «Xabarnomalar» `/promo-sms` — the promo page; it shows how many promo SMS the balance covers
    (`PromoSmsStatusStrip`, `promoSmsLeft`, the same as the send form) with an in-place top-up; layout below.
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

## promo-sms page layout (2026-12-23, owner picked it from three drawings)
Before: three unlike cards, then one table where a campaign being sent was lost among old ones and half the
cells were «—»; on a phone the list started three screens down.
- `PromoSmsStatusStrip` is ONE card with three columns (consent, what the balance covers, this month), each with one
  number and one hint. The balance is counted in SMS; the total sum, the service reserve and the free-SMS note are
  in the «?». Red, with a sentence, only when it does not cover the consented. No «tarix» link — «SMS → Hisob» is
  one menu row away.
- `PromoSmsCampaigns`: `sending` and `scheduled` are cards on top («Hozir va rejada», `splitCampaigns`), the rest is
  the «Yuborilganlar» table, every fact in its own column. Rejected: a card per campaign (results cannot be
  compared) and a list with date and audience in one grey line (also rejected 2026-12-06).
- **The sending bar is sent of ALL people** (`campaignProgress`). Before, it was delivered of sent, so a campaign that
  had just started looked almost done. A finished one is delivered of sent, the same as the result page
  (`campaignOutcome`); while no report has come and the price is not final it says «yetgani tekshirilyapti»,
  not «0 tasiga yetdi».
- «Kod bilan N kishi buyurtma berdi» is in the list too: `listCampaigns` and `viewCampaign` share one query
  (`campaignPromoResults`).
- One green button per tab: «Yangi SMS jo'natma» only on «Jo'natmalar»; «Yuborish» in the texts table is outlined.

## History: one send — one row (owner 2026-12-06)

The ledger keeps `reserve` + `settle` (the hold is a real deduction, so two parallel sends cannot
spend the same money twice), but the owner read «−814, then +55» as «took it and gave some back».
`ledgerRows` folds each send into ONE row: finished → `spent` (net price), still sending → `held`
(grey, no sign, «haqiqiy narxi shu yerda turadi» hint), released → no row (the money never left).
A promo row links to its report (`campaignId`).
Only the view changes; balance and ledger rows are untouched. Rejected: writing no ledger row until
the price is known — the balance would show money that is already promised to Eskiz.

## Numbers must match the balance (2026-12-23)

Checked on request («mexanizmda xatolik bordir»). The balance was right, the view was not:
- **The history adds up to the balance** (`withServiceMonths`): order SMS stand as one row per month (kind
  `service`). They were left out, so topped-up money had no visible trace. Rejected: a row per SMS (buries the
  top-ups). When the list is cut (`historyTruncated`) the page says so, and older months are cut with it.
- **An order SMS belongs to the month it was SENT** (`SERVICE_SENDS_SQL`, shared with the super admin page):
  the price difference that comes back next month used to make «bu oy» negative; a released SMS was counted.
- **A send and its settlement are read together** (`historyEntries`): with one flat limit a cut pair looked
  like money still on hold.
- **The verdict is the state NOW** (`smsVerdict`): one `no_balance` SMS kept «balans tugagan» until the end of
  the month even after a top-up. Now «empty» = the balance cannot pay one SMS; the missed ones are a separate
  sentence. `checkCompanies` also ignores refusals older than the last top-up.

## SMS name editing (2026-12-24)

«Xabarnomalar → Matnlar» → «O'zgartirish» opens `SmsNameDialog` in place (owner only, like the endpoint).
Before that it linked to «Avtomatik xabarlar», where the name card shows only while order SMS are ON; a
company with them off landed on a page with nothing to edit (owner's complaint). Announcements need the
name regardless of that switch. The dialog says how many approved texts must go through Eskiz again.
`SmsNameField` / `smsNameOk` are shared with «Avtomatik xabarlar». Rejected: showing the name card there
while SMS are off, since the owner would still be sent to another page to edit what they see here.

## Text dialog (`TemplateDialog`, 2026-12-24)

- One «Mijozga shunday boradi» preview (the server's `composePromoSms` form) replaced four scattered grey
  notes. Problems come first, one per row with a fix beside it («Raqamni qo'shish»); passed checks sit in
  one line below. «Qoidalar» and the phone setting open in a new tab, since leaving lost the typed text.
- SMS parts are counted by `sms-text.ts`, a copy of the server's `smsPlain` / `smsSegments`. Before that
  Cyrillic or emoji text showed «1 SMS» while the server billed 2–3 or refused it. Change both together.
- The deadline is asked only when the text makes an offer (%, chegirma, aksiya); a price is not a phone.
- Picking a sample keeps the owner's own text («Yozgan matnimni qaytarish»). Rejected: a confirm dialog on
  every sample, which would slow down browsing them.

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
