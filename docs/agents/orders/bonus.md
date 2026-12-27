# Customer bonus: balance, cashback, gifts

Applies to: `backend/src/modules/bonus/**`, `backend/src/common/settings/bonus-program.ts`, `backend/src/entities/customer-gift.entity.ts`, `frontend/src/modules/bonus/**`, `frontend/src/pages/promotions/BonusPage.tsx`, `frontend/src/pages/promotions/BonusRulesPage.tsx`, `frontend/src/pages/customer-app/bonus.tsx`, `frontend/src/components/customers/CustomerGiftsCard.tsx`, `frontend/src/components/bonus/GiveGiftDialog.tsx`, `frontend/src/components/customers/CustomerQrScanButton.tsx`
Guard specs: `backend/src/modules/bonus/bonus-rules.spec.ts`, `backend/src/modules/bonus/gift-rules.spec.ts`, `backend/src/modules/bonus/gift-code.spec.ts`, `backend/src/modules/bonus/bonus.int.spec.ts`, `backend/src/modules/bonus/customer-gifts.int.spec.ts`, `backend/src/modules/bonus/customer-qr.spec.ts`
Last verified: 2026-12-27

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
  (default 12), cashback only on money actually paid (`paid_amount`, capped by
  `total_amount` minus the waiver). The owner sees the outstanding sum («Mijozlardagi bonus»,
  `BonusService.summary`).
- **Applied automatically**, the customer can switch it off for one order in the
  Kabinet (`orders.bonus_opt_out`). Rejected: the customer opts in each time — the
  driver at the door would have to ask.
- **A new bonus reaches open orders at once** (owner 2026-12-04). Every grant
  (`BonusService.grant`, cashback and birthday in `BonusSweepService`) runs
  `applyBonusToOpenOrders`: each not-closed order of the customer, oldest first,
  except `bonus_opt_out`, gets the bonus with the `setOrderBonusUse` formula (no full
  recalculation). The case: a phone order is measured, then the customer opens the
  Kabinet at handover — before this the gift waited for a recalculation that never
  came, and the driver collected the full sum. Rejected: the driver scans the
  customer's QR to «pay» with the bonus — that makes the bonus a payment and puts it
  in the cash model (decision above).
- **Kabinet gift goes to the first Kabinet open** after the program is on, old
  customers included, once (`dedupe_key = 'kabinet'`). Its name everywhere is «Ro'yxatdan
  o'tganingiz uchun» (owner 2026-12-27), and the customer gets a message at once, bot and
  Kabinet «Xabarlar» (`CustomerGiftsService.giveKabinetGift`). Rejected: «Kabinetga
  kirganingiz uchun» — customers did not see what they had done to earn it; a silent grant —
  the owner saw 20 000 so'm with no explanation. Customers who got it silently before this
  date are not messaged afterwards.
- **Birthday is entered by the customer, once, and cannot be changed**; the gift
  needs the date set at least 30 days earlier (`BonusSweepService`). Otherwise it
  becomes a monthly gift. The Kabinet says so next to the field (2026-12-27): before, a
  customer who typed a near date was promised a gift that did not come.
- Only the owner changes the program and grants a bonus by hand (`@Roles` on
  `BonusController`): a bonus equals company money.

## Staff page (owner picked variant A «Katta balans», 2026-12-24)

The owner could not find the bonus page (it opened from a small button inside «Aksiyalar»),
so the menu got an expandable «Aksiya va bonus» with two pages, like «SMS».
- `BonusPage` (`/promotions/bonus`), top to bottom: the outstanding sum with what expires in
  `BONUS_EXPIRING_DAYS`; this month (given by source, used, burned); the rules in one line;
  who holds how much (`BonusListsService.customers`); gifts staff gave
  (`BonusListsService.gifts`), which before could be seen only one customer at a time.
- «Used» counts orders completed this month AND orders still open: an open order has already
  taken the bonus out of the balance (`BonusService.summary`).
