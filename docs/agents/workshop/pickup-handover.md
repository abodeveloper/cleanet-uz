# Pickup contract, two-sided handovers and returned items

Applies to: `backend/src/modules/orders/order-contract.service.ts`, `backend/src/modules/orders/order-intake.service.ts`, `backend/src/modules/orders/order-delivery.service.ts`, `backend/src/common/utils/order-storage.util.ts`, `frontend/src/pages/tasks/**`
Guard specs: `backend/src/modules/orders/order-contract.spec.ts`, `backend/src/modules/orders/pickup-handover.spec.ts`, `backend/src/modules/orders/return-handover.spec.ts`, `backend/src/modules/orders/delivery-in-van.spec.ts`, `backend/src/modules/orders/driver-tasks-badge.spec.ts`, `frontend/src/pages/tasks/pickup-handover.spec.ts`, `frontend/src/pages/tasks/return-flow.spec.ts`
Last verified: 2026-11-30

Why behind the two-sided rules: [ADR 0006 §3](../../decisions/0006-workshop-orders.md).
Label scanning at pickup and intake: [item-labels.md](item-labels.md).

## Pickup contract (photo of the signed form)
The driver photographs the contract signed by the customer at the customer's home
and attaches it to the order (agreed with the user: a setting, mandatory when on,
on EVERY order, the form belongs to the company, the system only stores the image).
- Setting `companies.pickup_contract_required` (default off) + `pickup_contract_required_at`: it
  applies to orders opened after it OR not yet picked up into the van. UI: «Sozlamalar → Ish
  qoidalari → Olib ketishda shartnoma».
- Image: `order_contract_photos` (`bytea`, `select: false`), NEVER in `/uploads` (a signature is a
  personal document). The server converts to 1800 px JPEG and strips EXIF (phone location). Served
  only via `GET /orders/:id/contract/:photoId`, with token, `no-store`, a blob on the client, never
  cached. At most 5 sheets.
- Gate: `confirmPickupInVan` → `OrderContractService.assertPickupReady`: a photo OR «Mijoz
  imzolamadi» (customer did not sign; reason is mandatory, `orders.contract_skipped_*`). Work does
  not stop at the customer's door (same pattern as «Printer ishlamadi»). When a photo arrives the
  «did not sign» mark is cleared.
- Permissions: view — owner, manager, operator and that order's driver; attach/remove — office at
  any time, the driver only on their own order until handed to the workshop.
- Journal: `contract_attached`, `contract_skipped`.
- UI: `OrderContractCard` (`mode="pickup"` on the driver card under the label list; `mode="detail"`
  on the order page, only if a photo or a reason exists). `useContractBlocked` disables «Mashinaga
  oldim». Camera: `<input capture="environment">`, downscaled in the browser before upload. Mobile
  app later.

## Driver stage boundaries (data semantics)
The driver sees one work list; the old tab layout is gone (see logistics docs). Only
the backend stage filter (`pool`, `assigned`, `en_route`, `in_van`; `applyDriverTasksPhaseFilter`)
and the boundaries remain. «Mashinada» (in van) must not mix with not-yet-loaded items — «yuklangan» (loaded) and «hali yuklanmagan» (not yet loaded) must not stand in one list: otherwise
the driver cannot tell what to do without opening every card (same reason as the warehouse
`pending_storage` ↔ `in_storage` split).
- Pickup chain: `pool → assigned → en_route → in_van → picked_up`; boundary `pickup_in_van_at` (the
  driver pressed «Mashinaga oldim»).
- Delivery chain: `pool → assigned → in_van → en_route → delivered`; boundary `workshop_released_at`
  (the two-sided dispatch is closed).
