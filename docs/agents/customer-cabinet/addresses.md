# Customer addresses: one list for staff and the customer

Applies to: `backend/src/modules/customer-app/customer-addresses.service.ts`, `backend/src/modules/customers/customer-staff-addresses.service.ts`, `backend/src/modules/customers/customer-links.ts`, `backend/src/entities/customer-address.entity.ts`, `frontend/src/components/customers/CustomerAddressesCard.tsx`, `frontend/src/pages/customer-app/address-editor.tsx`
Guard specs: `backend/src/modules/customers/customer-addresses.int.spec.ts`
Last verified: 2026-12-26

Read before changing where a customer's address is stored or shown, the main address, or «Ulangan hisoblarim».

- **Address in ONE place — «Manzillarim» = «Manzillari» on the staff customer page** (owner, 2026-12-25;
  `customer_addresses`, `CustomerAddressesService`, at most `CUSTOMER_ADDRESS_LIMIT`): Uy / Ishxona / own
  name, podyezd, qavat, xonadon, mo'ljal; NO lift question (owner's decision). Staff and the customer see
  and change the same rows.
  - **Main address = the place on the customer card** (`customers.address` and pin), because drivers, routes
    and orders without their own address read the card. No stored «main» flag: `mainAddressId` matches the
    row with the card, since the order form, the bot and the driver also write the card and a flag would lag.
    A card address without a row is listed as `CARD_ADDRESS_ID`; editing it gives it a name.
  - Changing the main one writes the card in the same transaction. **Open orders keep the old address** when
    the customer moves it, when another one is made main or when it is deleted (`keepOpenOrders` copies the
    old place into the order): otherwise a driver on the way would be sent to another house. A staff
    correction of the same address does reach open orders.
  - Pin quality: a staff pin is approximate (`pin_source`), the customer's and the driver's are exact; a pin
    that did not move keeps its source. Staff may save an address without a pin, the customer may not.
  - Guard: `customer-addresses.int.spec.ts`.
- **«Ulangan hisoblarim»** — `customerLinks`: Telegram and Instagram, the same source as «Bog'lanish» on the
  staff page; an Instagram account from an unconfirmed «Shu odammi?» lead is not shown.
- Bot side: each saved address is a bottom button in the order step (`savedAddressButtons`, matched by
  text); the menu «📍» also writes the place on the card (for the driver, meaning unchanged) and asks
  «Uy / Ishxona / Boshqa nom» to save to the list (`saveFromBot`; Uy and Ishxona are one each — the point
  updates).
- Map: `AddressEditor` (over the WHOLE screen, the form is kept), a fixed center point with a moving map,
  the address name from `GET /customer-app/geo/reverse` (the staff form's SAME `GeocodeService`; before,
  the customer app called a staff endpoint and the name did not refresh), search `geo/search`. Saved
  addresses are one tap in the form (`AddressChooser`); the request gets the `full` text.

