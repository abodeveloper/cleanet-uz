# «Tahlil» tab and «Keyingi kunlar»: a week in review, the next days

Applies to: `backend/src/modules/operations/workshop-flow.ts`, `backend/src/modules/operations/workshop-flow.query.ts`, `backend/src/modules/operations/workshop-forecast.ts`, `backend/src/modules/operations/workshop-forecast.query.ts`, `frontend/src/pages/workshop/analysis/**`, `frontend/src/pages/workshop/overview/ForecastSection.tsx`, `frontend/src/modules/operations/workshop-week.ts`
Guard specs: `workshop-flow.spec.ts`, `workshop-forecast.spec.ts`, `workshop-week.int.spec.ts`, `workshop-week-access.spec.ts`, `workshop-week.spec.ts`
Last verified: 2026-12-23

Owner, 2026-12-23: phase 4 of the workshop plan. Mockup: `docs/mockups/2026-12-23-tsex-tahlil.html`.
Both live on «Tsex → Umumiy» ([manager-day.md](manager-day.md)), in two tabs: `?view=today|analysis` (`tab` was taken by
the orders list). The program finds the reasons itself; a worker writes nothing.

## Who sees it
- «Keyingi kunlar» — everyone who opens the page (owner, manager, operator): it is part of `getWorkshopOverview`.
- «Tahlil» — owner and manager only (`GET operations/workshop/week`): the line conclusions name who was absent and advise a
  grant. For the operator the tab is not drawn and `?view=analysis` opens today's work.

## Came in and finished (`flowSpansOf`)
- All numbers of the week come from ONE list of spans (in → out), so before + arrived − finished − removed = after by
  construction. Counting each from its own query was rejected: the sentence under the chart would not add up.
- Moments come from the work log TOGETHER with the item columns: a rewash rewrites `queued_at` and clears `packaged_at`,
  so columns alone would change last week's bars afterwards.
- A finished item that comes back for a rewash is a NEW arrival (the workshop does it twice); sent back before it was
  packed, it is the same span. Cancelled and lost items leave the backlog but are not «tayyor»; the text names them.
- `packaged_at` empty but the item is past packing (old data) → the order's `ready_at`, then `completed_at`.
- A day off is drawn only when something happened on it; the current week stops at today.

## On time
- A week holds the orders whose DEADLINE fell into it, up to now; still not ready → late. By the ready or closing day an
  unfinished late order would belong to no week and the percent would flatter.
- Deadline = the first promise, `COALESCE(original_promised_at, promised_at)`; the rule «ready moment ≤ deadline» is the
  one of [../orders/type-urgency-deadline.md](../orders/type-urgency-deadline.md).
- ONE rule everywhere, SQL parts in `backend/src/common/utils/due-orders.util.ts` (owner, 2026-12-23): this tab, the
  Insights page, the chat and the `late_completion` finding. Before, the business side counted by CLOSING day and said 89%
  where this tab said 71%: an unfinished late order was in neither number. Rejected: explaining the difference on screen.
- An order none of whose items reached the workshop is left out: that is the pickup's delay.
- A past week can still change: a delivered order that returns for a rewash gets `ready_at` cleared and becomes late with
  the reason «Qayta yuvishga qaytgan». The business report does the same.
- One late order never rounds up to 100% (`onTimePercent`).

## Why late (`lateReasonOf`)
- **Exactly one reason per order**, so the rows add up to the headline. Order of checks: reached the workshop after the
  deadline → came back for a rewash → the step that ran longest over its norm (queue or the work itself) → the deadline was
  too short (≤ 80% of the kind's usual total) → «Sababi aniqlanmadi». Something unusual goes before «short deadline»:
  otherwise the real queue would hide behind it.
- «Longer than usual» = `isTooLong`, the same as «Uzoq turib qoldi», plus at least an hour over the norm, in WORK minutes; the
  text shows plain hours, like the item pages. Only steps that began before the deadline count: a later wait is the result.
- «odatda …» is said only when the norm exists. No match → unknown, never the nearest guess.
- Start times exist only since 2026-12-20. Two weeks after the company's first `started_at` the reasons appear; until then
  the card says from which date.

## «Keyingi kunlar» (`forecastLine`)
- `orderStateOf` asks whether ONE order makes it; this block asks whether the line's DAY fits: eight carpets may each make it
  alone and not together.
- «Odatda kuniga N ta» = the median of items packed per day over 60 days, only days the line finished something, today
  excluded, at least `FORECAST_MIN_DAYS` days. Empty days are left out: a day without orders is not low capacity. It is
  what the line usually does, not the most it can do, so the text says «odatda», never «sig‘maydi».
- Columns: today and the next three WORKING days. Overdue items belong to today; a deadline on a day off belongs to the
  working day before it. Items not yet in the workshop are not counted, the note says so.
- Warning: the first later day of a line above its usual. «Bugun tugatilsa … ulguradi» only when the excess fits into what
  is left of today (usual × the share of the shift left, minus today's own items) AND that many of those items can be dry
  today; otherwise more people or a new date. No saved work hours → `roomTodayOf` is `null` and nothing is promised. Today's own excess gets no warning: «Qaror kerak» already names the orders. But the calm
  sentence then says both (`forecastCalmText`, 2026-12-23): a green «ish odatdagidan oshmaydi» stood above «22 ta, 16 tasi
  ortiqcha».

## «Bo‘limlarda oxirgi 30 kunda»
- The same analysis and words as the line page (`workshopBriefText`), without a model call: opening the tab must not cost one
  request per line. It does not follow the chosen week.
