# Business health checks (`business_health`)

Applies to: `backend/src/modules/ai-assistant/health/business-health*.ts`, `backend/src/modules/ai-assistant/health/money-health-rules.ts`, `backend/src/modules/ai-assistant/health/staff-health-rules.ts`, `backend/src/modules/ai-assistant/health/customer-health-rules.ts`, `backend/src/modules/ai-assistant/health/lead-health-rules.ts`, `backend/src/modules/ai-assistant/health/business-insights.service.ts`, `backend/src/modules/ai-assistant/health/customer-history.query.ts`, `backend/src/modules/ai-assistant/analytics/seasonality.ts`
Guard specs: `backend/src/modules/ai-assistant/health/business-health-rules.spec.ts`, `backend/src/modules/ai-assistant/health/money-health-rules.spec.ts`, `backend/src/modules/ai-assistant/health/staff-health-rules.spec.ts`, `backend/src/modules/ai-assistant/health/customer-health-rules.spec.ts`, `backend/src/modules/ai-assistant/health/lead-health-rules.spec.ts`, `backend/src/modules/ai-assistant/analytics/seasonality.spec.ts`, `backend/src/modules/ai-assistant/tools/assistant-tool-planner.spec.ts`
Last verified: 2026-11-30

To a question like «Qayerda kamchilik bor?» the assistant used to answer without numbers: the
plan model did not catch «nechta/qancha» and the old tools were only summaries. Now the
`business_health` tool (`health/`) runs the checks; each compares with the previous 30 days.
**The list of checks is the source `checks()` in `health/business-health.service.ts`** — do not
copy a count here. Areas present: workshop, quality, sales, money, losses, staff, customers
(e.g. `stuck_stage`, `overdue_open`, `rewash`, `low_ratings`, `cash_shortage`, `staff_cash`,
`debt`, `pending_money`, `losses`, `customer_queues`, `lead_conversion`, `lead_response`,
`missed_callbacks`, `loss_reason`). Lifecycle, thresholds and the page:
[`analytics-insights.md`](analytics-insights.md).

**New check = a judge function + its test + a SQL method + an entry in `checks()`.** SQL lives in
`business-health.service.ts`; the VERDICT (thresholds) is pure `business-health-rules.ts`.

## Invariants

