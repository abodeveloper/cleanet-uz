# Extra work: ironing, dust removal, hanging

Applies to: `backend/src/common/utils/item-works.util.ts`, `backend/src/common/utils/service-addons.util.ts`, `backend/src/modules/orders/item-works.service.ts`, `frontend/src/pages/ItemWorksPage.tsx`, `frontend/src/components/services/ServiceAddonsFields.tsx`
Guard specs: `backend/src/common/utils/item-works.util.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («qo‘shimcha ishlar»), `backend/src/modules/services/service-category.int.spec.ts`
Last verified: 2026-12-11

Why (owner, 2026-12-08): a curtain is taken down, washed, ironed, packed and hung; a pillow is only washed and
packed. Different items need different work, and each piece of work may have its own doer and pay.

## The list
- One list per category, `services.addons`; the owner writes any name. `leg` says when and who: `pickup`,
  `delivery` — the driver; `before_wash`, `after_wash` — the workshop.
- `always` — done on every item, price inside the service price (`price` is forced to 0). Otherwise the customer picks
  it and its price goes on top, as before (`orders.service_addons`). Every picker shows only `optionalAddons`.
- New work starts as «Mijoz so‘rasa», workshop work too; the owner chooses «Har doim» when they want it (owner,
  2026-12-11: ironing — «kimgadir bu xizmat kerak bo‘lmaydi»). Rejected: «Har doim» as the default for workshop work —
  the owner got unremovable ironing without choosing it. Existing catalogs were not migrated.
- In the driver's item window `always` work is a line of text («Narx ichida: …», `AlwaysWorks`), not a disabled
  checkbox: a tick that cannot be removed read as a bug (owner, 2026-12-11).
- One-click suggestions depend on the item kind (`addonPresets`): a carpet is laid back («Solib berish»), a curtain is
  hung («Ilish»). Rejected: one list for all — the owner could not tell the two apart on a curtain (2026-12-08).
  Dust removal is not suggested: it is part of washing (owner, 2026-12-08). An owner can still type it by hand.
- Rejected: a hard-coded ironing stage (the first draft) — the next kind of work would need new code; a separate
  price for `always` work — the order total would change without anyone choosing it.

## Per item (owner, 2026-12-10)
- «Two carpets, collect and lay back only one» — chosen work belongs to the ITEM: `order_items.addons` (frozen
  name/price/leg). NULL = the item follows the order agreement (`orders.service_addons`), so old orders did not move
  and need no backfill. Read it only through `itemAddonsOf`; `requiredWorks(…, item.addons)` and `homeWorkPay` use it.
- Entry: a pickup line sends `addons: [{ addonId, count }]` — the work goes to the FIRST `count` items of the line
  (`PickupLineAddonDto`, `lineAddons`); omitted = NULL. `planPickupItems` splits the count between a kept item and the
  new ones. The operator's agreement pre-selects; editing it later does NOT overwrite items that have their own list.
- Price: `resolveItemUnitPrice` swaps the service's agreed work for the item's own (`shift`) on the agreed and catalog
  price. Screens get the same swap as `addonShift` (`itemAddonShift`, task mappers; order page computes it) and add it
  to the agreed price in `resolveEffectiveUnitPrice`. Rejected: writing that price into `unit_price` — a conditional
  discount («10 m² dan») stuck to the item after the volume dropped; and agreed prices without work — every reader of
  `service_price_overrides` (backend, frontend, frozen mobile) would have changed.
- The workshop queue SQL (`pendingWorkSql`) reads the item's own list too; `[]` is not hidden by the agreement.
- A kept item whose edit line omits `addons` keeps its own list (`planPickupItems`): omitted = unchanged.

## In the workshop
- Not a new `OrderLifecycleStatus`: the item stays `QUEUED` / `WASHED` and is hidden from the next queue until the work is
  done (`pendingWorkSql` in lists and counts, `assertWorksDone` on start, also for a direct status change). A new status
  would reach customer messages, the bot and the frozen mobile app.
- Works go one by one in catalog order (`nextWork`). Progress is in `order_item_works`, one doer per work, no team shares.
- The required list is read live from the service. A STARTED work stays even if the owner deletes it from the catalog.
- Who does it: `users.workshop_works` holds name keys (`workKey`), because each type has its own add-on id. Assigned on
  `/workshop/lines`. Nobody assigned → washers (before) or packagers (after): no item may be invisible. Wash lines apply.
- A rewash deletes the progress: all workshop work is done again. Drying time is unchanged and counted from washing.
- The works page shows only to those it concerns (`/item-works/summary`).
- On a line's page (`/workshop/lines/:lineId`) a work shows in the row of each item kind that carries it, with its
  doer and «mijoz tanlasa» when it is not `always` (`kindPath`; `WashLinesService.overview` → `works[].categoryKeys`,
  `works[].optionalKeys`). That page only assigns WHO does it; what it is and on which kind lives in the catalog.
  The doer is per work NAME for the whole company (`users.workshop_works`): ironing curtains and ironing quilts
  cannot go to different people. Rejected: a separate «Qo‘shimcha ishlar» list, then a step on the line's path —
  both read as if every item got the work (owner, 2026-12-10: «bu buyum darajasidagi ish»).

## Pay
- Workshop: a work log with role `WorkLogRole.EXTRA`, the name in `work_name`, the rate frozen at completion, per service unit.
  A zero rate does not block the work. A returned item reverses it like washing. It is not in the rewash penalty,
  its limit window, incentives or complaint attribution: those are about washing quality.
- Driver: per PIECE, because m² is not measured yet at pickup. The sum is added INTO the trip fee when it is frozen
  (`freezeTripFee`); `orders.driver_work_pay` only explains it. A second money field would be forgotten in one of the
  account, daily list or sealing paths.
- Changing the pay of existing work goes through `PayRateChangeService` (`addonPay`): a raise now, a cut from tomorrow,
  the worker is told. Pay of NEW work applies at once.
- No personal rates for extra work.

## Not done yet
- «Urgent order is stuck» reminders still name packaging while the item waits for work after washing.
- Reassigning or teamwork on one piece of work: the owner returns it to the queue instead.