- Settings live on their own page, `BonusRulesPage` (`/promotions/bonus/rules`, owner only),
  opened by «O'zgartirish» in the rules card.
- One icon and color per bonus source and rule everywhere (`BONUS_LOOK`; owner 2026-12-24:
  «icon bilan boyit»). Color stays inside the icon tile, rows are never tinted.
- Everything reads with `PROMOTIONS_MANAGE`. A gift's state is one rule for this page and the
  customer card (`giftStatus`).
- Rejected: a card per rule (very long on a phone) and tabs (settings and gifts out of sight).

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
- **Cashback follows the money** (2026-12-24; before that a debt order earned cashback
  too). `BonusSweepService` credits what is paid; when a debt is paid later it adds a lot
  for the difference only (`bonus_lots.base_amount` = the paid sum already credited; empty
  on old lots, which were credited in full and get nothing more). The «yakunlandi» card
  shows the same part (`cashbackPreview`). Rejected: nothing until the debt is closed —
  a customer who paid most of the order would see no cashback at all.
- **A refund takes its cashback back** (owner 2026-12-24, `cashback-reclaim.ts`). At once in
  `PaymentsService.refundPayment`; any other way the paid sum drops is caught by
  `BonusSweepService` (`ordersToReclaim`). Only the UNSPENT part: what already lowered another
  order's price stays (the price told does not go up). The untaken part keeps its
  `base_amount`, so paying again does not credit twice, and it is taken later if it comes back
  from a cancelled order. `amount` never changes: `bonus_lots.reclaimed` + `reclaimed_at`, spent
  = `amount − remaining − reclaimed`. The customer sees both rows and the refund message names
  the sum. Old lots (no `base_amount`) are touched only by a refund. Rejected: a negative lot —
  the balance could go below zero.
- Cashback starts only for orders completed after `cashbackSince`: the moment the program
  is on AND the percent is above 0. `enabledAt` was not enough — a program switched on with
  0% and given a percent months later rained cashback on every order in between.
- **The price told to the customer does not go up** (2026-12-24). Switching the program off
  leaves the bonus an open order already holds (it takes no new one); the page asks first.
  A lot is usable for an order opened before it expired, even if the carpet is measured
  later: the «bonus burns» notice promises exactly that (`settleOrderBonus`).
- A cancelled OR deleted order gives its bonus back (`OrdersService.remove`; the sweep also
  frees redemptions whose order no longer exists).
- **What a closed order gives back goes to the open one** (2026-12-24, found on a live walk). An
  operator opens a corrected order and THEN cancels or deletes the wrong one: the freed bonus
  runs `applyBonusToOpenOrders`, the freed automatic gift moves to the first unpaid order opened
  after it (`moveGiftToOpenOrder`). Before, both stayed for «next time» and the customer paid the
  full sum. A personal code does not move: the customer chooses its order.
- Family viewers (someone following another person's card) neither see nor spend
  that card's bonus.

## Staff gives a customer a gift (owner 2026-12-03)

The case the owner named: a customer is unhappy (late, a stain stayed, an item was
damaged) and staff soften it with something for the NEXT order. Mockup approved
(«quravering»).

- Two kinds (`CustomerGift.kind`): `discount` — a one-off percent or amount off the
  next order (or a personal promo code, below); `bonus` — so'm onto the balance
  (only when the program is on; the lot is a normal `manual` lot, the gift row is
  only the «who / why» trace — a lot note is shown to the customer, the internal
  reason is not).
- Limits (`giftInputError`): percent ≤ the program's `maxPayPercent` (one «how much
  may we forgive» number per company); amount 1 000–500 000 (a typo guard).
- The discount rides the PROMOTION path: `applyGiftToOrder` (from
  `applyRequestPromotions`, every new order) adds an `order_promotions` row with
  `gift_id` (`promotion_id` is NULL there). So it does not stack with a promo —
  the larger wins (`pickPromoCandidate`); bonus still applies on top; a split
  freezes its share like a promo; staff pay base stays pre-promo. Rejected: a
  separate order column — «larger wins» and split logic would live twice.
