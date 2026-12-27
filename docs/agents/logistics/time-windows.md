# Agreed time windows (pickup and delivery)

Applies to: `backend/src/common/utils/time-window.util.ts`, `frontend/src/modules/orders/utils/time-window.ts`, `frontend/src/components/orders/TimeWindowField.tsx`, `frontend/src/components/orders/OrderAdminEditDialog.tsx`
Guard specs: `backend/src/common/utils/time-window.util.spec.ts`, `frontend/src/modules/orders/utils/time-window.spec.ts`
Last verified: 2026-11-30

The agreed time (glossary: agreed time window) is a RANGE, not a point: a
customer
says «kun davomida», «soat 14 gacha» or «2 bilan 5 orasida». Lateness is
measured from
the END of the range. Why: [ADR
0004](../../decisions/0004-logistics-vehicles.md) section G.
- Why a range: before, a random hour was written for it — an order told «kun davomida» got 10:00, and a driver who went at 15:00 came out «5 soat kechikdi» («5 hours late») in logistics, the «on time» report and the AI analysis. Likewise, while time was a point, a range start acted as a hard deadline and «kun davomida» always came out «ulgurmaydi» («won't make it»).

## Storage
- `*_scheduled_at` = range START (ordering, reminder and per-day deadline work
  as before);
  `*_window_end` = END; `*_window_kind` = what the customer SAID
  (`exact` | `range` | `until` | `day`; empty = old record, exact time).
- Migration `1792990000000-OrderTimeWindows` turned old plans with time 00:00
  into «kun davomida»
  (they were "date only" in practice).

## ONE place for the rule
- Backend `common/utils/time-window.util.ts`: `normalizeTimeWindow` (the server
  does not trust
  the client: it sets the «kun davomida» bounds and the start of «… gacha»
  itself),
  `windowDeadline` / `windowDeadlineSql`, `reminderAnchor`, `timeWindowLabel`.
- Web/mobile `modules/orders/utils/time-window.ts` (form, state, text).
- All three columns are written TOGETHER (`windowColumns`): replacing only the
  start would leave a
  stale
  end and a broken range; when cleared, all three are cleared.

- «Tsexga qaytarish» clears the delivery window; undoing it (`undoReturnHandover`) restores the window
  and `delivery_en_route_at` from `previousDelivery` in the `RETURNED_FROM_DELIVERY` log entry
  (2026-12-27: the time agreed with the customer used to be lost).

## Lateness
- Card badge — `TimeWindowBadge` / `timeWindowStateLabel`: still early → «… dan keyin» («after …»), inside → «Hozir borish mumkin» («can go now»), within an hour of the end → «… ichida ulgurish kerak» («must make it within …»), past → «… kechikdi» («… late»).
- Deadline = range end; for an exact time, start + `EXACT_TIME_GRACE_MINUTES`
  (30; same on both
  sides — guarded).
- EVERY place that computes lateness uses it: the logistics board (`deadlineAt`,
  `late`), the
  report «on time», `driverPunctuality`, the late-delivery count. A new place
  must NOT read
  `*_scheduled_at` directly.
- «Tahlil → Yetkazish» counts VISITS by the day they were due (`visitPunctuality`): one that
  was not made at all is late. The driver scorecard counts only visits made, so its percent
  may be higher — it rates the person, this one rates the promise to the customer (2026-12-23).
- The «Optimal tartib» planner waits when it arrives before the range start and
  does not
  spend the 30-minute grace on purpose — see [route-plan.md](route-plan.md).

## Reminder
Absent for «kun davomida» (start is midnight — it would arrive at 23:00); for «…
gacha» it goes to
the end.

## Ordering is by DEADLINE, not by start
Driver task list, pickup route (`sortPickupStops` — identical to the SQL),
dispatcher pool:
urgent → express → range END (`windowDeadlineSqlFor`). By start, «kun davomida»
(00:00) would
sort before an exact 10:00 today. The logistics board sorts by `deadlineAt`
(range end); the
driver panel (`driverRoute`): route order → late → urgent → deadline (same as
the driver app).

## Text as the customer said it
«Ertaga, kun davomida», «Bugun, 14:00–17:00», «2-noyabr, 14:00 gacha» — Telegram
(`formatOrderWindow`), push, notification (`data.windowEnd/windowKind` →
`when`), AI, cards.
«Ertaga 00:00» must appear nowhere.

## The form `TimeWindowField` (web `components/orders`, mobile `features/orders`)
- Order: day → what the customer said (cards with icons) → time → «Mijozga aytiladi».
- The lateness rule is deliberately NOT written in the form: the operator agrees
  a time;
  lateness is a driver/owner concept (the owner rejected "why are we giving
  lateness info?" — «nega kechikish haqida ma'lumot berilyapti?»).
- Optional field has a «Vaqt kelishildi» TOGGLE: off → one line «Vaqt hali kelishilmagan» (stays in
  the queue, never late); turning it on again restores the last choice. The
  earlier
  «Vaqtni olib tashlash» link + dotted box was rejected.
- Quick ranges (ertalab / tushdan keyin / kechqurun) are labels, not rules.
- The bot's «Bugun/Ertaga» and a warehouse approximate date open the form with
  «kun davomida»;
  the operator changes it.
- Eight screens that take a time all use `TimeWindowField` (guarded in
  `time-window.spec.ts`).

## Time is a 15-minute LIST, not free input
- `TIME_STEP_MINUTES`, `timeSlotOptions` (web `TimeSelect`, mobile `Select`):
  «18:12 – 20:12» is
  not a time to say to a customer.
- A past time cannot be chosen: past day (web `min`, mobile `minimumDate`); past
  hours of today are
  not
  in the list (start from the current step — at 14:07 it is 14:00; end from the
  next one); a quick
  range is trimmed or disappears today (`presetForDay`).
- Rule `timeWindowDraftError` (`errors.step`, `errors.pastTime`): an old
  stepless/past value is
  shown in the
  list but must be re-picked to save.
- Server: rejects a CHANGED range end in the past (`assertWindowNotPast`); an
  unchanged one passes
  silently (saving another field of a late order must not fail). The server does
  NOT require the
  step — an old mobile app sends a free hour.

## Pickup time on a workshop order
Editable from the order page (admin edit, section `pickup`,
`OrderAdminEditDialog`) until the
driver takes the item.

## Driver card time row (web and mobile)
Pickup time (AGREED) shows only until the item is taken; in «Mashinada» it is
replaced by
«Mijozdan olindi: Bugun 23:26 · 6 daqiqa oldin» (delivery: «Sexdan olindi», the
delivery time stays
—
it is still ahead). Before, «Mashinada · Hozirgina» (a repeat of the tab name)
beside a past
«Olib kelish vaqti» confused people.
