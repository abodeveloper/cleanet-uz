# Super admin «SMS» page

Applies to: `frontend/src/components/platform/PlatformSmsTab.tsx`, `backend/src/modules/sms/sms-code-templates.service.ts`,
`frontend/src/pages/platform/PlatformSmsPage.tsx`, `backend/src/modules/sms-alerts/platform-sms-overview.service.ts`
Guard specs: `backend/src/modules/sms/sms-code-templates.service.spec.ts`, `backend/src/modules/sms-alerts/sms-alerts.int.spec.ts`
Last verified: 2026-12-07

Built from the mock-up the owner approved on 2026-12-06. Money rules: `promo-and-balance.md`; templates and policy: `customer-sms.md`.

**Where it lives (2026-12-07, owner «ha, ko'chir»):** the four cards below are the «Sozlamalar» tab of
«SMS xizmati» (`/platform/sms?tab=settings`), no longer a «Sozlamalar → SMS» tab. Prices, markup, free
parts and the gift are money decisions (the same reason plans left «Sozlamalar»), and the Eskiz verdict was
shown twice. The whole tab moved, Eskiz connection included — splitting it would put one topic in two
places. Old links (`/settings?tab=platform-sms`, the Eskiz-low notification, the dashboard card) go to the
new place.

Four cards, in working order:
1. `SmsStatusCard` — the platform switch, then the Eskiz verdict in words (`eskiz-health`): «Eskiz'da N so'm
   yetmaydi — korxonalarning aksiya SMS'lari yopiq». When Eskiz is above the reserve, it says how much is left
   for promo instead (`eskizCoversPromo` uses `eskiz − reserve`). The four numbers sit under the verdict.
2. `SmsMoneyCard` — every money rule with one «Saqlash»: markup, part prices, the monthly free parts (the
   platform default when a plan has no number; it moved here from «Ulanish»), minimum top-up, the gift, the
   Eskiz reserve and the Click switch. Hints are under (i). The Eskiz price check is at the bottom.
3. `SmsConnectCard` — email, API password and sender, with the test SMS in the same card.
4. `SmsTemplatesCard` — templates that are not approved stay open under «E'tibor kerak». Approved ones are
   folded by group, and company code texts are one folded row. The platform company is left out of
   `companySamples`, because it has no customers.

Rejected: the old «1 Ulash · 2 Sinab · 3 Shablonlar» strip, which did not match the card order; all 28
templates open (the page was ~6 700 px); the reserve called «Kirish kodlari zaxirasi» (it guards order SMS
too and closes promo). The sample company «EcoWash Navoiy» stays: Eskiz approved the texts with it, and
`matchEskizTemplate` compares the full text.

Cards use `DetailSection` (icon, title, one hint line), the same as every titled card. The owner asked
for one card header everywhere. A folded group shows its rows under a top border with spacing, and the
row button has no browser focus outline.

## «SMS xizmati» overview (`/platform/sms`, 2026-12-07)

Owner, 2026-12-06: «javobgarlik bo'ynimda, mening hisobimdan ketyapti» — who holds how much, who topped up
how much, who used how much, what was sent. The owner asked the agent to decide and build it without a
mock-up approval, so every choice below is listed to be reversible. Screenshots:
`docs/mockups/2026-12-07-platform-sms.jpg`, `docs/mockups/2026-12-07-platform-sms-sent.jpg`.

One super admin menu item (`PlatformSmsPage`) with three standard tabs: «Korxonalar» (read-only money),
«To'ldirishlar», «Sozlamalar» (the rules above). Order on the page: what needs attention in words (Eskiz
shortfall, companies whose SMS stopped on `no_balance`, unconfirmed Click top-ups, announcements whose
Eskiz price was never recognised — `unsettledPromos`, their reserve stays held; 2026-12-07 audit, rejected:
charging the estimate on its own, the promo estimate is high on purpose) → six `StatusTile`s →
the company table → a row opens a right sheet with what that company sent.

