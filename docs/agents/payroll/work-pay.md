# Work pay: which day and amount each role earns

Applies to: `backend/src/modules/payroll/payroll.service.ts`, `backend/src/modules/orders/order-support.service.ts`, `backend/src/modules/orders/order-delivery.service.ts`, `backend/src/entities/order-item-work-log.entity.ts`
Guard specs: `backend/src/modules/payroll/work-pay-on-work-done.spec.ts`, `backend/src/modules/payroll/driver-trip-fee.spec.ts`, `backend/src/modules/payroll/payroll-math.spec.ts`
Last verified: 2026-11-30

Pay that arrives after a period closed is never lost: every pay type is tied to the
day its own event happens. Why these days: [ADR P3](../../decisions/0003-payroll.md#p3-which-day-work-is-recorded).

## Washer, packager, on-site washer: the day the work finishes

Washing, packaging and on-site washing pay is tied to `work_log.completedAt`. It does
NOT wait for the order to complete and does NOT depend on the order status — work
done on a cancelled order is paid. The amount is m² × tariff, exact at completion
(the «Narx ulushi» model is gone — see [employment-wage.md](employment-wage.md#workshop-work-unit-tariff-only)).
Migration `1792220000000-WorkPayOnWorkDone`. Guard: `work-pay-on-work-done.spec.ts`.

## Rewash: the same amount is reversed automatically

When an item comes back, `markWorkCompletionsReturned` (the single point) writes a
system penalty `rewash_pay_back` for every returned work-log row
(`reverseWorkPayForReturn`):

- The amount is exactly what was credited (`logMeasureAndEarn` × share); the row links via `pay_reversal_adjustment_id`.
- Plus on the day washed, minus on the day returned — history and the sealed month do not change.
- The account counts a RETURNED row only through this link: old returned rows never reached the account.
- It is SEPARATE from the configurable fixed rewash penalty (`rewash`, see [rewash.md](rewash.md)): the penalty punishes a mistake, the pay-back returns money received.
- Only work that actually reached the account is reversed (work tariff enabled, or recorded when it was switched off).

## Driver percent and operator commission: order completion

They are computed on the order SUM, which is exact only at completion
(`ord.completedAt`). A cancelled order yields NONE, deliberately: otherwise an
operator could open a fake order, cancel it and book a commission.

## Driver trip fee: the trip day

`driverPickupFee` / `driverDeliveryFee` (company setting and personal plan) are
booked on `pickedUpAt` for pickup and `deliveredAt` for delivery, and STAY if the
order is cancelled later — the trip happened (same rule as workshop work). No fake-order
risk: the amount does not depend on the order sum and is written after a real
handover/delivery.

- A pickup is paid to whoever took the carpet from the customer, even if another van brought it in
  (`pickup-payee.ts`, [logistics/vehicle-breakdown.md](../logistics/vehicle-breakdown.md)).
- The amount is FROZEN on the order during the trip (`orders.driver_*_fee`, `freezeOrderPickupPercent` / `freezeOrderDeliveryPercent` with the percent). An unfrozen old trip = 0, otherwise trips from before the feature was enabled would suddenly turn into money.
- The seal is separate from the percent (`pickup_fee_payroll_id`, `delivery_fee_payroll_id`): the two are booked on different days and one can be closed while the other is open.
- Trip counts (`pickups` / `deliveries`) are not double-counted: an order with a trip fee counts the trip on the TRIP day; the percent row has no count.
- Computation: `addDriverTripFees`; the daily chart and «which order» («qaysi buyurtmadan») follow the same rule (`getWorkerDailyVariable`, `getWorkerOrderBreakdown`). Migration `1792280000000-DriverTripFee`. Guard: `driver-trip-fee.spec.ts`.

## Close preview: no lower bound

In the close preview (`includePaid = false`) the query has NO LOWER BOUND on purpose —
only `paidAt IS NULL` and `completedAt <= to`. Work from any past day that is still
unpaid falls into the next close. This holds for all three sources: washing/packaging
(`work_log.paidAt`), driver (`pickup/deliveryPayrollId`) and operator
(`operatorPayrollId`). Check these columns if you add a new branch — without them
work is paid twice.

`includePaid = true` (view/report) is the opposite: a strict window,
`completedAt BETWEEN from AND to`.

## Unfinished-order warning

An unfinished order does not enter a close and this is SHOWN: `getPendingCompletionStats`
warns on the close screen «N ta buyurtmada ish bor, lekin hali yetkazilmagan». Do not
remove the warning — otherwise a person closes and does not know where the pay went.

## Daily base: per day, paid once

The daily base is independent of order completion (`collectDailyActivityDays` —
washer `work_log.completedAt`, driver `pickedUpAt`/`deliveredAt`, operator `createdAt`),
but `markDay` skips days already covered by a closed period (`isBusinessDayCovered`)
so nothing is paid twice. Consequence: if the first work row for a day lands AFTER
that day was closed, that day's daily base is not collected. This is why a period is
closed at the END of a day.
- «Never calculated» («hech qachon hisoblanmagan»): the moment is set even when the tariff is off, so that after re-enabling the tariff the orders in between do not stay «never calculated».