- The order differs on purpose: at pickup the carpet is loaded at the END of the route (at the
  customer's), at delivery at the START (taken from the workshop).
- «Menda» (with me) = NOT yet taken from the workshop (go to the rack). «Mashinada» = taken (drive
  to the customer).
- Menu count «Mening vazifalarim» = sum of the OPEN stage counts, not a separate query:
  `getTasksSummary` takes `pickupTasks` and `deliveryTasks` from them (pickup: pool + assigned +
  en_route + in_van; delivery: pool + assigned + in_van + en_route). Earlier a separate query
  ignored the method and counted «customer brings it himself» orders (19 ↔ 17). Guard
  `driver-tasks-badge.spec.ts`. The driver's own menu shows the «Hozir» count instead;
  one-active-stop rules and screen order: [logistics
  trips-duty-screens](../logistics/trips-duty-screens.md).
- A DRIVER's menu «Hozir» count is TODAY's remaining stops (route + «Bugun olib kelinadi» + the current customer): `use-nav-badges` → `driverRemainingStops`, the same source as «Qoldi» on Home. Before, the tab sum (tomorrow's too) was counted and the menu said 5 while the page said 1. The sum stays for other field roles.
- `delivery-in-van.spec.ts` guards the in-van delivery start.

## Handover to the workshop is two-sided
Pressing «Sexga topshirish» (hand over to workshop) does NOT transfer responsibility: the carpet may
still be in the van or at the workshop door. So:
- The order becomes `pending_intake` but stays on the driver's «Mashinada» list (mark «qabul tasdiqlashi kutilmoqda») and the driver can cancel: `POST /orders/:id/complete-pickup/undo` →
  `PICKUP_HANDOVER_UNDONE`. The link breaks only in `confirmIntake`. Earlier the order fell into the
  read-only «Topshirildi» history and a mistaken press left the carpet with nobody.
- The «Topshirildi» section now means «accepted by the workshop». Unconfirmed ones are left out on
  purpose, else the order shows in both sections.
- Cancel only if the workshop has not started: ALL items still `pending_intake` (an accepted or
  «kelmadi» item blocks it).
- `picked_up_at` is cleared, so the ready-by date disappears too
  ([timings](../orders/type-urgency-deadline.md)).

## Returned items (delivery failed)
**1. The return is two-sided too.** Dispatch is confirmed by both (`workshop_dispatch_staff_at` +
`workshop_dispatch_driver_at`); so is the return. «Qaytardim» (I returned it) writes
`return_handed_at` but the driver stays assigned: the task sits on their «on the way» list as «sex
tasdiqlashini kutmoqda» and can be cancelled: `POST /orders/:id/return-to-storage/undo` →
`RETURN_HANDOVER_UNDONE`. The link breaks only in `confirmIntake`. Earlier the order was detached at
once and the carpet was nowhere in the system.

**2. It goes back where it came from.** At intake the default disposition follows the item's ORIGIN:

| From | Default disposition | Location |
|---|---|---|
| Warehouse (`previous_warehouse_location` filled) | «Omborga qo'yish» (put in storage) | intake asks the WAREHOUSE place, the previous one is suggested |
| Packaging | «Qayta yetkazish» (redeliver) | intake asks the rack AGAIN, the previous rack is suggested |

- The location asked is that disposition's own location. With «Omborga qo'yish» the warehouse place
  is asked (not the workshop place; earlier the choice and the question disagreed). When entered the
  item is placed IMMEDIATELY (`IN_STORAGE`, `STORAGE_CONFIRMED`): the receiver holds the carpet and
  knows the rack. If left empty (setting off/optional) the old path: «omborga qo'yish kutilmoqda».
- «Sexdagi joy» (workshop place) is asked ONLY for «Qayta yuvishga» (rewash); other dispositions do
  not keep the item in the workshop. Requiredness follows this on the frontend AND the backend:
  `confirmIntake` → `needsIntakeLocation` repeats the rule. Earlier the backend always required it
  and errored for a field absent on screen.
- The final disposition is computed ONCE (`finalDisposition`): admin choice > driver choice >
  default (warehouse). It was once repeated in three places.
- `warehouse_location` is cleared at dispatch (the item is not there), so the last place is
  REMEMBERED in `previous_warehouse_location` (`releasedStorageFields`,
  `common/utils/order-storage.util.ts`). Memory is one step only: cleared when intake is confirmed;
  for the «warehouse» disposition it stays until the place is written (`confirmStorage`). Otherwise
  the next time a packaging item would look «from the warehouse».
- **3.** The old place may be OCCUPIED, so the place is not forced: the choice «oldingi joyga / yangi joy» is given. With «Qayta yetkazish» the rack is WRITTEN AGAIN: the item went out in the
  van and returned, it does not stand on the old rack.

Where the warehouse place, the trace and the physical state live:
[warehouse-and-location.md](warehouse-and-location.md).