- The model only explains and orders. The prompt says: do not invent a problem, number or name
  that is not in the list («ro'yxatda yo'q muammo/raqam/ismni o'ylab topma»).
- A question recognised by `ANALYSIS_QUESTION` forces the tool even when the plan model says it is
  not needed. An ordinary guide question («to'lovda muammo bo'lsa…») does not start the analysis.
- No percentage verdict on a small sample (1 of 1 is not «100%»).
- Areas with no problems and failed checks are also reported — otherwise the model fills the gap.
- The money area is owner-only (`HEALTH_AREAS_BY_ROLE`). Links must be pages in the OWNER'S MENU
  (guard).

## Money — on the payroll rhythm

`health/money-health-rules.ts` (pure):

- `payroll_overdue` — salary not paid on payday; the SAME source as «kechikkan» in «Maosh
  berish» (`getPayday`).
- `labor_share` — growth of the payroll share of income (with the cause).
- `expense_growth` — expenses growing faster than income (biggest-growing types).
- `net_result` — net result drop or loss (the BIGGEST cause: income / payroll / expense).
- The window is NOT a fixed 30 days — it follows `payroll_settings.workPayoutRhythm` (entity
  field `workPayoutRhythm`): weekly and daily companies compare the last 4 full pay weeks
  (Monday–Sunday) with the 4 before; monthly compares the last month with the average of the 3
  months before (`moneyWindows`). Not one week — rent and tax are paid once a month.
- Payroll cost is ACCRUED (`getWorkforceValuation` → `earned`), not the sealed `SALARY` expense
  (that is written at period close in one go and would jump). `SALARY` is excluded from the
  expense side so it is not counted twice. No income in the period → no verdict.
- The three window checks share one calculation and are cached for the day.

## Seasonality — against the same period last year

`analytics/seasonality.ts` (pure). Carpet washing is strongly seasonal; a fixed «30 vs 30 days» («30 ↔ 30 kun»)
gave a false «serious decline» («jiddiy pasayish») every autumn–winter.

- Decline checks (`sales_trend`, `revenue_trend`, `net_result` when the cause is income) compare
  with the same two periods last year (364 days earlier — the weekday matches). The verdict
  judges the part OUTSIDE the season (`adjustedPct`); if last year dropped as much, no finding
  (`net_result` becomes `info`).
- No history (new company; `has_year` — a record exists at the start of the period before last
  year's): season is NOT guessed. The decline is reported but NOT «serious» and is worded
  «mavsumiy bo'lishi mumkin». A LOSS is serious regardless of season.
- Last-year numbers come from raw tables (`business_day_stats` backfills up to 400 days; ~425
  are needed here); the definition is the same.

## Staff and transport — area `staff`

`health/staff-health-rules.ts` (pure; owner AND manager). A SIGNAL, not a verdict — the text
states the fact and says «aniqlang»; silent on small samples.

- `attendance` — same source as «Oy bo'yicha» (`AttendanceService.timesheet`); an absent day with
  an action in that day's order log does not count (worked without checking in). If more than half
  the team looks «absent», the finding is NOT people but «Davomat yuritilmayapti» (blaming one by
  one was false — a local test showed 15 people). Silent where attendance is off.
- `productivity` — a washer's/packager's daily work (only days with recorded work) is under half of
  their own POSITION median; the position needs ≥ 3 people and ≥ 5 working days.
- `driver_punctuality` — share of arrivals more than 1 hour past the agreed time (a plan with a
  time) ≥ 30%: `pickup_in_van_at` for pickup, `delivered_at` for delivery; ≥ 5 visits.
- `vehicle_violations` — sum of `vehicle_events`: speed ≥ 3, off-hours ≥ 2, tracker outage ≥ 1.
- The frontend button name also finds flagged items («Davomat», «Mashinalar»).

## Customers and services

`health/customer-health-rules.ts` (pure):

- `lapsed_customers` — the customer's OWN rhythm: 3+ completed orders, median of the gaps (at
  least 30 days), not seen for 1.5x that (older than 1.5 years is already lost, excluded). Not a
  fixed «60 days» («60 kun»): someone who washes a carpet 1–2 times a year would look «lost». The chat
  `lapsed_customers` uses the SAME rule and query (`customer-history.query.ts`). 1–2 customers
  is `info`.
- `service_trends` — items per service 30 vs 30 days, also against last year (season: duvets fall
  in winter); needs ≥ 8 items in the previous period.
- Lead checks (`lead_conversion`, `lead_response`, `missed_callbacks`, `loss_reason`) and
  `customer_queues` are in `checks()`; their thresholds are in `health/lead-health-rules.ts`.
  Lead lifecycle itself: leads docs.

## Finding TEXT — the owner reads it, not a developer

The owner once rejected the analysis as «tahlil tushuntirib berolmayapti». Rules:

- Not «12 / 80» but «topshirilgan 80 ta buyurtmadan 12 tasi». Not «eng eskisi 7 kun 21 soat» but
  «eng uzog'i 7 kundan beri kutmoqda» (`sinceText`; above a day, days only).
- The previous period is «undan oldingi 30 kun» (`trend`) — in Uzbek «o'tgan 30 kun» means exactly
  the last 30 days.
- The title does not contradict the evidence (real duration, not «1 kundan ortiq»). Name amounts
  («Kechish so'ralgan summa»). Omit zero parts. Percent with a comma (`num`). No «mediana»-style
  terms; a date reads «26-oktabr, dushanba».
- The on-screen time is when the analysis DETECTED it («Tahlil bugun aniqladi»), not when the
  problem began.
- The PERIOD lives inside the sentence — a lone «Oxirgi 30 kun» line is meaningless. Method
  notes («… bilan bir hisob», «Ish haqi — hisoblangani») are not evidence; put them in the formula.
- One person/thing: name and amount go in the TITLE, the evidence does not repeat it.
- A number alone is not enough: «8 marta tezlik oshgan» → the threshold, the top speed and WHO
  drove; «60% kechikkan» → how late on average.
- A loss is «1 000 000 so'm zarar», not «-1 000 000».
- Print the texts with sample numbers and read them.
- General copy rules (numbers, period, «№») are in the `cleanet-copy` skill; this section is only
  what is specific to findings. Why: [ADR 0005](../../decisions/0005-ai-assistant.md#the-insights-page-follows-the-owners-questions-and-keeps-problem-rows-restrained).
