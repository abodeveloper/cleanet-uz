# Customer bonus: balance, cashback, gifts

Applies to: `backend/src/modules/bonus/**`, `backend/src/common/settings/bonus-program.ts`, `frontend/src/modules/bonus/**`, `frontend/src/pages/promotions/BonusProgramPage.tsx`, `frontend/src/pages/customer-app/bonus.tsx`
Guard specs: `backend/src/modules/bonus/bonus-rules.spec.ts`, `backend/src/modules/bonus/bonus.int.spec.ts`
Last verified: 2026-12-03

UI terms: «Bonus» = a customer's so'm balance (`BonusLot` rows); «Bonus dasturi» =
the company setting `companies.bonus_program` (`BonusProgram`). Phase 3 of the
promo plan in [promotions.md](promotions.md). Owner approved the mockup 2026-12-03.

## Owner decisions (2026-12-03)

- **Two things, named the way customers name them.** «Bonus» (a so'm balance) and
  «Promokod» (a one-off offer). Rejected: one word «Chegirmalarim» for both — the
  owner said customers think in promo codes and bonuses, like every delivery app.
- **A bonus does NOT touch the cash model.** Spending a bonus LOWERS THE ORDER TOTAL
  (like a promotion); only real money is written to the ledger. Rejected: bonus as a
  payment method / cash place — it would enter the drawer, day close and rule 0 of
  [cash-model.md](../money/cash-model.md). Customer still pays by Click in the
  Kabinet or to the driver at the door; the driver only sees the amount to collect.
- **Staff pay is unchanged by a bonus**: the percent base stays `prePromoTotal`
  (`orderPayBase`); the company carries the bonus, same as promotions.
- **Limits against a pile-up of promises** (carpets are washed 1–2 times a year):
  pay-with-bonus cap `maxPayPercent` (default 30), lifetime `validMonths`
  (default 12), cashback only on the part paid with money (`total_amount` is already
  after promo and bonus). The owner sees the outstanding sum («Mijozlardagi bonus»,
  `BonusService.summary`).
- **Applied automatically**, the customer can switch it off for one order in the
  Kabinet (`orders.bonus_opt_out`). Rejected: the customer opts in each time — the
  driver at the door would have to ask.
- **Kabinet gift goes to the first Kabinet open** after the program is on, old
  customers included, once (`dedupe_key = 'kabinet'`).
- **Birthday is entered by the customer, once, and cannot be changed**; the gift
  needs the date set at least 30 days earlier (`BonusSweepService`). Otherwise it
  becomes a monthly gift.
- Only the owner changes the program and grants a bonus by hand (`@Roles` on
  `BonusController`): a bonus equals company money.

## Model

- A grant is a LOT (`bonus_lots`): amount, `remaining`, `expires_at`. Balance =
  live lots (`bonusBalance`). Spending takes the soonest-expiring lot first
  (`takeFromLots`). An expired lot's remainder simply burns — no extra row.
- One-off grants carry `dedupe_key` (`kabinet`, `birthday:<year>`,
  `cashback:<orderId>`) with a unique index: every job is idempotent.
- An order holds bonus through `bonus_redemptions` (order × lot × amount).
  `settleOrderBonus` runs inside `recalculateOrderTotal`: it RELEASES what the order
  held, then takes again for the new total (`redeemableBonus`: available, cap, and
  never more than the unpaid part — no refund can appear). `total_amount` is after
  the bonus; `orders.bonus_amount` shows it.
- A COMPLETED order's bonus is frozen (an expiring lot must not create a debt after
  closing). A cancelled order gives it back: `OrdersService` cancel path calls
  `releaseOrderBonus`; `BonusSweepService` catches every other cancel path.
- Customer-facing receipts show a «Bonusdan» line (`customerDiscountLines`, kind
  `bonus`).
- Cashback starts only for orders completed after `enabledAt` (set when the owner
  switches the program on) — switching on must not rain cashback on old orders.
- Family viewers (someone following another person's card) neither see nor spend
  that card's bonus.

## Not yet (follow-up)

- Personal promo codes («faqat siz uchun») and the promo list in the Kabinet.
- Moving the referral reward from a discount promotion to a bonus lot.
- Bot / push message when a bonus arrives.
