# Customer rating, complaints and the quality call

Applies to: `backend/src/modules/follow-ups/**`, `backend/src/modules/telegram-bot/customer-rating.service.ts`, `backend/src/common/outbox/outbox-consumer.ts`, `backend/src/common/settings/customer-bot.ts`, `frontend/src/components/quality/**`, `frontend/src/modules/quality-complaints/**`
Guard specs: `backend/src/modules/follow-ups/quality-bot-rating.spec.ts`, `backend/src/modules/follow-ups/quality-attribution-rules.spec.ts`, `backend/src/modules/follow-ups/quality-complaints.int.spec.ts`, `backend/src/modules/telegram-bot/rating-buttons.spec.ts`, `backend/src/modules/telegram-bot/customer-rating.int.spec.ts`, `backend/src/common/utils/business-time.util.spec.ts`, `frontend/src/modules/quality-complaints/quality-complaints.spec.ts`
Last verified: 2026-11-30

Read before touching ratings, «Baho va shikoyatlar», complaints, the quality call or
«Kimning ishiga». Terms: rating / complaint (glossary). Rationale:
[ADR 0007 — rating is one job](../../decisions/0007-customer-channels.md#rating-complaint-and-quality-call-are-one-job).

## Rating
- `orders.customer_rating` (+ comment) is set ONCE (update with an `IsNull` condition).
- The `CUSTOMER_RATED` event goes to the activity log. At ≤ `LOW_RATING_MAX` (3) a
  comment is asked and the event is written AFTER the comment (the owner must not
  have to connect a reason-less message and a separate comment). Router kind
  `customer_rating_low` (owner + manager, no watch level).
- Stars are under the customer message when the order closes (`meta.replyMarkup`,
  `ratingKeyboard`).
- Comment on EVERY rating: asked at 1–3; at 4–5 an optional «✍️ Izoh qoldirish»
  (`rcm:`) under «Rahmat». A comment on a high rating does NOT add a second «baholadi» entry.
- 1–3 stars with no comment and no «O'tkazish»: after 30 minutes the event is written
  without a comment (`CustomerRatingService.finalizeSilentLowRatings`, cron every
  10 minutes); a late comment adds no second «baholadi» (`isLogged` counts only events
  after THIS rating: `created_at >= customer_rated_at`).

## Rating buttons: LABELLED, one per row
- «Hammasi a'lo ⭐⭐⭐⭐⭐» … «Yoqmadi ⭐⭐», «Shikoyatim bor» (= 1), best on top
  (`ratingKeyboard`, `CUSTOMER_COPY.rateLabel`). No face emoji on purpose.
- Buttons depend on language: the message carries `replyMarkupRu`
  (`TelegramChannel.localized` picks by customer language).
- After a low rating: REASON buttons (`RATING_REASONS`: kech olib kelishdi, dog'/hid,
  shikastlangan, muomala, narx, boshqa — callback `rrs:`,
  `CustomerRatingService.setReason`, `orders.customer_rating_reason`, migration
  `1793570000000`) + «O'tkazish»; a typed comment is accepted too.
- The reason appears in the owner message («Sabab: …», `data.ratingReason` →
  `ratingReasons.*`), in «Baholar bo'yicha» and in the AI `lead_results`.

## Rating and the quality call are ONE job
- `CUSTOMER_RATED` also wakes the quality-call consumer
  (`QUALITY_FOLLOW_UP_TRIGGERS`, `QualityFollowUpHandler.applyBotRating`):
  4–5 stars — the call closes itself as «Rozi» (`operator_id` empty = rated in the bot;
  reports count it that way); 1–3 — the call stays and goes to the queue NOW
  (`scheduled_at` = now). Same if the call is created AFTER the rating (`fitToBotRating`).
- Visible in: order detail (customer card, web and mobile), customer page (average,
  count, last 5 with comments — `customers.findOne` → `ratings`), the quality call
  card and history («Botda baholadi»). Stars: `RatingStars`.
- **One 1–5 scale everywhere**: bot, operator call (`RatingScalePicker`,
  `customer_follow_ups.rating`; labels are the bot's: Hammasi a'lo … Qoniqarli …
  Shikoyatim bor); 1–3 means complaint. Results: «rozi» = 4–5, average, distribution;
  old «rozi / o'rtacha / norozi» calls count as 5 / 3 / 2.

## «Baho va shikoyatlar»: one page of WORK; a complaint is a JOB
- Menu item «Baho va shikoyatlar» («Sifat nazorati» until 2026-12-23) (`/follow-ups/quality`) with `QualityTabs`: call queue ·
  Shikoyatlar (`/follow-ups/complaints`, `ComplaintsPanel`) · Tarix
  (`/follow-ups/quality-history`, calls already made).
- The period report is «Hisobotlar → Baholar bo'yicha» (`/reports/ratings`, `QualityResultsPanel`),
  owner and manager only, also on the server: the operator used to see whose work drew complaints.
- The menu number: calls due; for the owner and manager plus open complaints, because they resolve them.
- **Complaint** — `quality_complaints` (`QualityComplaint`, migration `1793590000000`
  moved the last 30 days with original times), `QualityComplaintsService`,
  `/quality-complaints/*`. One OPEN complaint per order (partial unique index).
- Two sources, IDEMPOTENT: `openFromBot` (from `CUSTOMER_RATED`, `QualityFollowUpHandler`)
  and `openFromCall` («norozi» on a quality call); the second joins the same complaint.
- Notification: from the bot — the router's `customer_rating_low` (link to the
  complaint); a NEWLY opened complaint from a call — `quality_complaint` to owner and
  manager only (`supervisors`). 24 hours unresolved — one collected
  `quality_complaint_overdue` (`remindStale`).