- **Term: 1, 3, 6 months, 1 year or no end date; 6 months is preset** (owner 2026-12-24:
  «nega muddatsiz yo'q?»). Carpets are washed 1–2 times a year, so the old 1–3 months
  burned before the next order. Calendar months (`giftExpiresAt`, mirrored by `giftUntil`
  in the web). No end date = `expires_at` NULL. Rejected as the preset: no end date —
  promises pile up and nothing brings the customer back.
- **Personal promo code** (owner 2026-12-24, picked from three): a `discount` with
  `customer_gifts.code`. It is NOT applied by itself: the customer types it on the order they
  choose (Kabinet, bot) or tells the operator. Works only for that customer, once.
  - One door: `PromotionsService.attachByCode` / `checkCodeForCustomer` look in `promotions`
    first, then `findGiftByCode`; rules in `giftCodeRejection`. A wrong customer sees
    «topilmadi», staff see `other_customer`.
  - The text is name + discount (`giftCodeCandidates`: DILNOZA20, DILNOZA20MING), shown in the
    dialog BEFORE giving and sent back, so the message carries the same code. Codes are unique
    across promotions and gifts (`takenCodes`, `assertCodeFree`).
  - One typed code per order; an automatic gift may sit next to it, the larger wins.
  - Kabinet shows the code with a copy button and offers it in the order form.
  - Rejected: a `promotions` row per customer (fills the promotions list and reports), a code
    anyone can use (leaks to strangers), random letters (hard to say on the phone).
- Two orders opened at the same moment cannot take one gift (`applyGiftToOrder` locks the
  customer's gifts), and items written right after opening do not break the attaching
  (`applyRequestPromotions` locks the order row; before, it failed and came a minute later).
- Reading a customer's gifts (`GET /bonus/customers/:id`) needs the same roles as the customer
  card: the internal reason and note are there.
- «Used» comes from order state (`GIFT_USED_SQL`, same rule as promo limits): a
  cancelled order, a removed row or a losing candidate gives the gift back. Staff
  removing it from an order keeps it for the next one. An unused discount can be
  revoked (`CustomerGiftsService.revoke`); a bonus cannot.
- Who: configurable action `CUSTOMER_GIFT` (default owner only; operator/manager by
  setting — the operator hears the complaint first). All four hookups: endpoint,
  `canGiveCustomerGift`, the AI knowledge base; recipients — the notice goes to the
  OWNER (`customer_gift_given`, topic «Sifat»), not to action holders, whenever
  someone else gives a gift. Rejected: owner-only `@Roles` (PR #81's manual grant
  — replaced by this).
- Customer message (`bonus-notices.ts`): bot + Kabinet «Xabarlar» (feed kind
  `gift`), also without Telegram. Tone only — «Noqulaylik uchun uzr» / «Rahmat» —
  the reason and the staff note are never sent. Staff can give silently
  (`notify: false`); the card shows where the message went (`notified`).
- Every «bonus arrived» message names the cap («summaning 30% igacha», `maxPayPercent`):
  20 000 so'm of bonus takes only 15 000 off a 50 000 so'm order.
- Bonus messages: sign-up bonus arrived (at once: the customer is in the Kabinet), birthday
  bonus arrived, and «bonus burns in 7 days» once per lot
  (`expiry_notified_at`), the last two only 9:00–20:59 Tashkent (`BonusSweepService`).
  Cashback has NO own message — one «Keshbek» line in the «buyurtma yakunlandi»
  card (`cashbackPreview`, same formula as the sweep).
- **One dialog, two doors** (owner 2026-12-24: «give a gift from the bonus page itself»).
  `GiveGiftDialog` opens from the customer card (customer known) and from `BonusPage`
  (`GiftCustomerPicker` first: it searches ALL customers, an unhappy one usually holds no
  bonus). The button needs `customer_gift`; the page itself only `promotions_manage`.
- The dialog opens with NO reason chosen. Rejected: a preset «Norozi bo'ldi» — a loyal
  customer would get an apology by accident.
- **The preview is the message** (`GiftPreview` mirrors `bonus-notices.ts`; change both). A
  bonus goes to open orders at once, so the view carries `openOrders`
  (`openOrderBonusRoom`), `bonusUntil` and `hasTelegram`; the notice names the order
  (`lotUses`). Before that it said «Balans: 0, keyingi buyurtmada ishlatiladi».
- Customer page «Sovg'alar» card: bonus balance, waiting discounts, and one history
  (bonus lots, spent bonus, closed gifts, promotions and referral rewards used).
- No SMS yet: a gift SMS must go the promo path (Eskiz bans «bonus», «sovg'a»,
  «chegirma» in service SMS — [eskiz-sms-rules.md](../eskiz-sms-rules.md)).

## Bonus QR and the Kabinet «Bonus» screen (owner 2026-12-03)

The owner asked for «a separate place for bonuses» and «a QR to show». Built:

- **Kabinet screen, inside Profil.** Profil → «Hisob» group has a «Bonus» row
  with the balance (`BonusRow`, only with the program on and not on a family
  card); it opens the `BonusScreen` (route `bonus`, back → Profil): balance,
  QR, waiting gifts, birthday, history. The home bonus card opens it too.
  A bottom-bar «Bonus» tab in place of «Xizmatlar» (~~`useTabs`~~) — built the
  same day and reverted by the owner 2026-12-03: it took «Xizmatlar» out of the
  bottom bar, and the bar is for the everyday sections. A sixth tab was also
  rejected — with the big centre button six slots get too narrow.
- **The QR is not on the page — a button opens it** («QR kodni ko'rsatish» on the
  screen's balance card, a square «QR» button on the home bonus card → `QrSheet`
  with a large code, the balance and a seconds countdown). Owner 2026-12-03,
  after an inline QR was built first: every loyalty app shows the code on tap.
- **QR identifies, it does not pay.** The bonus still applies to the order by
  itself (decision above). The QR lets reception find the customer without
  asking a phone number: staff header button `CustomerQrScanButton`, on phone joined with the label scanner (`useHeaderScans`) (camera or
  USB scanner, `CameraScanDialog` with `accept={isCustomerQr}`) → customer,
  bonus, waiting gift, open orders (`CustomerGiftsService.scan`, `GET
  /bonus/scan`, roles as in `CustomersController`). Rejected: «bonus only when
  the QR is shown» — a customer who forgets the phone would lose the bonus, and
  the driver at the door would need a second step.
- **The sheet says «Kelganingizda xodimga ko'rsating»** (owner 2026-12-27). Rejected:
  «Qabulxonada ko'rsating» — the owner found it a wrong word for the place; «haydovchiga
  ko'rsating» — drivers cannot scan it.
- **Rotating, signed code** (`customer-qr.ts`): HMAC over company + customer +
  minute, valid for the current and the previous minute. Rejected: a fixed card
  QR — a screenshot passed around would open someone else's card. Family viewers
  get no QR (`GET /customer-app/bonus/qr` refuses).
- The header button shows only with the program on (`bonusProgramEnabled` in
  `getBranding`).

## Not yet (follow-up)

- Driver scanning the QR at the door (not needed while the bonus applies by itself).

- «Sovg'a SMS'lari» group on the promo SMS path (consent, promo tariff) — next PR.
- A company whose customer bot was removed: a customer with an old chat id gets only the
  Kabinet row (`TelegramChannel` writes it since 2026-12-27), yet `hasTelegram` and
  `notified.telegram` say yes.
- Giving a gift from a quality complaint or a loss case page.
- Moving the referral reward from a discount promotion to a bonus lot.
