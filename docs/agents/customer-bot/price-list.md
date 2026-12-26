# Customer bot: price list

Applies to: `backend/src/modules/customer-bot-ai/price-list.ts`, `backend/src/modules/telegram-bot/telegram-customer-format.ts`
Guard specs: `backend/src/modules/customer-bot-ai/price-list.spec.ts`
Last verified: 2026-12-26

Read before touching how the bot, the AI, the Kabinet chat or Instagram names prices.

## Why the server writes it
Owner, real bot, 2026-12-26: «Sizlarda qanday xizmatlar mavjud, narxlar qanaqa» got 6 of 12 items, each with only its
cheapest price («Gilam 12 000 so'mdan»). Cause: the prompt said «ko'pi bilan 6 qator». The customer reads it as «the rest
is not washed here». Owner's wish: «turlari bilan aniq narsa aytsa, tartib bilan».

## Rules
- ONE source for every channel: `priceListText`. Items in catalog-kind order, types under the item, cheapest first, exact
  price. Item with size × type — one line per size («Bolalar uchun: yupqa 40 000, qalin 50 000 so'm»).
- A general question (`intro`, also `/narxlar`) is answered in the owner's order (2026-12-26): the two service kinds with one
  sentence each (`serviceKindsText`), what is washed in each, THEN the prices. One item asked → its prices only.
- Workshop and on-site prices are two sections only when they differ; same price → the item once, «joyida ham yuvamiz».
- Too long for the channel (Telegram 4096 characters, Instagram 1000 bytes) → one line per item with the range, then without the kinds. An item is
  never dropped while the short form fits.
- The model only MARKS the list (`priceList`: 'all' or an id of the item); `priceListServices` checks it: a named item
  narrows 'all'; prices the model listed itself (≥ 2) are replaced too — it dropped the children's quilt.
- The model's own prices and «narxlar quyida» are cut (`splitPriceAnswer`); the answer to another question stays above, the
  question goes below the list.
- The customer named the type («ipak gilam») → the model's one price stays. An item with an express price → the model's
  standard / express explanation stays if it wrote the prices.
- `reply.answer` always holds the full plain text; `reply.prices` is only for a channel's own look.

## Free pickup and delivery (owner, 2026-12-26: «bepul deb aytib o'tsin»)
- The system charges the customer nothing for a trip, so the bot says it WITHOUT being asked: under «Olib ketib yuvish» with the
  lead time, below one item's prices, and in the AI's own words — once per chat (`freeTrip`, `ServiceTerms`).
- `tripIsFree`: the company's own FAQ or texts name a charge or a condition («200 ming so'mdan bepul») → not said; the AI gives
  the company's words exactly. On-site: the washer's
  visit is free too, it is inside the service price (owner, 2026-12-26) — `freeVisit`, `visitIsFree`, same exception.

## Rejected
- Only ranges («12 000 – 40 000») for everybody — shown in the mockup, the owner asked for types.
- A stricter prompt instead of server code: the model skipped items even when told to list all.
