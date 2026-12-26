# People base: customer stage, duplicates, merge

Applies to: `backend/src/modules/customers/**`, `backend/src/common/utils/customer-stage.util.ts`, `backend/src/entities/customer.entity.ts`, `frontend/src/pages/CustomerDetailPage.tsx`, `frontend/src/pages/CustomersPage.tsx`, `frontend/src/components/order-requests/RequestDuplicates.tsx`
Guard specs: `backend/src/common/utils/customer-stage.util.spec.ts`, `backend/src/modules/customers/customer-merge.int.spec.ts`, `backend/src/modules/customers/customer-stage.int.spec.ts`
Last verified: 2026-11-30

Read before touching the customer stage, duplicate detection, merging two customer cards, a
"customer count" metric, or the nameless-person rule. Leads (the interest records): [request-lifecycle.md](request-lifecycle.md).
Why the base keeps every interested person: [ADR 0008 C](../../decisions/0008-leads-notifications.md#c-people-base-is-contact-plus-lead).

## The model: contact + lead (HubSpot "contact + deal" — «kontakt + deal»)
- Section name: «Odamlar bazasi va bosqich» (the people base and stage). A stranger's number is SAVED as a person (nameless, number in place of the name).

Every interested person is SAVED in `customers` and never disappears (only «Soxta» deletes);
every interest is a lead (`customer_order_requests`) linked to that person. Agreed with the
owner 2026-11-19; it REPLACES the 2026-11-18 "a customer exists only with an order" («mijoz faqat buyurtmada») decision.

## Stage is computed, never stored

The stage is NOT a column; it is computed from orders (`common/utils/customer-stage.util.ts`):

| Stage (UI) | Rule |
|---|---|
| Qiziqqan (prospect) | has no non-cancelled order |
| Mijoz (customer) | has an order |
| Doimiy (regular) | 3+ completed orders — the same threshold as `RHYTHM_MIN_ORDERS` (guarded) |
| Yo'qotilgan (lapsed) | did not return in their own rhythm (`lapsedByRhythm`, ONE rule with «Tahlil»); also a regular silent for more than 1.5 years |

Stages never overlap. The «Mijozlar» page has chips (`GET /customers/stage-counts` — the same
filter as the list) and a badge next to the name (a plain «Mijoz» has no badge). The «Yo'qotilgan»
chip opens the winback list: [reports-and-marketing.md](reports-and-marketing.md).

- **"New customers" = FIRST order falls in the period** (`FIRST_ORDER_SQL`), NOT the date the row
  was written. The report (`countNewCustomers`), «Tahlil» (`business_day_stats`; migration
  `1793390000000` cleans the total and recomputes) and "total customers" («jami mijozlar», `hasOrderSql`) share
  one rule. For a new "customer count" («mijozlar soni»), take it from this util. Guard: `customer-stage.util.spec.ts`.
- `lapsedForStage` (= `lapsedByRhythm` + silent over 1.5 years) feeds both the chip count and the
  winback list.

## Nameless person (`name_unknown`)

A person created from an unknown phone number has no name (`customers.name_unknown`; created
by [request-lifecycle.md](request-lifecycle.md) missed-call / call-start). Screen: «Ismi noma'lum».
An order is NEVER opened without a name (`orders.service` → «Avval mijozning ismini kiriting»; the
form's name field — `customerNameUnknown`; the server's `nameUnknownPerson` writes only to a
person that has the mark). When the name changes the mark drops (re-saving the number does not
drop it). The lead dialog offers an optional name field (`adoptName`) — only for `name_unknown`
people. A person created by a missed call is deleted by «Soxta» (see lifecycle).

## One person — one card

- **Duplicate detection** — `CustomersService.duplicates` (`GET /customers/:id/duplicates`): only an
  EXACT match — one of the numbers (main or second) equals another card's number, or both cards'
  leads carry the same Instagram account. The card shows a yellow «Takror karta bo'lishi mumkin»
  (`DuplicateCards`).
- **Merge — OWNER only** (`POST /customers/:id/merge`, with confirmation, irreversible):
  - the second card's traces move by `CUSTOMER_REF_TABLES` — when you add a new `customer_id`
    column, add the table to that list (the int test compares with the database columns);
  - empty fields are filled (second number, name — if nameless, address, location, Telegram,
    campaign, asked source); the second card is deleted; debt is recomputed (`syncCustomerDebt`);
  - the trace is an audit-log entry `note: 'merge'` (with a copy of the deleted card);
  - two different linked Telegram accounts → rejected.
  Guard: `customers/customer-merge.int.spec.ts`.
- **No separate "contact addresses" table — on purpose.** The «Bog'lanish» block on the customer page (the table was «Aloqa manzillari» — «contact addresses»)
  (`CustomerContactCard`, `customerLinks`) is built from Telegram and the Instagram accounts of the leads; an Instagram
  sender reaches the same person through an earlier lead. Revisit when WhatsApp is added. Why:
  [ADR 0008 C](../../decisions/0008-leads-notifications.md#c-people-base-is-contact-plus-lead).
- Lead-to-lead merging (`GET :id/duplicates`, `POST :id/merge` on a lead) is a different thing:
  see [inbox-workspace.md](inbox-workspace.md).

## Person card

(2026-12-25, mockup approved by the owner: `docs/mockups/2026-12-25-mijoz-bilan-ishlash.html`, screen 4.)
- Header: «Qo'ng'iroq», «Yozish» (`WriteButton`, only with an open lead — otherwise there is nothing to write to),
  «Buyurtma ochish», «⋯». Four numbers: debt, bonus, open order, total. Rare facts (source, consents, location
  history) are in `CustomerInfoDialog` under «⋯».
- Tabs: «Umumiy» (`CustomerAddressesCard`, gifts, `CustomerContactCard`, ratings), orders, payments, and ONE
  «Yozishma va qo'ng'iroqlar» tab (`CustomerRequestsCard`, not for the cashier, and the call log); old `?tab=requests|calls`
  links lead there. The edit form has no address: it lives in «Manzillari»
  ([addresses.md](../customer-cabinet/addresses.md)).
- If the person has an OPEN lead, the order form warns (`operatorCall.openRequest`) — the outcome
  closes/updates it.

## Rules of thumb

- Never store the stage; never write a second "is this customer lapsed" rule — call
  `lapsedForStage` / `lapsedByRhythm` so the chip, the winback list and «Tahlil» agree.
- Never count customers by `created_at`; use `FIRST_ORDER_SQL` / `hasOrderSql`.
- Never open an order for a `name_unknown` person without a name.
- A new `customer_id` column in any table means a new entry in `CUSTOMER_REF_TABLES`, or a merge
  silently leaves rows on the deleted card (the int test compares the list with the database).
- Deleting a person is only «Soxta» (a person created by that lead and without orders); everything
  else keeps the person.

## Customer profile («Mijoz profili», `CustomerSegment`)

- Only staff choose it; empty = «Tanlanmagan» and NO badge (owner 2026-12-24). Before, `narx`
  was the column default and the form preset, so everyone, bot customers with no order too, was
  called «Arzon narx qidiruvchi».
- Old rows did not tell a staff choice from the default, so the migrations cleared `narx`
  everywhere (first customers without orders, then all — owner 2026-12-24, knowing that real
  choices go too); `sifat` and `premium` stayed. Rejected: guessing the profile from orders or
  discounts.

## Checklist before merging a change here

- [ ] `npx jest src/common/utils/customer-stage.util.spec.ts` (unit) is green.
- [ ] Touching merge or `CUSTOMER_REF_TABLES`: run `npm run test:int` (`customer-merge.int.spec.ts`).
- [ ] A new customer-count metric reads from the util, not from a fresh query.
- [ ] Screen text is in all four locales (`uz-latn`, `uz-cyrl`, `ru`, `en`).

## Code map

- Stage rule and thresholds: `backend/src/common/utils/customer-stage.util.ts` (+ its spec).
- Duplicates and merge: `backend/src/modules/customers/customers.service.ts`, `customers.controller.ts`.
- Person card tabs: `frontend/src/pages/CustomerDetailPage.tsx`; list chips: `frontend/src/pages/CustomersPage.tsx`.
- Lead-level duplicates (a different merge): `frontend/src/components/order-requests/RequestDuplicates.tsx`.
- Nameless-person creation: `MissedCallRequestsService` and `POST /order-requests/call-start`
  ([request-lifecycle.md](request-lifecycle.md)).