- **Owner/manager assigns the responsible person** and the RESOLUTION: `rewash` ·
  `discount` (NO automatic money entry — the text says so) · `apology` · `unfounded`
  (comment required); reopen with a reason (`/quality-complaints` assign / resolve /
  reopen). The complaint lists the order's performers (`staffOf`: activity log +
  the driver who picked up / delivered).
- Quality call: its reason uses the SAME list as the bot (`RATING_REASONS`,
  `reason_category`); the bot's reason shows on the card; a customer with a quality
  call completed in the last 30 days gets NO new call (a low rating is the exception);
  «Javob bermadi» — first time retry tomorrow, second time it closes.
- Call timing: setting `quality_call_delay_hours` (1–72, default 18 → next day;
  `qualityCallTime`); `quality_call_hour` is now the «earliest hour» («eng erta soat»); after 20:00 the
  next day (`common/utils/business-time.util.spec.ts`).
- **Results** (`stats`, by period): one 1–5 scale, «rozi» = 4–5, a bot-rated order's
  call is not counted twice (`operator_id` is written when a call completes), reasons,
  resolutions, time to resolve, staff breakdown (orders worked and how many drew a
  complaint; under 5 it shows a count, not a percent).
- The per-item and share part («buyum va ulush») is the «Handover objection» and «Bot and Mini App complaint path» sections below; the old calls «rozi/o'rtacha/norozi» («satisfied/average/dissatisfied») count as 5 / 3 / 2.

## Handover objection (when the complaint is said — at that moment)
- Handover windows (`HandoverCheckFields` + `use-handover-check`: driver «Yetkazildi»,
  workshop dispatcher «Mijoz olib ketdi», washer finish): «E'tirozi bor» →
  `POST /quality-complaints/staff` (`kind: handover`) — complaint NOW, the pending
  quality call becomes `cancelled`.
- **«Hammasi joyida» closes NOTHING** (`handover-ok` writes only `orders.handover_check`):
  staff's word is not the customer's (a driver would hide a complaint about his own
  lateness/manners). If a complaint comes later — `handover_said_ok` (yellow mark on
  the complaint, a «Joyida» degan» column in «Kimning ishiga»). The choice is not
  mandatory; permission is in the service (`staffOrder`: driver/washer only own order).
- **Operator «Shikoyatni qayd etish»** — order page «Amallar» (`RecordComplaintDialog`,
  `kind: manual`, office only).

## Bot and Mini App complaint path
- Low rating with several items: «Qaysi buyumda muammo?» (`rit:` →
  `orders.customer_rating_item_ids`; the complaint reads it).
- «Buyurtmalarim» (one-order card and under the list): «⚠️ Shikoyat qilish» (`cmp:` /
  `cmpl`, order finished within 30 days) — also AFTER rating: the rating becomes 1 and
  goes the «Shikoyatim bor» way. The main menu has NO such button on purpose (8
  buttons already fill half the screen).
- **Mini App follows the same path**: low rating with several items → «Qaysi buyumda
  muammo?» chips (`itemIds` → `setItems`); on a rated order «Shikoyat qilish»
  (`POST /customer-app/orders/:n/complaint` → `startComplaint`, reason and comment
  together; an EMPTY complaint is rejected so a rating is not dropped to 1 for
  nothing; `canComplain` — finished, 30 days). An item id must be a live item of THIS
  order (`ownItemIds`).

## «Kimning ishiga» (attribution)
- Pure rule `follow-ups/quality-attribution-rules.ts` (`attributeComplaints`): if an
  item is named, only that item's participants; within a role by activity-log SHARE
  (one source with pay); reason → role (`REASON_ROLES`: dog' — washer, shikast —
  washer and packager, kech — drivers, muomala — deliverer and washer, narx — nobody,
  boshqa — everyone); driver — by order.
- Sections Yuvish / Qadoqlash / Haydovchi; under 5 jobs a count, not a percent; shown
  next to the team average. A signal, NOT a penalty.