Data: `PlatformSmsOverviewService.overview()` (one grouped query, no query per company except `policy()`
for the free limit) and `companyMessages()`. The numbers follow the same rules the company admin sees on
«SMS → Hisob»: balance = the ledger sum, order SMS money = `sms:%` ledger rows, promo = campaign `cost`
plus `reserved` while the price is not final. Platform totals and the Eskiz verdict come from
`eskizHealth` — the same source as `SmsStatusCard`, so the two pages cannot disagree.

Decisions (reversible):
- View-only v1. Changing a company's SMS stays in the company page «SMS» sheet (`CompanySmsCard`).
- Cleanet revenue IS shown (owner 2026-12-07 reversed the first choice: «nega super admin ko'rolmaydi
  qancha daromad kelayotganini»). Per company the table column «Ustamadan foyda» = charged − Eskiz cost,
  settled rows only (`smsRevenue`). The Eskiz cost is stored at settle since 2026-12-07 (`eskiz_cost` on
  `sms_messages` and `promo_sms_campaigns`, migration `1795000000000`); a row without it is estimated from
  the company markup and the number gets «≈». Subscription money is not here — it is on «Tariflar va obuna».
- «SMS foydasi» block (2026-12-07, owner: «qancha foyda ko'ryabman… hamma narsani inobatga ol»; replaced
  the «Cleanet daromadi» and «Tekin SMS» tiles — one home per fact). Verdict sentence first (profit or
  loss, the largest cost on a loss, change from last month), then rows: charged → its Eskiz cost →
  markup profit → free plan SMS and Cleanet-paid login codes (≈ parts × `servicePartPrice`) → «other
  Eskiz spend» → gift given this month → Click fee → net. Rules in `smsProfit`, queries in
  `PlatformSmsOverviewService.profitFor`. The Eskiz side is Eskiz's REAL monthly spend
  (`EskizSmsService.totalByMonth`, `report/total-by-month`, response checked live 2026-12-07; cached 5 min,
  8 s timeout, on failure the block falls back to our own estimates with «≈»). «Other» = Eskiz total minus
  the rows we can attribute — staff password codes, test SMS, failed-but-charged SMS, estimate error;
  signed, never clamped, so it doubles as the check against Eskiz. The local dev setup uses the same Eskiz
  account, so test sends land there too. Gift is a cost in the month it is GIVEN (the ledger pools gift and
  paid money, so «spent from gift» cannot be told). Unsettled announcements: their estimated Eskiz cost
  leaves the Eskiz total and the block says «≈» with the held amount. Click fee = Click SMS top-ups ×
  `clickFeePct` (platform setting, migration `1796000000000`; empty = «not set», the row links to settings).
  Rejected: a separate table for staff/test SMS (Eskiz's total already covers them; the «other» row shows
  them); charging an unsettled announcement at its estimate (estimate is high on purpose).
- SMS text is not stored, so «what was sent» shows the kind and the last 4 digits of the number; promo
  text is shown, as it is the company's public announcement.
- The platform company (`PlatformTenantService.getIds`) is left out; an archived company appears only
  with money or activity this month.
- Any month can be picked (`MonthSelect`, `?month=YYYY-MM`; owner 2026-12-07 reversed «this month only»).
  Balance, Eskiz and the attention list stay the CURRENT state; tiles and table columns follow the month.
  For a past month the «balance ran out» state is not shown (that month's failures are not today's state).
- Two standard tabs (2026-12-07): «Korxonalar» (everything above; the month picker sits inside this tab,
  not in the header) and «To'ldirishlar» — the SMS top-up list moved here from «Tariflar va obuna»
  (`PlatformPaymentsTab` `kind="sms"`, see `platform.md`). The «unconfirmed Click payments» line links there.
- Rejected: a per-company page of its own (the sheet keeps one home for the list).
