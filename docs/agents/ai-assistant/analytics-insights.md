# Analytics, findings and the Insights page

Applies to: `backend/src/modules/ai-assistant/analytics/**`, `backend/src/modules/ai-assistant/health/business-findings.service.ts`, `backend/src/modules/ai-assistant/health/business-health-notifier.service.ts`, `backend/src/modules/ai-assistant/health/business-weekly-brief.service.ts`, `backend/src/modules/ai-assistant/ai-insights.controller.ts`, `backend/src/common/settings/health-rules.ts`, `frontend/src/pages/InsightsPage.tsx`, `frontend/src/components/insights/**`, `frontend/src/modules/insights/**`
Guard specs: `backend/src/modules/ai-assistant/analytics/anomaly-rules.spec.ts`, `backend/src/modules/ai-assistant/analytics/forecast-rules.spec.ts`, `backend/src/modules/ai-assistant/analytics/seasonality.spec.ts`, `backend/src/modules/ai-assistant/analytics/business-stats-rules.spec.ts`, `backend/src/modules/ai-assistant/analytics/weekly-brief-rules.spec.ts`, `backend/src/modules/ai-assistant/analytics/insight-texts.spec.ts`, `backend/src/modules/ai-assistant/health/business-findings-rules.spec.ts`, `backend/src/modules/ai-assistant/health/business-health-notifier.spec.ts`, `frontend/src/modules/insights/insights-verdict.spec.ts`, `frontend/src/modules/notifications/business-health-notification.spec.ts`
Last verified: 2026-11-30

