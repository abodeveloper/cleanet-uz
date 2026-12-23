# Employee account screens and personal pages

Applies to: `frontend/src/components/payroll/**`, `frontend/src/modules/payroll/**`, `frontend/src/modules/users/**`, `frontend/src/modules/incentives/**`
Guard specs: `frontend/src/modules/payroll/pay-terms.spec.ts`, `frontend/src/modules/payroll/adjustment-row-detail.spec.ts`, `frontend/src/modules/users/worker-card.spec.ts`, `frontend/src/lib/format-date.absolute.spec.ts`, `frontend/src/modules/payroll/account-statement.spec.ts`
Last verified: 2026-11-30

UI rules for the employee account (web; mobile is paused and shares only the
UI-free `modules/*` layer). Numbers and formulas are in
[account-statement.md](account-statement.md). Why a statement and two pages:
[ADR P2](../../decisions/0003-payroll.md#p2-employee-account-as-a-monthly-statement).

## Period dates are absolute

Show the period date explicitly everywhere, on screen and on paper — never
«Bugun/Ertaga» (`useFormatDate().formatDateAbsolute`). A relative name depends on the
day it is read: a signed list printed as «Davr: 1 sentabr — Ertaga» cannot say which
day it meant the next day. Guard: `frontend/src/lib/format-date.absolute.spec.ts`.

## Statement: five words, no accounting terms

The account (web, the employee's own page, mobile) is a monthly STATEMENT in the bank
model: one number on top («Bu xodimga beriladi»), below it day-by-day rows per month
with the end-of-day balance. The word «ko'chirma» does NOT appear on screen (a bank
term; the code keeps the name).
- Owner's question behind it: «nega ko'chirma?» («why «statement»?») — it is a bank term the workshop head does not use; the name stays in code. The owner rejected both one summary card and a formula inside the row: «kunlik maosh tepada, pastda qilgan ishi — shunisi yaxshi edi» («daily wage on top, the work done below — that was the good one»).

Only FIVE words: **Ish** (a day row: orders closed that day + the daily rate; a salary
is a separate «Oylik maosh» row), **Mukofot**, **Jarima**, **Xarajat qaytariladi**,
**Berildi**.

- Advance, settlement and expense reimbursement are ONE action for the cashier, so all are type «Berildi» (one filter). But the row TITLE says why the money was given: «Avans» and «Xarajat qaytarildi» (`rows.reimbursement`).
- Advance is not a separate concept: giving more than the balance makes it negative.
- A cash-paid bonus is ONE row (`paidOut`, balance effect 0).
- Sealing a month is not a row in the statement.

## «Nimadan daromad keldi?»: order and kind of work

Under the «Ish haqi» row each closed order shows its number, what the employee did
and the amount — «#3 · Yuvish: Ko'rpacha yuvish 2 dona · Qadoqlash: Gilam yuvish 12 m² — 46 000»
(`orderRefs[].lines`: `WorkLine` = role + service + unit + size; `groupWorkLines` orders
by workflow). Plain «Ish · 18 m² · 2 dona» does not say whether they washed or packed.
The «Kutilmoqda» card uses the same `lines`.

## «Ish haqi» row is collapsed

Closed: only «Ish haqi | N ta buyurtma yopildi | summa ⌄». On click an inner panel
lists orders (number · work done · amount) and below it «Qanday hisoblandi» (the full
table) — see `openRows` and `WorkOrderCards`. The separator everywhere is «|».

## Daily wage and work pay: TWO rows

`daily` is on top, `work` below. The daily rate is for the DAY worked; work pay is
for CLOSED ORDERS — merged in one «Ish haqi · 3 ta buyurtma yopildi» row, the daily
rate would look as if it came from an order. In totals they stay apart: «Asosiy maosh»
(`totals.salary` = salary shares + daily) and «Ish haqi» (`totals.earned`). In the
work-pay row each order shows only the WORK DONE and amount («#2 · Yuvish: Gilam yuvish 6 m² — 15 000»);
formula, share, size and date go to the «Batafsil» panel.

## Monthly salary blocks (legacy `monthly` plans)

The backend splits a salary into daily shares (`earningEvents`, the remainder to the
last day, the sum EQUALS the amount); the screen folds the shares into ONE block at the
month start with `salaryBlocks` and removes them from days (`daysWithoutSalary`).
Reason: «Bugun: Oylik maosh +416 667» looked as if that money arrived today. Salary is
a separate total (`totals.salary`); «Ish haqi» (`totals.earned`) excludes it. The
new-world counterpart for `daily_fixed` is `fixedDailyBlocks`
([account-statement.md](account-statement.md#pay-period-weekly-schedule)).

## Account page: balance + TWO tabs

The balance card is always on top with a one-line summary below — wage-type badge +
«Pul beriladi: …» (+ «Batafsil») — so "how they are paid" shows without switching
tabs. Tabs (`?tab=`, `ACCOUNT_TABS = ['statement','terms']`): «Hisob tarixi» (default —
pending work + monthly movements) and «Tarif» (the full plan card). The tab is named
«Tarif», not «Maosh sharti» (the user: wrong name); the «Maosh turi» tile keeps the
badge («Asosiy maosh va ish»). There is NO «Batafsil» button: the whole card opens
«Tarif».

The «Tarif» tab is EXACTLY the employee page's plan card (`CompensationPlanCard`,
wrapper `AccountPlanCard`): base daily/monthly, work tariff or percent, hints and the
service-rates table. Below the heading: «Pul beriladi: oyda bir marta · keyingisi 5 oktabr · maosh turiga qarab»
— computed by the server (`getStatement` → `payout`) because an employee cannot read
the company payout setting. The owner has «Sozlash» → `CompensationPlanDialog`; after
save the account refreshes. Compact mobile text: `modules/payroll/pay-terms.ts`
(`payTermsLines`, `payoutLine`). Guard: `pay-terms.spec.ts`.
- Plan hint history: the note used to describe the role's general abilities and told a driver with no salary «asosiy maosh + foiz» («base salary + percent»). On mobile the big card is «tarjima qilinmaydi» («is not translated», see `mobile/AGENTS.md`): there a compact text from `modules/payroll/pay-terms.ts` (`payTermsLines`) is used.

Service rates are grouped by section, own section open first, the others collapsed
(`ServiceRateList`, `groupServiceRates`, `rateLines`; owner, 2026-12-23). One heading per item,
types with equal rates share a row. A carpet washer used to look for one line among 39 in
alphabetical order. Other sections are never dropped: a person who helps there is paid at them.

The plan hint states the employee's ACTUAL condition (`CompensationPlanCard` →
`roleHintKey`): a "work only" employee gets `roleHint*WorkOnly` («asosiy maosh yo'q;
daromad faqat …»), not the role's general capability.

## Account top: balance + two rows

Left the balance; right two `divide-y` rows (not cards — separate cards stretch empty):
«Maosh turi» and «To'lov kuni» (`HeroFact`). The «To'lov kuni» row has the date
(«Bugun» / «4 oktabr») and below it a muted schedule («Har hafta · yakshanba»). The
schedule is the same for everyone (a company setting) and the date follows from it, so
two cards (formerly «To'lov jadvali» and «Keyingi to'lov») would split one statement. The server also returns `payout.weekday` /
`dayOfMonth` for the schedule name.

## Big number = current balance; month numbers = selected month

The big number stands alone («Hisobidagi pul — bugungi holat»; adding «barcha oylar bo'yicha» only confused). Month numbers are on the statement card below the month
switcher as an EQUATION: month start + earned + … − paid = month end / now
(`MonthTile`).
- Before, one account stood in three forms — a receipt totalled for «hamma vaqt» («all time»), four tabs (journal / rewards / penalties / pocket expenses) and «Avans»; adding «barcha oylar bo'yicha» («over all months») to the big number only confused.

## Month section: tiles, not chips

Under the month switcher there are icon tiles: month start + work + bonus − penalty +
expense − paid = now / month end (`MonthTile`). Clicking a tile filters the list to
that kind, the heading reads «Filtr: Jarima ✕». The period button is «Barcha oylar».
A day heading shows the day result and the end-of-day balance.

## Row actions: inside the opened row

A closed row shows the amount and ONE «⌄» on the right (`RowTrail`); a row with
actions is always expandable, and below it «Qaytarish / Tahrirlash / O'chirish»
(dangerous in red, last). «⌄» and «⋮» used to fight for the same spot and «Qaytarish»
was a button inside the header.
- Owner remark that led to the single «⌄»: «chalkashtiradi» («it confuses»).

## Detail on the page, collapsed; NO dialog (rule)

Blocks with many rows («Ish haqi» row, «Yakunlanishi kutilmoqda» card) stay closed:
count and sum in the header, the table opens in place (`WorkOrderCards`). A dialog is
only for an ACTION (payment, penalty, edit) — it tears data from context and opens a
page over a page. The old «Qanday hisoblandi» dialog (`WorkPayDialog`) was removed.

- Table: Order | Work (kind, service, item, time, share) | Size | Calculation («6 m² × 2 500», «280 000 × 5%») | Pay; total below. «Size» only for workshop work (`hasShop`). In «Kutilmoqda» the order number carries the STATUS.
- The column header in the source is «O'lcham» (size).
- NO customer name/phone (the user: a driver needs order number, money and how it was computed). `WorkOrderContext` has no customer.
- NO hover on an open row — it paints together with the inner table and merges in dark theme.
- No daily-detail dialog («Batafsil»): the row says everything (m², pieces, order, daily pay); the old one repeated the row with close-time terms such as «Yopish summasi». The list page columns (`EmployeeAccountsPage`) use the same words. There is no «tiyin» in a receipt: a monthly salary rounds to whole so'm (`prorateMonthlyBase`). For a daily employee `workDays` = days PAID, not every day with a work row.

Guard: `pay-terms.spec.ts` (no dialog, no customer).

## Every account row collapses

(`openRows`, `rowText` → `summary` + `details`.) Closed: title, ONE short note, amount
and ⌄. Opened: small icon cards (`DETAIL_ICON`) — «Turi / Izoh / Bergan», «Toifa / Holati»,
«Asl yozuv / Sabab / Bekor qildi». A row with nothing more to say (e.g. a penalty with
only a note) does not open.
- Evidence for collapsing: a row used to cram «… | Avans berdim | Bergan: …» into one line — the owner: «parametri ko'p joylar» («places with many parameters»). A rewash row used to repeat its own note beside the mark («Qayta yuvish — ish haqi qaytarildi» twice) without saying which carpet and how the sum came out. A row with nothing more to say is not openable.

## Bonus/penalty row shows its SOURCE

Backend `PayrollService.adjustmentDetails` adds, per row, who wrote it, the
order/item and the loss case; for a rewash row the work row (`penaltyAdjustmentId` /
`payReversalAdjustmentId`): which work, when, who returned it and why, size × tariff ×
share. Web — `AdjustmentRowPanel` (fact cards + reason chips + formula). A rewash
row's closed note is «#3 · 3-1 · Gilam yuvish · Dog' qolgan», not the note text.
Values are the truth AT WRITE time (snapshot tariff of the work row).
Guard: `adjustment-row-detail.spec.ts`.

## Employee personal pages: TWO
- Owner: «xodim uchun sahifalar juda ko'payib ketgan» («too many pages for the employee»). The field employee used to have five pages — «Ish haqim», «Hisobim», «Jarimalarim», «Ish statistikasi», «Bajarilgan ishlarim» — and the same money figure in three places (period account, month cards, the money block in statistics). Now two pages.

**Money in one place, work results in one place.**

- **«Hisobim» (`/my-account`)** — balance and payday, tabs «Hisob tarixi» | «Tarif». Penalties are NOT a separate tab/page: they are statement rows with the «Jarima» filter (`?filter=penalty`). The old penalties tab (`getMyPenalties`, removed) rebuilt penalties from the OLD model and disagreed with the statement; one account, one rule.
- **«Natijalarim» (`/my-work`)** — «Bajarilgan ishlar» (field employees only) | «Statistika» (`?view=stats`). Statistika has NO money: `WorkerDetailStats withPay={false}` hides money blocks, the «Ish haqi» column and daily-pay charts. The cashier gets statistics only; operator and manager get their own lead results instead (2026-12-23, [reports-and-marketing.md](../leads/reports-and-marketing.md#the-operators-own-page-natijalarim)). Work is counted by WORKER, never by the log role equal to the job title (owner, 2026-12-20): a washer may pack and iron, a packager may only iron; with the role filter such a person had pay but zero works here and in `/reports/workforce`. One item washed, ironed and packed by one person = 3 works, so the label is «Bajarilgan ishlar», not «buyumlar».
- Old URLs REDIRECT: `/my-pay` → `/my-account`, `/my-penalties` → `/my-account?filter=penalty`, `/my-stats` → `/my-work?view=stats`, `/my-reports` → `/my-account`. Notifications link to the new addresses (plan change → `?tab=terms`, penalty → `?filter=penalty`). The AI vocabulary has NO old URLs (`assistant-pages-sync.spec.ts` guards).

## Owner's worker card: one employee = one page

`/users/:id` tabs repeat the employee's own menu: **Profil** | **Hisob** (= «Hisobim»:
`EmployeeAccountPanel`, with money actions) | **Natijalar** (= «Natijalarim»:
`WorkerResultsPanel` — pulsiz «Statistika» + «Ish kunlari»). Old addresses redirect to
the tabs (`?tab=account` / `?tab=results`; `?reimburse=`, `?from=&to=` are kept).

- Tab depends on ROLE (`canOpenWorkerCard`): owner — all; cashier — Hisob + Natijalar; manager — Natijalar only (tab bar hidden; backend `GET /users/:id` does not give them `monthlySalary`). The `/users` list is owner-only.
- `AccountStatementView`'s `tabParam` is `accountTab` on the card — `?tab=` is taken by the card's own tabs.
- `CompensationPlanDialog` is drawn for the owner only: it asks for settings even when closed and would 403 for other roles.
- Employee edit does NOT send `monthlySalary`: it is not in `UpdateUserDto` and the server would reject the whole edit with 400.

Guard: `frontend/src/modules/users/worker-card.spec.ts`.

## Employee home: «now» on the home page, detail in «Natijalarim»

The home page (washer, packager, on-site washer, driver) shows only work metrics and
a one-line «Bugun» card (`MyTodayCard`): the nearest incentive goal and — only when it
needs attention — rewash status. Full incentive cards are in «Natijalarim → Rag'bat»,
the rewash card in «Natijalarim → Qayta yuvish», a single line in «Hisobim»
(`MyRewashCard compact`). «Mening statistikam» was removed from the home page of
workshop roles (it repeated «Natijalarim → Statistika»). In the work queue
(`/workshop/wash`, `/workshop/pack`) incentives are a compact STRIP (`IncentiveStrip`),
one line per plan: name, thin bar, remainder and sum, the same count as the «Bugun»
card — `goalSummary` (`modules/incentives/progress.ts`). Guards: `my-rewash-card.spec.ts`,
`frontend/src/modules/incentives/progress.spec.ts`.
