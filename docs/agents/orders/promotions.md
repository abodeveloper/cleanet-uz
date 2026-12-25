# Promotions: promo code and channel bonus

Applies to: `backend/src/modules/promotions/**`, `backend/src/common/utils/order-pricing.util.ts` (`computeOrderTotals`, `orderPayBase`)
Guard specs: `backend/src/common/utils/order-promo-pricing.spec.ts`, `backend/src/modules/promotions/promotion-rules.spec.ts`, `backend/src/modules/promotions/promotions.int.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («Aksiya»), `backend/src/modules/telegram-bot/order-flow-panel.spec.ts`
Last verified: 2026-12-24

UI term «Aksiya» = a `Promotion`. Phase 1 of the promo/bonus plan (owner, 2026-12-02):
1) promo code + channel bonus, 2) referral, 3) cashback/points. Phase 1 is a DISCOUNT
only: the order total drops, no cash ledger row, the cash model is untouched. Phase 3
(the bonus balance, [bonus.md](bonus.md)) deliberately stays the same way: a spent
bonus lowers the order total and never enters the cash model (owner, 2026-12-03).

## Owner decisions (2026-12-02)

1. **Manual discount and promo do NOT stack — the larger applies.** One place:
   `computeOrderTotals`. The winner is re-decided on every recalculation (it can flip
   once items are measured); a tie keeps the manual discount. Rejected: adding both —
   an operator could type a code on top of a negotiated discount.
   When the order counts extra works separately, a percent (manual or promo) is taken from washing only
   (`discountBaseOf`, 2026-12-11 — `docs/agents/workshop/extra-works.md`).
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
- `order_promotions` — the order's promotion CANDIDATES: at most one `code` row plus
  channel-bonus rows, one row per promotion (`UQ_order_promotions_order_promotion`;
  `attachByCode` refuses a second code). `recalculateOrderTotal` picks the candidate with
  the biggest deduction (`pickPromoCandidate`, decision 5) and then compares it with the
  manual discount (`computeOrderTotals`). Before measuring nobody knows which is larger,
  so both rows are kept. Rejected: choosing at link time, because the outcome flips with
  the measured subtotal. `wins` (`markPromoWinner`) is true for every row on an unmeasured
  order and, once measured, only for the row that actually gave the discount.
  No status column: «used» and «freed» come from the ORDER status — a cancelled order
  does not count toward limits (`PromotionsService.usage`), and neither does a COMPLETED
order's losing candidate (`wins = false`), so the customer's code is not burned by a
bonus that won. Rejected: hooking a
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

- A typed code may also be a customer's PERSONAL code (`customer_gifts.code`, 2026-12-24): same
  field, same endpoints, rules in [bonus.md](bonus.md). A promotion cannot take such a code.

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
- **The operator checks the code BEFORE saving** (owner, 2026-12-25: «buyurtma yaratishni bosgandan keyingina
  tekshiradi, bu xato»): `POST /follow-ups/check-promo` → `OrdersService.checkPromo` → `checkCodeForCustomer` with
  `forStaff` (staff hear `other_customer`, a customer hears «topilmadi»). It reserves nothing, so saving checks again;
  `handleOperatorCall` does it before a new customer is created, otherwise the retry met «raqam band». Rejected at
  save → the page offers «Kodsiz saqlash». The screen reads the reason with `promoRejectionOf` from `error.body`.
- Each row and the form say the promotion in words (`promotionRewardText`); the form's
  summary sentence sits in a sticky bottom bar next to «Saqlash».
- «Yangi aksiya» opens READY-MADE cards first (`promotionTemplates`, `PromotionTemplatePicker`;
  owner 2026-12-02: «har doim hammasini kiritish kerakmi?»). A card prefills the form with
  numbers; the owner only adjusts them. Frontend only — every card is one of the existing
  kinds, no table or migration. Rejected: a separate «Shablonlar» section the owner manages
  (SMS has one only because Eskiz moderates texts) and a «sign-up bonus» without an order
  (a points balance — phase 3).
- The form shows «Mijoz buni qanday ko'radi» (`PromotionPreview`) using the REAL customer
  strings (Kabinet `customerApp.*` keys, the bot's «Birinchi buyurtma uchun:» fact and referral invite). «Bonus» there would mean the balance. After
  a code promotion is created, the «Mijozlar kodni qayerdan biladi?» card opens (see «After
  creation» below). A code nobody knows does nothing. The «Hisob» card shows the promo line and, when it gives 0,
  why (`notAppliedReason`: manual bigger / under minimum / not measured). A winning promo
  marks the manual discount lines «qo'llanmadi».
- Once used, code and reward fields are LOCKED (`LOCKED_AFTER_USE`): attached open orders
  read the rule live, so a change would rewrite a promise retroactively. The referrer's reward
  and its days are locked too (2026-12-24: 30 000 was promised, 5 000 paid after an edit).
  The form uses `stats.attached`, like the server. Name, dates, limits
  and pausing stay open. Rejected: snapshotting the rule into `order_promotions` — more
  columns for a case the lock already prevents.
- Changes are logged as `ORDER_UPDATED` with a `promoCode` diff (no new activity enum).

## List page (coupon cards, owner picked variant A 2026-12-24)

Replaces the 2026-12-03 row list. The owner asked for a nicer page and a check of the
mechanism. `PromotionsPage`, top to bottom:
- One card of `FactColumn`s: orders this month (new customers), discount given (revenue only
  when the server sends it). The bonus column moved to its own page on 2026-12-24
  ([bonus.md](bonus.md)); the menu item is now «Aksiya va bonus» with both pages inside.
- «Ishlayotgan va rejadagi»: a coupon card per promotion (`PromotionCard`): name and code,
  the discount in large type, its conditions, dates, this month's result, the limit bar.
  `sortLivePromotions`: the ones that need work first, not started last.
- The warning is the card's last line with ONE button (`promotionWarning`): ends within
  `ENDING_SOON_DAYS`, `LIMIT_NEAR_SHARE` of the limit used, a CODE unused for `UNUSED_DAYS`
  (the date is `PromotionStats.lastUsedAt`; bonus and referral are shown to the customer, so
  they are never «unused»). Unused opens the promotion page, where `PromotionDelivery` is on
  top. Rejected: the separate «E'tibor bering» list, where one promotion appeared twice.
- «Tugagan va to'xtatilgan» (`EndedPromotions`): a table with lifetime totals, always open. In
  the old collapsed group a promotion that ran out of its limit disappeared.
- One period per promotion: this month while it runs, lifetime when finished. Rejected
  (2026-12-03): both side by side, which read as a contradiction.
- A failed request shows `LoadFailed`, never the «open your first promotion» screen or an
  empty edit form (saving that form would overwrite the promotion).
- Rejected variants: a table with columns (warnings stay apart) and two groups by how the
  promotion works (no room for the discount given). A code is set in the site font, never
  `font-mono` (owner, 2026-12-24: «menga yoqmadi»). Color carries meaning only (`KIND_LOOK`,
  `STATUS_PILL`); tinted rows and side stripes were called «bachkana» (2026-10-27).

## Promotion page (part 2, owner approved the mockup 2026-12-03)

`PromotionPage` answers «is this promotion paying off?». From top to bottom:
- The header shows the kind tile, code, status pill and the reward in words. «To'xtatish» or
  «Qayta yoqish» is a single click (`useTogglePromotion`), and «O'zgartirish» opens the form.
  Colors come from `KIND_LOOK` and `STATUS_PILL`, the same as on the list.
- «Natija» has a period switch (`PROMOTION_REPORT_PERIODS`, which includes `all` = since it
  opened; a finished promotion opens on it). It leads with a sentence, then the colored numbers. «Har 100 so'm chegirmaga X
  tushum» divides revenue by `discountCompleted`: both come from completed orders only. It is a ratio, not a
  cause.
- «Mijozlar qayerdan keldi» has rows only where they can happen: SMS and «told staff» for
  CODE promotions, bot and Kabinet for all kinds, «opened by staff» for referral. A losing
  candidate counts as one line (`lost`), an order under the minimum as another (`belowMin`).
- A referrer spending a reward is NOT an order the promotion brought (2026-12-24): it is
  left out of orders, new customers and revenue and shown as `rewards`; its discount stays
  in the cost.
- «Muddat va limit» shows days left (amber within 7 days), limit used and «Uzaytirish».
- «Buyurtmalar» (`GET /promotions/:id/orders`, `PromotionsAdminService.orders`) lists only the
  orders where the promotion WON (same rule as the report), newest first, capped at
  `PROMOTION_ORDERS_LIMIT`. Rejected: grey rows for losing candidates, because they distract
  from what the promotion actually brought.

## Creation form (part 3, owner approved the mockup 2026-12-03)

`PromotionFormPage`, in order:
1. «Nomi va kodi»: the name is visible and required. The code says as it is typed whether it
   is free or taken, and by which promotion. A taken code gets two readable suggestions
   (`codeSuggestions`: QISH20 → QISH2026; when the number is the discount itself no other
   percent is offered, since 2026-12-24 — SALOM20 on a 15% promotion promises 20%). A code
   whose number differs from the percent gets a warning (`codePercentMismatch`). For a bonus this step picks the channel,
   and for a referral it sets the referrer's reward. Rejected: silently adding «-2»
   (QISH20-2), which is awkward to say and to type in SMS.
2. «Mijoz nima oladi»: first percent or amount, then only that type's quick buttons. A percent
   gets «Bitta buyurtmaga ko'pi bilan». Rejected: eight mixed amount and percent buttons.
3. «Muddat va cheklovlar»: always open. Total limit, per-customer limit (code only), minimum
   order and «Faqat yangi mijozlarga». «1 oy» is a calendar month. Rejected: hiding the name and limits under «Qo'shimcha shartlar».
4. «Mijoz qanday ko'radi»: the customer tiles take the kind color, the staff tile stays grey.
- A step number turns into a green ✓ when the step is filled, and the current one is blue.
- The sticky bar shows the summary and «Eng ko'p xarajat» (`promotionMaxSpend` = limit × the
  most per order, plus the referrer reward). Without a limit or cap it says «chegarasiz».
- A ready-made card says when the same promotion is already running. First-order and referral
  cards then open it (a second first-order one silently replaces the first); a code card still
  opens the form. Locked fields are grey with a lock (2026-12-24).
- Saving goes to the promotion page. Editing comes back to it too.

## After creation (part 4, owner approved the mockup 2026-12-03)

`PromotionDelivery` («Mijozlar kodni qayerdan biladi?») appears for CODE promotions in two
places: right after creation (`CreatedCard`), and at the top of the promotion page while the
promotion is running. Bonus and referral do not need it, because the customer sees them in
the bot and Kabinet. Each route has a state and one button:
- SMS (`smsDelivery`) has these states: none → «Matn yozish» (the text dialog opens with
  `?newText=` already holding the code and reward), review, ready → «Yuborish», rejected,
  scheduled, and sent (date, number of people). The SMS text replaces «‘» and the
  non-breaking space with plain characters.
- Announcement (`announcementDelivery`) has these states: none → «E'lon yaratish» (the form
  opens with `?title=&body=`), draft, and live in Kabinet.
- Staff is always ✓. The «Instagram, Telegram kanal, varaqa» row has a sentence and
  «Nusxalash».
- An SMS or an announcement is linked to a promotion by the CODE IN ITS TEXT (`codeInText`,
  the same rule as the server's `promoCodeInText`). Rejected: a separate «promotion» field on
  an announcement, which would be a second linking rule that could contradict the text.
- The announcement form also gets the promotion's last day (`&until=`), and a stopped promotion hides
  its announcement (`stoppedPromoCheck`, see the cabinet doc).
- SMS follows `canSendPromoSms`, announcements are owner-only. Without the right nothing is
  requested and the row says «rahbar yuboradi».
- A new-customers-only code opens both forms with `audience=prospects`. The shared text
  (`usePromoShareText`) states the conditions, and the announcement title is the discount, not
  the promotion name (the form says the customer does not see it).
- The «Faol» switch was removed from the form. Pausing is the one button on the promotion page
  (owner: two places for one action confuse).

## Bot and Kabinet (PR 3, 2026-12-02)

- A bot/Kabinet request becomes an order later (`convertForOrder`), so the code is stored
  on the request (`customer_order_requests.promo_code`) and applied on link:
  `SalesFollowUpConversionHandler` calls `OrdersService.applyRequestPromotions` after
  `convertForOrder` and BEFORE `notifyOrderOpened`, so the «buyurtma ochildi» message
  already shows the discount. The outbox has no tenant context; `applyRequestPromotions`
  opens one itself, because the activity log needs it and a throw would stall the queue.
  A code that became invalid between sending and linking is logged as `promoRejected`
  and the order still opens.
- The code is checked BEFORE the request is created (`checkCodeForCustomer`): a request
  with a bad code is not sent (`reason: 'promo'`). Rejected: accepting it silently,
  because the customer would expect a discount that never comes.
- Bot: no new mandatory step, since every extra question loses orders. The «So'rovni
  tekshiring» card has a «🎟 Promokod kiritish» button (`ord:p` → `FLOW.ORDER_PROMO`).
  The code is checked as soon as it is typed, and an error stays on the same panel with
  «Kodsiz davom etish». The card shows the expected channel bonus (`channelBonusFor`) and,
  when both apply, «foydalirog'i qo'llanadi».
- Kabinet: the bonus banner sits at the top of «Buyurtma berish»
  (`GET /customer-app/promo/bonus`) and a collapsed «Promokodingiz bormi?» link opens a
  code field with «Tekshirish» (`POST /customer-app/promo/check`, throttled against code
  guessing). Not offered to guests or in request edit.
- «First bot/Kabinet order» = the customer has no earlier converted request through the
  promotion's channels whose order is not cancelled (`findChannelBonus`). An AI chat
  request (`via = 'ai'`) counts as the bot. A plain operator call without a request
  gets no channel bonus.
- The staff «Hisob» card lists every candidate: the losing one shows `other_bigger`, and
  each one can be removed on its own (`DELETE /orders/:id/promo?promotionId=`).

## Report and SMS link (PR 4, 2026-12-02)

- «Aksiyalar nima berdi?» (`GET /promotions/report?period=`, `PromotionsAdminService.report`,
  periods `PROMOTION_REPORT_PERIODS`). The list page reads only `thisMonth` (see «List page»
  below); the period switch and per-source numbers move to the promotion's own page. The period is the day the ORDER was opened.
  Staff gifts share the table (`promotion_id` is NULL) and are excluded. Only the applied
  candidate (`wins`) counts: orders, new customers (the customer's first
  non-cancelled order), discount, revenue (completed orders only, because an unmeasured
  total is not final), sources (staff / bot / Kabinet / «SMS'dan keyin»), and `lost` (another
  discount was larger).
- **Revenue only for owner and manager**: the server sends `revenue: null` to other roles.
  Same rule as «Natijalar». Rejected: showing it to everyone with `PROMOTIONS_MANAGE`,
  because the operator may hold that right and company revenue is not theirs to see.
- The lifetime row numbers (`statsFor`) count only `wins` rows too. Before this a losing
  candidate counted as an order and added the winner's discount a second time. `used`
  (the limit status) follows `PromotionsService.usage`; `attached` (any link) drives
  `LOCKED_AFTER_USE`.
- SMS link: a promo SMS campaign gets `promotion_id` when it is created, from the code in its
  fixed text (`promoCodeInText`). There is no form field. The «Matn» step and the
  campaign page say so. «SMS'dan keyin» means the customer got the SMS
  (`PROMO_SMS_SENT_STATUSES`) and then used the code within `PROMO_SMS_ATTRIBUTION_DAYS`
  (`PROMO_SMS_ATTRIBUTION_SQL`). The screens never say «SMS brought», because sequence is
  not cause.
- **Personal one-per-customer SMS codes: NOT built** (owner, 2026-12-02). A promo SMS text is
  full and fixed (`sms/promo-and-balance.md`). A variable part would need manual submission
  with a note in my.eskiz.uz for every company. A shared code in the fixed text plus the
  link above covers the need.

## Referral — «Do'st tavsiyasi» (phase 2, PR A, 2026-12-02)

Owner decisions (2026-12-02), recorded after a mockup was approved:
1. **Both sides are rewarded.** The friend gets a first-order discount (the promotion's own
   reward). The referrer gets a fixed amount on their next order
   (`promotions.referrer_reward_amount`, valid `referrer_valid_days`, default 90).
2. **The referrer is rewarded only when the friend's first order COMPLETES**, so fake
   numbers cannot farm rewards.
3. **The reward is a next-order discount**, not a points balance. The cash model stays
   untouched; points are phase 3.
4. **Link only** (`/start r_<code>`, `referralCodeFromStart`). The operator does NOT mark
   «who referred». Rejected for now: an operator could write a bonus for a friend. Revisit
   only if customers complain that phoned-in friends were not counted. Kabinet says so up
   front.

How it works (`referral-rule.ts`, DI-free):
- `kind = 'referral'`. Only ONE active at a time (`assertOneReferral`): the customer is
  promised one «you get X, your friend gets Y». An ended one does not block a new one.
- The total limit counts FRIENDS only and lives in `activeReferralProgram` (2026-12-24, before
  that it was ignored), so the bot, the Kabinet and the order agree. An earned reward still
  works and stays visible in the Kabinet after the limit. Rejected: checking only at the
  order, since the bot would keep promising.
- The customer's link code is `customers.referral_code`, created on first request
  (`referralCodeFor`). The phone number is never put in the link.
- `recordReferralVisit`: the first link a chat opens wins (`UQ_referrals_friend_chat`).
  No invite for the referrer's own chat or for someone who already has orders. The bot
  tells the friend only the referrer's FIRST name (`firstName`).
- `applyReferralToOrder`, from `applyRequestPromotions` on every created order. It attaches
  the friend row when this is the customer's first non-cancelled order, and the referrer
  row (`fixedAmount`) when an unused, unexpired reward exists
  (`availableReferrerReward`). Both are ordinary candidates: no stacking, the larger wins.
  The rows are marked by `order_promotions.referral_id` / `referral_role`.
- Reward = the `referrals` row itself (`status = 'rewarded'`, amount, `expires_at`).
  «Used» is derived like `usage`: a cancelled order or a losing candidate on a completed
  order gives the reward back. There is no separate grants table.
- `ReferralRewardsService.sweep` (cron, every 5 min) moves `ordered` → `rewarded` once the
  friend's order is completed, and sends the referrer a message (topic `customer_status`;
  without Telegram it still lands in Kabinet «Xabarlar»). If the friend's order is
  cancelled, deleted or its friend row is removed, it goes back to `visited`. Merging two
  customer cards moves referrals and the link code (`CustomersService.merge`). Rejected: a hook in every completion path, because there are
  many and one forgotten path would never reward. The sweep is idempotent through
  conditional `UPDATE … WHERE status = 'ordered'`.

Kabinet (`ReferralSection`, endpoint `CustomerAppService.referral`): the home card «Do'stingizni
taklif qiling» opens a sheet with the three steps, the link-only rule stated up front, the
«Havolani yuborish» share button (`t.me/share`, link `?start=r_<code>`) and the invited list
(`referrerSummary`: first names of friends who ordered, a count of those who only opened the
bot). An unused reward shows as its own card «Sizda X chegirma bor». Own card only: on a
family member's card the referral would credit that person without their knowing. With no
active programme, a guest or no bot — the old plain share card, which promises no reward.
If `/referral` fails, the plain share card shows too: the block must not vanish silently.

Friend side in the Kabinet (2026-12-03). The bot's invite («X sizni taklif qildi 🎁») goes
to the chat only, often before a customer card exists, and the feed is keyed by card. So the
Kabinet finds the pending invite itself (`pendingFriendInvite`, endpoint
`CustomerAppService.promoBonus` → `friend`). It matches by customer OR chat, the same way as
`applyReferralToOrder`, so the discount shown is the one applied. It shows as
`FriendGiftBanner` on home (after the tiles) and at the top of «Buyurtma berish». It also
goes into «Xabarlar» once, keyed `referral:<id>:invited`, written on the first read: Kabinet
GETs already write, e.g. `referralCodeFor`. Rejected: a hook on the bot's «contact linked»
step, which misses customers who log in to the Kabinet with an SMS code. It is not shown
on a family member's card.

Still bot-only: a referral is recorded only through `/start r_<code>` (`friend_chat_id`).
A separate customer mobile app would first need the referral keyed by customer, plus an
«invite code» entry.

## Not built yet

- Customer-facing discount lines (`customerDiscountLines` — receipt, bot, Kabinet): a
  winning promo is ONE plain «Chegirma» line (plus a later waiver); the unapplied manual
  discount is not printed, so the lines still add up. Pre-measure «agreed terms» rows do
  not mention a promo yet.