The numbers behind the Insights page (Tahlil), the chat tools `kpi_trend` / `forecast` /
`anomalies` and the morning/weekly messages are computed by rules in code; the model never
discovers a problem. The individual checks are in [`health-checks.md`](health-checks.md).
Why the Insights page looks like this:
[ADR 0005](../../decisions/0005-ai-assistant.md#the-insights-page-follows-the-owners-questions-and-keeps-problem-rows-restrained).

## Daily metrics: `business_day_stats`

`analytics/business-stats.service.ts` (period summary is pure in `business-stats-rules.ts`).
Company x Tashkent day: income, expense, opened/cancelled/returned customer orders, closed
and average ticket, on-time handover, completion time, washed items and m², rewash, new
customers.

- Numbers use the SAME rule as «Hisobotlar»: the day expression is `+ interval '5 hours'`,
  income is `COALESCE(confirmed_at, created_at)`. A new metric takes the report's definition.
- Every night at 01:00 the last `RECOMPUTE_DAYS` days are recomputed, every Sunday at 02:00 the
  whole stored history (`MAX_BACKFILL_DAYS`); a missing day is filled on first read; today is live
  (not stored). Why (2026-12-07): a past day changes later — an expense counts on `spent_at` but only
  once approved, a cancellation counts on the order's day, a payment can be refunded. With 2 days the
  Insights page drifted from «Hisobotlar». Rejected: all 400 days every night — needless load.
- **Income and expense are read live for every day** (`moneyByDay`, 2026-12-22); the stored copy is
  not used in answers. The weekly pay sheet is written on Monday with Sunday's date, so until the next
  night `kpi_trend` said 1 985 000 and `pnl_report` 4 862 280 for the same month. Rejected:
  recomputing the day from every place that writes an expense or a payment — one forgotten place
  brings the difference back. Order counts still settle at night.
- **On time is read live too and belongs to the DEADLINE day** (`dueByDay`, 2026-12-23), the rule of
  [`week-and-forecast.md`](../workshop/week-and-forecast.md). The columns kept their old names
  (`promisedCompleted`, `onTimeCompleted`).
- **An unfinished period is compared with the same part of the previous one**, to the hour
  (`BusinessStatsService.period`, 2026-12-23; page and chat): in the morning an empty today against a full day
  showed «−9%» for a growing company. «Hisobotlar» already did this (`previousDateRange`). The dashed chart
  line keeps the full previous period. Rejected: leaving today out — the number would differ from «Hisobotlar».
- Returning share = returning / orders that were NOT cancelled, like `repeatRate` in «Hisobotlar».
- A ratio comes from the period SUM; on a small sample it is `null`.
- Adding a branch adds `branch_id` to the unique key.
- The `kpi` response has `days` and `previous.days`; the manager gets income and expense as
  `null` (not 0).

## Findings lifecycle: `business_findings`

`health/business-findings.service.ts`, rule `business-findings-rules.ts`. A finding is a
lifecycle, not a state.

- ONE open row per check per company (partial unique index); each analysis updates it, it
  becomes `resolved` when it disappears. A failed check, or an area the analysis did not
  cover, does not close a finding.
- Analysis runs once in the OWNER scope (hourly cron, plus on read when older than 10
  minutes); the money area is removed from the manager's read.
- «Ko'rdim» (`acknowledged_*`): not repeated in the morning message (`needsAttention`); the
  mark is cleared if the level RISES.
- The morning message is built from the findings table (`BusinessHealthNotifier.sendFor`), not from a fresh computation.
- API: `GET /ai/insights/findings?status=`, `PATCH /ai/insights/findings/:id/ack`,
  `GET /ai/insights/kpi?from&to` and `GET /ai/insights/areas?from&to` (with the previous equal
  period).
- **Thresholds are company settings** (`companies.health_rules`,
  `common/settings/health-rules.ts`): 10 owner-readable ones — lateness, rewash, cancellation,
  sales and revenue drop, old-debt share, labour-share growth (PUNKT), expense growth,
  net-result drop, driver lateness. Grouped by area in the dialog (`HEALTH_RULE_GROUPS`; the
  «Pul» group is hidden from the manager). Each has `warn` / `crit` (`crit ≥ warn`, 1–100).
  Defaults equal the formerly hard-coded numbers. The other numbers (minimum sample, hours)
  stay in code on purpose — they are analysis reliability, not a business decision. Judge
  functions take thresholds as a parameter (with a default); the service reads the company's
  once. `GET /ai/insights/rules`, `PUT` — owner only; findings are recomputed right after a
  save. Deliberately NOT on the Settings page — it is a dialog on «Tahlil»
  (`HealthRulesDialog`, same pattern as the vehicle «Qoidalar»).

## Unusual day (anomaly)

`analytics/anomaly-rules.ts`. Yesterday is compared with the SAME weekday of the last 8
weeks (at least 6): median + MAD, robust |z| ≥ 3.5 (≥ 5 is critical, label «jiddiy»); if MAD is 0, a relative
difference ≥ 50%. Only the BAD direction: orders/income/washed — decrease; cancellations/
rewash — increase. Small numbers (median < 3) are not judged. The result is an ordinary
finding `anomaly_<metric>` in `business_findings`, closed by itself the next day; if the
metrics cannot be read it is a «failed check» and the open finding stays open. A new metric
needs `notif.fmt.healthFinding.anomaly_<metric>` in four locales (guard).
## Forecast

`analytics/forecast-rules.ts`, service `business-forecast.service.ts`,
`GET /ai/insights/forecast`. Holt-Winters: additive, weekly season (7), damped trend
(φ 0.9 — a 30-day line must not stretch forever), α/γ chosen from a small grid by one-step
error. Not one number: an 80% INTERVAL (σ·√H) plus the actual of the same number of past
days. History (from the company's first active day) under 56 days, or all zero → NO forecast
and the screen says why. Orders — owner and manager; income — owner only.
UI: `InsightsTrendCard`.

## Chat tools `kpi_trend`, `forecast`, `anomalies`

Owner and manager; text is pure in `analytics/insight-texts.ts`. Source is the SAME as the
page (`business_day_stats`), so chat and page say the same number. Money (income, expense,
income anomaly) is `seesMoney` = `money` in `HEALTH_AREAS_BY_ROLE` — NOT given to the manager.
Unknown value → «ma'lumot kam»; no forecast → «taxmin raqam aytmang», so the model does not
fill the gap. `business_health` and all three tools link to `/insights`. Fallback plan
keywords (model failed): prognoz, g'ayrioddiy, trend.

## Weekly brief

`health/business-weekly-brief.service.ts`, pure rules `analytics/weekly-brief-rules.ts`,
type/topic `business_health_weekly` / `business_health`.

- Every MONDAY within 3 hours after the company's `day_reminder_hour`, once a day
  (`healthWeekly:<company>:<date>`), to the owner and manager — each gets their own role's
  areas (the manager has no income).
- The last FULL week (Monday–Sunday) against the one before; not sent when the week is empty.
- Numbers are in code (metrics, open findings, forecast); the LLM only explains: EVERY number
  in the reply must exist in the data (`numbersGrounded`; ≤ 7 whole numbers are allowed as
  text structure). Otherwise, or when AI is not configured, the LLM-free template
  (`fallbackBrief`).
- In-app text is built from code in four locales (`newOrders`, `ordersChange`, `problems` —
  NOT `orders`: it already means «#12, #15»); the LLM text goes to Telegram/push. Tap opens
  «Tahlil». It does not count toward the question limit.

## Wash line brief («AI xulosasi»)

`health/workshop-brief.service.ts`, rules `health/workshop-brief-rules.ts`. What it says and why:
[wash lines](../workshop/wash-lines.md). Here — only the AI side.

- The model is called only when the rules found a queue; one call per line, locale and day (memory, key = facts). Rejected: a
  table — a restart costs one cheap call per opened line, a table costs a migration. A failed or rejected text is retried
  after an hour. The page waits 12 s at most, then shows the rule text.
- Stricter check than the weekly brief (`acceptWorkshopBrief`): EVERY number must be in the facts, small ones too («5 soat»
  is the claim itself), and no staff name outside the facts (`namesGrounded`, Cyrillic included) — a wrong name is a wrong
  decision about a person.
- The weekly brief and this one write through `SystemTextService`: AI switch, spent budget, `recordSystem`, own-key failure.
  A new system text goes there too.

## Morning analysis message

`health/business-health-notifier.service.ts`, type/topic `business_health_daily` /
`business_health`.

- Every 10-minute tick, within 3 hours after the company's `day_reminder_hour`, ONCE a day
  (key `healthDaily:<company>:<date>` — `reminder_key` is unique across the whole table).
  Owner and manager, each their own role's analysis (the manager has no money).
- Sent ONLY when a `critical`/`warning` finding exists — a daily «all is well» would be noise.
  No model call: exactly the chat rules, free. Watcher copy (`watch`, level «muammo»).
- In-app, findings arrive as codes (`data.findings`) drawn with
  `notif.fmt.healthFinding.<id>` in four locales (`healthFindingLines`). Tap opens the AI,
  not a page: `data.ask = 'health'` → web chat opens with `assistant.healthPrompt` (bell and
  toast); mobile `/assistant?ask=health`. A new finding needs a `healthFinding` name in four
  locales (guard).

## Insights page `/insights`

`InsightsPage`, owner and manager, in the menu under «Bosh sahifa» (`NavFlags.insights`; only
web sets it — no mobile screen yet). Rebuilt by AREAS on 2026-12-23 (owner approved
`docs/mockups/2026-12-23-tahlil-yonalishlar.html`):

1. `InsightsHeadlineCard` — one sentence (`insightsHeadline`: best area growth + the two worst
   problems), the areas grouped by state, what the period is compared with, and a strip of the
   areas (a tap scrolls to the card).
2. `FirstActionsCard` — ONLY the first three problems (`firstActions`) with what to do and the
   page button (label FROM THE MENU, `getAssistantNavPages`); «Hal bo'lganlar» is its second view.
3. `AreaCard` × 6 — sales, leads, workshop, delivery, money, staff (`INSIGHT_AREAS`): state, one
   sentence, three numbers, a compact list, and the problems of that area. **This is the only
   home of a problem** (`areaOfFinding`): evidence, «AI'dan so'rash», «Ko'rdim» are here.
4. `InsightsTrendCard` — this period, the previous (dashed) and the next-7-day forecast
   interval (shade) on ONE chart, 7/30 numbers below. Today (unfinished) is excluded from the
   actual line; the forecast starts at today (`trendPoints`). Forecast has `daily` (daily 80%
   interval, `forecast().day`). There is no separate forecast card.

- **Problems are the CURRENT state, numbers belong to the chosen period** — the headline card
  says so, because 7 / 30 / 90 changes the numbers and never the problems.
- **State** (`buildAreas`): an open critical problem → «Muammo bor»; a warning, or a noticeably
  worse watched number → «E'tibor kerak»; no data at all → «Ma'lumot kam», never «Yaxshi». A loss
  is never «Yaxshi», and neither is a number that has nothing to be compared with.
  When half of the areas or more cannot be judged, the headline never says «Hammasi joyida».
- **An empty or partial previous period is not compared** (`canCompare`: work must start within
  its first third). The 90-day view of a new company used to say «oldingi 90 kun bilan
  solishtirilgan» with nothing there (2026-12-23). Without it: no pills, no dashed line, and the
  headline says why.
- **Order of open problems is fixed** (`compareOpenFindings`): severity, age, then the ones somebody
  is waiting on (pay, a late order). Findings of one analysis share the same time, so the
  database used to pick the «first three» at random.
- **A small change is neutral** (`metricChange`): under 5% or 2 points the pill is grey. Attendance
  counts also need a gap of 3 (`MIN_ATTENDANCE_GAP`): 1 → 2 late arrivals is chance. A change of
  300% and more reads «11 baravar», not «+1 000%».
- The numbers the daily table lacks come from `GET /ai/insights/areas?from&to`
  (`InsightsAreasService`): lead replies, visits, attendance, cash shortage and open debt, both
  periods at once (`BusinessStatsService.period` — the unfinished day is compared with the same
  part). `money` is `null` for the manager. Each number is computed by the SAME function as its
  own page (`openDebt`, `cashDifference`, `attendanceFacts`, `visitPunctuality`) — a second
  query for the same fact is how the page used to disagree with «Hisobotlar».
- The slowest operator is named (`slowestOperator`) only with 5 replies and a clear gap.
- Home-page block `InsightsSummaryCard` (owner and manager dashboard): drawn only when there is
  a problem; a SHORT copy of the first problems (same colours and button names — `insight-findings.ts`):
  top 3, the whole row is a link (a button does not fit on a phone).
- **Problem row is RESTRAINED:** colour ONLY on the dot before the title; meta
  («Jiddiy · 2 kundan beri · Pul») is grey text; the page button is neutral `outline`. Details
  open in a panel INSIDE the row.
- Pure layer `modules/insights` is shared by web and mobile.
- Finding text (title, evidence) is written in Uzbek by the server and stays Uzbek in other
  locales; translation would need codes via the `notif.fmt.healthFinding` pattern.

## Counts must equal the screen (2026-12-25)
- An AI answer was compared with SQL: «ochiq buyurtma» was 11 (home page 10) while the list had 13. Open statuses were typed by
  hand and missed packaging, workshop intake, storage. «Open» is now always `NOT IN CLOSED_ORDER_STATUSES` (guard `open-orders.spec.ts`).
- A list cut with LIMIT must carry its full count: `problemOrders` returned 10 rows and the model said «10 ta» about 12.
- `pending_orders` gives the unpaid sum of open orders to roles that see debts; it is NOT debt (`debtBalance` is closed orders only).
- `customer_history` lists the last payments (date, sum, method; rejected, refunded and unconfirmed ones are marked): «Kamola qachon qancha to'lagan» had no date before (2026-12-25).
- «Bugun men nechta ochdim»: `orders_search` names who opened each order and marks the asker; `my_recent_actions` knows only what was
  opened through AI cards (it said 3 of 4). `pending_orders` gives the overdue count by the list's own deadline rule, apart from
  «opened more than 7 days ago», which the model used to call late.
