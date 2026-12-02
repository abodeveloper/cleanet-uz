# Promotions: promo code and channel bonus

Applies to: `backend/src/modules/promotions/**`, `backend/src/common/utils/order-pricing.util.ts` (`computeOrderTotals`, `orderPayBase`)
Guard specs: `backend/src/common/utils/order-promo-pricing.spec.ts`, `backend/src/modules/promotions/promotion-rules.spec.ts`, `backend/src/modules/promotions/promotions.int.spec.ts`
Last verified: 2026-12-02

UI term «Aksiya» = a `Promotion`. Phase 1 of the promo/bonus plan (owner, 2026-12-02):
1) promo code + channel bonus, 2) referral, 3) cashback/points. Phase 1 is a DISCOUNT
only: the order total drops, no cash ledger row, the cash model is untouched. Only
phase 3 (a points balance) touches money — read `money/cash-model.md` then.

## Owner decisions (2026-12-02)

1. **Manual discount and promo do NOT stack — the larger applies.** One place:
   `computeOrderTotals`. The winner is re-decided on every recalculation (it can flip
   once items are measured); a tie keeps the manual discount. Rejected: adding both —
   an operator could type a code on top of a negotiated discount.
2. **Staff percent is computed BEFORE the promo.** The company pays for marketing,
   not the driver/operator. Pay sites read `orderPayBase` (= `orders.pre_promo_total`,
   the total with the manual discount only). Rejected: `totalAmount + promo` — when a
   promo beats a manual discount that would still move pay. `orderContext().orderTotal`
   stays `totalAmount` (it is the order's money, not the pay base).
3. **Channel bonus — only the customer's FIRST bot/Kabinet order.** Otherwise regular
   customers get a permanent discount for using the bot.
4. **A promo is reserved when attached, used when the order completes.**
5. **Promo code and channel bonus do NOT stack either — the larger applies** (owner,
   2026-12-02, after comparing Shopify, WooCommerce, Uber Eats, Yandex Eda: stacking is
   an opt-in there, and «first order» offers usually forbid it). Both target the same
   new customer, so stacking would double the discount on the cheapest-won order. The
   bot/Kabinet says which one was applied («foydalirog'i qo'llanadi»). Rejected: stacking;
   a per-promotion «combines with others» flag — possible later, not needed now.

## Model

- `promotions` — one row per promotion; `kind` = `code` | `channel`
  (`PROMOTION_KINDS`). Varchar, not a Postgres enum. The code is stored UPPERCASE
  (`normalizePromoCode`), so the plain unique index is case-insensitive.
- `order_promotions` — at most ONE per order (`UQ_order_promotions_order`).
  No status column: «used» and «freed» come from the ORDER status — a cancelled order
  does not count toward limits (`PromotionsService.usage`). Rejected: hooking a
  «release» into every cancel path — there are many and one forgotten path would hold
  a limit forever. Only removing a promo from an order writes `removed_at`.
- `orders.promo_discount_amount` — the promo amount actually applied (0 when the manual
  discount won or the minimum was not met). `orders.pre_promo_total` — the pay base;
  empty on old orders (`orderPayBase` falls back to `totalAmount`).
- A promotion attached to an order stays on it even after it expires or is switched
  off: the customer was promised it. Dates and limits are checked only when attaching
  (`checkPromotionEligible`).
- The minimum order amount is checked on the FINAL (measured) subtotal — carpets are
  measured in the workshop.

## Limits and races

The total limit cannot be a unique index. `attachByCode` locks the promotion row
(`FOR UPDATE`), then counts. Order-split children (`split_from_order_id`) never count
toward limits or toward «new customer».

## Order split

`freezePromoForSplit` (called from `splitItemsIntoSubOrder`) divides the applied promo
amount by the same ratio as a fixed manual discount and freezes both halves
(`fixed_amount`). Re-applying the rule would give the «max discount» twice and fail the
minimum on each half.

## Screens and permission (PR 2, 2026-12-02)

- «Aksiyalar» (`/promotions`, `PromotionsPage`, `PromotionFormPage`) — configurable action
  `PROMOTIONS_MANAGE` (default owner only; assignable to operator in «Kim nima qiladi» and
  to the manager as its own «Menejer huquqlari» switch). All four wirings: endpoint
  (`promotions.controller.ts`), menu/route (`canManagePromotions`), AI knowledge base. No
  notification uses this action, so there is no recipients wiring. Rejected: owner-only
  like «SMS xabarnoma» — in many companies the operator runs promotions.
- Adding a code to an order is NOT this right: it is the order-edit right
  (`POST/DELETE /orders/:id/promo`, `@ManagerGate(MANAGER_ORDERS)`). Order creation takes
  `promoCode` (also through the operator-call form); a rejected code fails the WHOLE
  creation with `code: 'promo_rejected'` and a `reason` — the order is not opened with a
  silently dropped discount.
- Each row and the form say the promotion in words (`promotionRewardText`); the form ends
  with one summary sentence. The «Hisob» card shows the promo line and, when it gives 0,
  why (`notAppliedReason`: manual bigger / under minimum / not measured). A winning promo
  marks the manual discount lines «qo'llanmadi».
- Once used, code and reward fields are LOCKED (`LOCKED_AFTER_USE`): attached open orders
  read the rule live, so a change would rewrite a promise retroactively. Name, dates, limits
  and pausing stay open. Rejected: snapshotting the rule into `order_promotions` — more
  columns for a case the lock already prevents.
- Changes are logged as `ORDER_UPDATED` with a `promoCode` diff (no new activity enum).
- The «Bot yoki ilova orqali» kind is shown but disabled in the new form until PR 3 —
  nothing applies it yet.

## Not built yet (next PRs)

- Bot/Kabinet: code entry, channel bonus. A bot/Kabinet request becomes an order later
  via `convertForOrder`, so the bonus is promised on the request and applied on link.
  Code vs channel bonus: the larger wins (decision 5) — still one `order_promotions` row.
- Customer-facing discount lines (`customerDiscountLines` — receipt, bot, Kabinet): a
  winning promo is ONE plain «Chegirma» line (plus a later waiver); the unapplied manual
  discount is not printed, so the lines still add up. Pre-measure «agreed terms» rows do
  not mention a promo yet — PR 3.
