# New order form: it follows the phone call

Applies to: `frontend/src/pages/CreateOrderPage.tsx`, `frontend/src/components/orders/form/**`, `frontend/src/modules/orders/utils/expected-items.ts`, `backend/src/common/utils/expected-items.util.ts`, `backend/src/modules/follow-ups/follow-ups.service.ts` (`handleOperatorCall`)
Guard specs: `frontend/src/modules/orders/utils/expected-items.spec.ts`, `frontend/src/modules/services/utils/price-list.spec.ts`, `frontend/src/modules/orders/on-site-no-order-type.spec.ts`, `backend/src/common/utils/expected-items.util.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («taxminiy buyumlar», «promokod»)
Last verified: 2026-12-25

Mockup (owner approved, 2026-12-25): `docs/mockups/2026-12-25-yangi-buyurtma.html`.

Why: the customer calls, hears prices, agrees on a time and says «3 ta gilam, 1 ta parda». The old form asked what
nobody knows on the phone (extra work per carpet type, the delivery driver) and had no field for what IS known.

## Order of questions
1. Customer: phone, name, unfinished orders (`openOrders` of `GET /customers/check-phone`), channel, outcome.
2. What will be washed, roughly. The fulfillment type comes first: items, prices and later questions depend on it.
3. Prices, to say aloud (`ServicePricePanel`). Nothing here is saved. A right column when the FORM is wide enough
   (container query: the form also opens in the lead side panel), otherwise after the items.
4. Where and when, standard or express, note to the driver.
5. `OrderExtraSettings`, folded; what is set is named in its header, so a discount cannot stay on unseen. A validation
   error inside opens it, and the page scrolls to the first error (the save bar is always on screen).
- **The delivery driver is not asked**: it is work several days away, chosen when the order is ready. The page sets
  `sameAsPickupDriver: false`; the shared default stays for the frozen mobile app.
- Choice cards (`ChoiceCard`) keep the old look on purpose (owner: «bular chiroyli ko'rsatar edi»). Rejected: small
  segment buttons from the first mockup.

## Estimated items (`orders.expected_items`)
- `[{ name, kind, count }]`, NULL = not said. An ITEM («Gilam»), never a type or a size.
- It is NOT an `order_items` row: no price, no label, not in totals, and the driver card decides «items taken» by
  `task.items.length`. Rejected: draft items — every reader of items would have to skip them; the free note — the
  driver could not compare it with what was entered.
- A Kabinet/bot request fills it (`expectedFromRequest`: types are summed; a kg service counts as one piece, its number
  is kilograms). Before this the driver never saw what the customer had picked.
- Shown to the driver BEFORE leaving (`DriverStopCollapsedSummary`) and at the door, at intake when the customer brings
  the items, to the on-site washer until the work is done (2026-12-25: it used to vanish after the first item), and on the
  order page (editable until real items exist).
- `expectedMissing` reminds by NAME only and never blocks: the number was a guess, the customer may keep an item.
- The assistant's `create_order_draft` still writes the stated items into the note (free text, not catalog names).

## The request's place beats the card (2026-12-25)
- Opened from a lead, the form takes the address text AND the point of the request (`requestPlace`), not of the card;
  the server keeps them on the order only. Before, the form showed the card's old address and the driver went there.
- One rule for text and point (`backend/src/common/utils/order-service-address.util.ts`): the card's point and details
  serve an order only when the order has no address of its own or it is the same address. `resolveOrderServiceLocation`
  is for code, `orderPinSql` for queries (route, ETA, active stop); `order-service-address.int.spec.ts` keeps them equal.
  Never write `COALESCE(o.service_location_lat, c.location_lat)` by hand.
- A request changes the card only when the card has no address, or to refine the point of the SAME address
  (`cardPlaceFromRequest`). Rejected: always saving the point on the card — the text stayed old and the screen said
  «Aniq joy» about two different places.
- The bot menu «📍» also keeps them together: a point farther than `MOVED_ELSEWHERE_KM` is another place, so the text
  is replaced by the map address and the old one goes to the audit log (`movedElsewhere`).
- The request's promo code is shown with its state (`RequestPromo`); a code that failed when the order opened is a line
  in the order history (`metadata.promoRejected`).
- A link with only `customerId` finds the phone itself.

## Short confirm window (2026-12-25)
Mockup (owner approved): `docs/mockups/2026-12-25-mijoz-bilan-ishlash.html`, part 5.
- A lead where the customer named items or a place opens as a short list with ONE button «Buyurtma ochish»
  (`OrderFormSheet` `quick`): centered on desktop, from the bottom on a phone. A plain call opens the full form.
- It is a VIEW of `CreateOrderPage` (`embedded.compact`), not a second form: same state, effects, checks and save. A row's
  pencil unfolds the form's own section in place; «To'liq forma» widens the SAME window, so nothing typed is lost.
  Rejected: a separate dialog with its own fields — address, promo and price rules would live in two places.
- What the customer did not say is an amber row «Aytilmagan, mijozdan so'rang»; it never blocks opening.
- **The customer's comment goes to the driver by default here** (on-site washer, or the order note when the customer brings
  the items), with a switch. The full form keeps the deliberate «Izohga qo'shish».
- A validation error opens the full form at the field.

## Money the operator must be able to say (2026-12-25)
- One source, `customerPerks` (`backend/src/modules/bonus/customer-perks.ts`): bonus with its expiry, gifts, debt. Used by the
  phone check, «Qo'ng'iroq keldi» and the lead profile; one look, `CustomerPerkTags`. Nothing is written for what is absent.
- With the bonus program off the balance is 0 here: a new order would not use it, so it must not be promised.

## Data that must not be lost
- A refetch of the phone check must not clear a new customer's typed fields: the form follows `isLoading`, not
  `isFetching` (returning to the browser tab used to wipe the name).
