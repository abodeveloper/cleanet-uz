# Extra work: ironing, dust removal, hanging

Applies to: `backend/src/common/utils/item-works.util.ts`, `backend/src/common/utils/service-addons.util.ts`, `backend/src/modules/orders/item-works.service.ts`, `frontend/src/pages/workshop/line/WorkStep.tsx`, `frontend/src/components/services/ServiceAddonsFields.tsx`
Guard specs: `backend/src/common/utils/item-works.util.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («qo‘shimcha ishlar»), `backend/src/modules/services/service-category.int.spec.ts`
Last verified: 2026-12-20

Why (owner, 2026-12-08): a curtain is taken down, washed, ironed, packed and hung; a pillow is only washed and
packed. Different items need different work, and each piece of work may have its own doer and pay.

## The list
- One list per category, `services.addons`; the owner writes any name. `leg` says when and who: `pickup`,
  `delivery` — the driver; `before_wash`, `after_wash` — the workshop.
- `always` — done on every item, price inside the service price (`price` is forced to 0). Otherwise the customer picks
  it and its price goes on top, as before (`orders.service_addons`). Every picker shows only `optionalAddons`.
- **`usual`** («Odatda qilinadi», owner, 2026-12-20: «aksariyat hollarda dazmollanadi, lekin dazmollanmaydigani ham
  bo‘ladi») — keeps its own price, but is already ticked where a PERSON sees it: the driver's / intake item window (`agreedWorkIds`). The server never adds it by itself: it costs money. Never
  together with `always`, and only for workshop legs: the driver's card lists home work before items exist. Not ticked
  when editing an open order, in the Kabinet, or by the bot. From a Kabinet request the customer's own choice wins for the
  services they picked (they saw the price without it).
  - `orders.service_addons`: NULL = nobody asked, `[]` = the operator removed everything. Only NULL pre-ticks in the
    item window (`addonsAgreed`, `agreementOf`) — otherwise the driver would put back what the customer refused.
  - **The order form no longer asks for extra work** (owner, 2026-12-25: «bu narsalar haydovchi borganidan keyin aniq
    bo‘ladi»): the operator had to guess the carpet type, and a tick on «Oddiy» was lost when the driver entered «Jun».
    A phone order sends no `serviceAddons` (NULL, never `[]`). Only a Kabinet request still carries the customer's own
    ticks; then `usualPicks` fills the services the customer did not name, as below.
  - A request has no items yet, so the tick goes to every service that has it. The frozen row carries `usual`, and
    lists hide it while no item of that service is in the order (`shownAddons`) — «Dazmol» must not show on a carpet order. For the same
    reason such a row does not count as «used» when a type is deleted (`isUsed`).
  - Rejected: a third value inside `always` — the frozen mobile app reads it as a boolean.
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

## How the price is counted (owner, 2026-12-11)
«Kimdir ichida hisoblaydi, kimdir alohida» — the company chooses in «Sozlamalar → Buyurtma va muddatlar»
(`AddonPricingCard`, `companies.addon_pricing`, `normalizeAddonPricing`). Mockup
`docs/mockups/2026-12-11-qoshimcha-ish-hisobi.png`.
- `included` (default, also NULL) — as before: one price, percent discount and staff percent on the whole sum.
- `separate` — each work has its own line on the receipt, in the bot and the Kabinet (`itemPriceParts`,
  `mergeWorkLines`, `customerWorkLines`). Percent discounts and percent promotions use washing only
  (`discountBaseOf`) unless `discount` is on; staff percent uses washing only (`OrderTotals.payBase`) unless
  `staffPercent` is on. A fixed-sum discount, the bonus and a promotion's minimum always use the whole sum, and so does
  the operator's minimum order (`orderMinCheckAmount`).
- The choice is FROZEN on the order when it opens (`orders.addon_pricing`, `freezeAddonPricing`); a split child copies its
  parent, not the company. Rejected: reading the company live — an open order's total would jump.
- `unit_price` still contains the per-unit works in BOTH modes: reports, losses and the frozen mobile app compute
  measure × unit price. Only the display split and the percent base differ. `orders.addons_amount` keeps the works' sum.
- Price per PIECE (`per: 'piece'` on `ServiceAddon` / `OrderServiceAddon`) — hanging costs the same for a 2 kg and a 6 kg
  curtain, and the driver is paid per piece. It is never in `unit_price`; `computeItemLineTotal` adds it, SQL sums add
  `pieceWorksSql`. Only in `separate` mode (`assertPiecePricingAllowed`); switching back is refused while such works
  exist (`assertNoPiecePricedWorks`). Like the rest of the line it counts only once the item is measured.
- `orders.pre_promo_total` is the PAY base (`payBase`), no longer always «total before promo».
- Not done: revenue from extra works in reports; «free» work; the frozen mobile app does not add per-piece works.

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
- The workshop queue SQL (`pendingWorkSql`, used only through `ITEM_STEP_SQL`) reads the item's own list too; `[]` is not hidden by the agreement.
- An agreement that belongs to ANOTHER type of the same item is not copied, only said (`agreementGap` in the item window):
  works and the agreed price. Copying was rejected: it costs money and the customer may have agreed it for one type only.
- The server drops a home work nobody will do when the order opens (`withoutSkippedHomeWorks`, 2026-12-25).
- Works done at the customer's home (`pickup` / `delivery` legs) are not offered at intake when the customer brings /
  collects the order himself, unless already agreed (`withoutHomeWorks`, 2026-12-22): nobody goes there, yet the price grew.
- A kept item whose edit line omits `addons` keeps its own list (`planPickupItems`): omitted = unchanged.

## In the workshop
- Not a new `OrderLifecycleStatus`: the item stays `QUEUED` / `WASHED` and is hidden from the next queue until the work is
  done (`ITEM_STEP_SQL` in lists and counts, `assertWorksDone` on start, also for a direct status change). A new status
  would reach customer messages, the bot and the frozen mobile app.
- Works go one by one in catalog order (`nextWork`). Progress is in `order_item_works`, one doer per work, no team shares.
- The required list is read live from the service. A STARTED work stays even if the owner deletes it from the catalog.
- Who does it: `users.workshop_works` holds `<item kind>|<work>` (`workGrant`, 2026-12-15): ironing curtains and ironing
  sheets can go to different people. Set on `/workshop/lines?tab=people` (see «Permissions» in [wash-lines.md](wash-lines.md)).
  The kind already belongs to a line, so no line is stored with it. Nobody allowed → washers (before) or packagers
  (after) of that line (`workDoers`): no item may be invisible. Renaming a category or a work moves the key (`renameWorks`).
- A person may have ONLY an extra work (`workshopSidesOf` is empty): no wash or pack queue, no such rates, the same home page
  as others (`WorkshopWorkerDashboard`). The role stays washer/packager in the database — known: the role label still says «Qadoqlovchi».
- The owner assigns a waiting work (`ItemWorksService.assign`), also to a person WITHOUT the permission: the ironer may be
  absent that day. It is for one item; the permission does not change.
- A rewash deletes the progress: all workshop work is done again. Drying is counted from washing and comes before
  the work after washing (see «one resolver» in [wash-lines.md](wash-lines.md)); the work page has its own «Qurimoqda».
- The worker does it on its own page (`WorkQueueStep`: waiting → in work → done, the full card). Someone who may do the next job too
  finishes and starts it in one dialog (`useNextJob`, see [wash-lines.md](wash-lines.md)). The office page is
  `WorkStep`. It is NOT in the office menu (owner, 2026-12-15: «bu faqat pardaga tegishli»): next to «Yuvish» and
  «Qadoqlash» it read as a step of every item. It opens from «Asosiy», with the item kinds written under its name (`kinds`). A washed item with no drying place keeps showing its intake place, labelled
  «Yuvishdan oldingi joyi» (`locationKind`). The page lists only items that need the work, so it does not
  read as a step of every item.
- On a line's page (`/workshop/lines/:lineId`) a work shows in the row of each item kind that carries it, with its
  doer and «odatda» / «mijoz tanlasa» when it is not `always` (`kindPath`; `WashLinesService.overview` →
  `works[].categoryKeys`, `works[].optionalKeys`, `works[].usualKeys`). There the owner sets WHO does it and how often
  (`ItemPathDialog`); its name, price and pay live in the catalog.
  Rejected: a separate «Qo‘shimcha ishlar» list, then a step on the line's path —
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
- Teamwork on one piece of work (planned with the owner, 2026-12-15), and work found in the workshop (a tear, a stain):
  the worker proposes, the operator asks the customer.
- History of extra works in «Natijalarim»: only today's are listed; the pay is in «Hisobim».
