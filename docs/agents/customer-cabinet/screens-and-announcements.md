# Customer cabinet: screens, texts, languages, announcements

Applies to: `backend/src/modules/customer-app/customer-app-view.ts`, `backend/src/modules/customer-app/customer-addresses.service.ts`, `backend/src/modules/customer-app/customer-app-announcements.service.ts`, `backend/src/modules/notifications/customer-feed.service.ts`, `backend/src/modules/announcements/**`, `backend/src/common/utils/uz-cyrillic.util.ts`, `frontend/src/pages/customer-app/**`, `frontend/src/modules/customer-app/**`
Guard specs: `backend/src/modules/customer-app/customer-app-locales.spec.ts`, `frontend/src/components/illustrations/customer-stage-scene.spec.ts`, `frontend/src/modules/customer-app/brand-color.spec.ts`, `backend/src/modules/notifications/customer-feed.spec.ts`, `backend/src/modules/announcements/announcement-rules.spec.ts`, `backend/src/common/utils/uz-cyrillic.util.spec.ts`
Last verified: 2026-11-30

Read before touching a cabinet screen, a status text, the cabinet languages, the «Xabarlar»
feed, addresses or announcements. Identity and guest mode: [auth-and-access](auth-and-access.md).
Rationale for the look and form decisions: [ADR 0007 — cabinet look](../../decisions/0007-customer-channels.md#cabinet-visual-direction-toza-suv).

## Status for the customer — from the ORDER, not the status code (`customerOrderStatus`)
Same for the bot list/card, «Hisobim», the AI and the cabinet.
- `in_transit`: if the rug is in the car «Olib ketildi», else «Haydovchi yo'lda»; a delivery that
  has not set off — «Mashinaga yuklandi»; for self pick-up «Olib ketishga tayyor». (Before, the card
  said «Buyurtmangiz olinmoqda» while the stage inside said «Olib ketildi».)
- Stages (`customerStages`) and the picture (`customerStageScene`) follow the same rule; the current
  workshop step name also comes from the status. A stage that does not exist is not drawn.
- «To'lash» in the cabinet only when the sum is final (`PAYABLE_STATUSES`) OR staff asked for an
  advance (`advancePay` — an open ADVANCE Click link; the customer cannot open an advance himself).
- Payment systems are chosen WHILE paying (owner, 2026-12-02: «to'lov qilayotgan jarayonida qanaqa
  narsalar borligini ko'rish yaxshiroq»): the screen has one «To'lash» button; it opens «Qanday
  to'laysiz?» — one row per system with its full-colour logo, the chosen one ticked, and the sheet's
  own button «Click orqali to'lash: …» opens the link. The list comes from the server
  (`customerPayMethods`, field `payMethods`; an old server without it — straight to Click as before):
  `ready` can be chosen, `soon` (Payme — no company checkout yet) keeps its colours with a «Tez kunda»
  chip and cannot be chosen. A new system is added there, the app only draws it. Logos sit on a white
  plate (`PayBrandLogo`) — the Click wordmark is black and vanished in dark mode. Rejected the same day:
  small dimmed logos under the button, a greyed-out Payme, and a permanent «To'lov usuli» row above
  the button (it covered the page). Not hidden when not ready — customers should see Payme is coming.
  To'lovlarim shows the same logo for an online payment.
- Texts (status, size, price, date, contact) share ONE source with the bot: `telegram-order-format.ts`
  (`customerFacingStatus`, `customerItemView`, `customerScheduleFact`), `companyContactOf`,
  `hoursText`. Also the bot's wording: driver/washer name and phone only once he SET OFF, not when
  assigned (`customerCourier`; «yetib keldi» — `visitArrivedAt`); «Hozir ochiq», «Bugun/Ertaga»
  buttons — `flow.scheduleFor` (`customerSchedule`: holidays, workshop calendar; no button for an
  impossible day, the reason is written); a low-rating reason is the bot's `RATING_REASONS`
  (`setReason`, before the comment); prices show the service description; order screens refresh
  every 30 s (`LIVE_REFRESH`).
- `courier.eta` — a trip estimate for an arriving driver, ONE calculation with the bot's
  `CustomerEtaService` (none without a place/point). Stage time (`stage.at`) only if EXPLICIT on the
  order column and only for a past/current step.

## Look «Toza suv» (agreed 2026-11-22 from a mock-up; `ui.tsx`)
- Main color: deep water blue `#0b72b9` or the company's OWN color (`customer_bot_settings.cabinet.color`,
  suggested from the logo); `brandTones` darkens a too-light color so white text reads
  (`modules/customer-app/brand-color.ts`, tested), a lighter tone in dark mode. «Tayyor / to'langan»
  green, «qarz» red.
- NO gradients, blurry spots, glass (`backdrop-blur`) or emoji icons (the earlier blue → indigo → violet gradient reminded of «texnologiyani» — «technology», and made every company look the same; emoji render differently per phone). Richness comes from PICTURES.
- Stage SCENES — realistic volumetric style since 2026-11-23 (`CustomerStageArt`; white Labo, woven
  texture rugs, a dirty rug is dull, a clean one has a green ribbon). Rejected: stars, speed lines,
  a toy house. The scene is chosen by the SERVER (`stageScene` ← `customerStageScene`: waiting, driver
  on the way, in the car, washing, ready, delivery, handed over, customer brings it himself, and four
  on-site-washing scenes; guard `customer-stage-scene.spec.ts`). Item-specific (`itemKind` →
  `stageItemOf`): a quilt — folded with quilting seams, a curtain — dirty pile / foil-wrapped stack,
  on a hanger when «Tayyor». An old server sends the old `customerScene`.
- Visual check: a temporary page such as `frontend/src/ca-preview.tsx` + `ca-preview.html` (fake `Telegram.WebApp` and API) — never committed.
- Service pictures `art.tsx` → `ServiceArt` (rug, quilt, curtain, sofa). A **rug must look like a RUG**
  (fringe, patterned border, medallion — `Rug`, `RugRoll`, `FloorRug`); a **person like a PERSON**
  (shared `Character`; simple shapes rejected). A picture is only visual: the text NEVER states the
  washing method («qo'lda yuvamiz») — the owner strictly rejected it.
- `index.html` is `no-cache` in Caddy (without it Telegram showed an old version).
- Rounding is calm (card 18, button 14 px).
- **Money rows fit a 320 px phone** (2026-12-02, owner: «sig'mayapti, UX yomon» about the debt cards):
  a sum is NOT a right-hand column next to a long label — it goes UNDER a short label (label → big
  sum → hint), e.g. `AccountRow`, `AccountRows`, `MoneyStatus`, the payments list; a «To'lash» button
  is full width BELOW, not beside the text. Rejected: amount/chip/button on the right — the left text
  was squeezed into 2–3 line columns and «Muddati o'tgan» chip + red frame + button piled up. Overdue
  is one red label, no chip, no frame. `money()` and `keepNumbersWhole()` (`shared.tsx`) keep
  «300 000 so'm» / «43 kun» unbroken; `Segmented` tabs size to their text. Check at 320 px in `ru`.
- **Debt = one block everywhere** (2026-12-02, owner picked variant «A» of four): `DebtBlock` (`debt.tsx`)
  on Home, Profil → «Hisob» and on top of «To'lovlarim»: «Qarz» title, «Muddati o'tgan» chip on the
  right, big sum, hint, then «To'lash». Before, «To'lash» was only on Home (owner: «nega faqat bosh
  sahifada»). Payment is per ORDER: one debt order — full-width button; several — one row each with
  its sum and «To'lash». No online pay — information only. Rejected: «Qarz · to'lash muddati o'tgan»
  as one dotted label, chip beside the sum, a red status strip under the sum.
- **Brand color on first open** (2026-11-27, owner: «avval ko'k, keyin o'z rangi»): the color comes in
  the first response (`session` / `web` → `brandColor`) and is remembered on the device
  (`brand-cache.ts`, `cleanet-kabinet-color-<id>` — look only, not a token). If unknown (first open)
  the loading state is NEUTRAL gray (`ThemeRoot accent`); Telegram's top bar gets no default blue.

## Header, menu, profile
- Header: the company logo is ALWAYS on a white base (`BrandLogo`: mark only — name beside it; with
  a name — not repeated; `auto` — by image shape, `logoKindFromSize`); a useful greeting («Aziza, sizda
  2 ta faol buyurtma» / «Assalomu alaykum, Aziza»; time-of-day «Xayrli tong» rejected — meaningless at
  night; no photo in the HOME header — Profil has an avatar, see «Biz haqimizda»); a slogan (owner writes it, default «Gilamingiz yana yangidek yashnaydi» — no promise) and a description. The bell is the only header button (no phone button —
  calls live in the request, the driver and «Aloqa»); company name wraps to 2 lines.
- **Menu — 5 places:** Bosh · Buyurtmalar · «+» in the middle (new order) · Narxlar · Profil (until
  2026-11-22 «Men»; renamed because unclear; the «Men» group inside is now «Sozlamalar»; at the top
  «… mijozi · yildan» only for someone who ordered, a phone number instead of a one-letter name).
- «Profil» holds everything: past orders, ratings, To'lovlarim (`GET /customer-app/payments`, bounded by
  company + customer), Manzillarim, Til (`POST /customer-app/locale` → the bot's `saveLocale`), «Biz haqimizda»
  (works and contact inside), «Savol berish».
- **No AI chat in the Telegram app, on purpose.** «Savol berish» CLOSES the app (`backToChat` →
  `webApp.close()`): the app was opened from this bot, so closing returns to that chat (a `t.me/<bot>`
  link did nothing there). The talk is in one place; the operator sees it in «Murojaatlar».
  In a plain BROWSER (no bot chat to return to) it opens the AI chat since 2026-12-07 (`AskScreen`;
  rules in [customer-bot/ai-sales-agent](../customer-bot/ai-sales-agent.md) «Kabinet in a browser»);
  with the AI off it opens the contact sheet. A browser guest sees «Yordam kerakmi?» too (2026-12-08, owner):
  the tap asks to sign in, then opens the chat (`useWriteAction`; `guestOverview` gives only the `aiChat` flag).
  Rejected: an anonymous chat — no number to call back, and strangers would spend the AI limit.
- The top-bar 🎧 opens a CONTACT sheet (`useContactSheet`, 2026-12-07): phones, «Yozish», socials, hours
  and a row to «Biz haqimizda» (address and map stay there — owner removed them from the sheet). Before, it opened «Biz haqimizda» itself and the customer
  looked for the number among the description and photos (owner: «kontaktlar boshqa narsa bo'lishi kerak»).
  «Yozish» is one rule everywhere (`useWriteAction`): Telegram — back to the bot chat; browser — the AI chat
  when on, otherwise no button (it used to call `close()`, which does nothing in a browser).
- Buyurtmalar: «Faol» and a month-by-month «Tarix». «Baholarim» is NOT a section (rating is on the
  order row). «Buyurtmani takrorlash» (`new?from=N`) was removed on 2026-12-02 — owner: «bu biznesga
  to'g'ri kelmas ekan» (every cleaning order has its own items; a new one starts from «Buyurtma berish»).
- Home (2026-12-01, owner showed the Mavsum app as an EXAMPLE only — «aynan shunday qilma, kreativ
  qil»): `HomeSlides` on top — the company's OWN always-on slogan carousel (slide 1 = slogan + tagline,
  then «olib ketamiz» only with a workshop, «narxini biling» only with prices, «tayyor bo'lsa xabar»);
  auto-advance 5 s → `QuickTiles`: a big accent card «Buyurtma berish» that answers «bugun olib
  ketasizmi?» (`pickup`), «Buyurtmalarim» with the in-progress count, «Xizmatlar» with the cheapest price
  → debt → active order → «Yangiliklar» (announcements). Rejected: the top banner made of announcements
  (owner: «aksiyalar bu umuman boshqa tema»); round arrow buttons on tiles («bachkana»); Mavsum's static
  3-tile grid. «Ishlarimiz», «Biz qanday ishlaymiz» and the price list moved to the «Xizmatlar» tab (was
  «Narxlar»): home had ~12 blocks and read as «tarqoq». 3D pictures come from
  `brand/kabinet-art/README.md` via `KabinetArt` (a file is listed in `READY` once added); until then the
  drawn scenes show.
- New order form (2026-12-01): every item has a count stepper (a carpet too — «3 ta gilam» without sizes);
  for a carpet each piece has its OWN row, «O'lchami noma'lum» by default with «O'lchamini yozish» —
  one may be known and another not. Rejected: one «O'lchamini bilaman» switch for all pieces (owner:
  «bittasini bilib bittasini bilmasligi mumkin»). The estimate shows only when every priced item is fully
  known — a partial total would understate. `requestItemDetail` keeps the piece count and says how many
  are unsized. «Qachon?» = day cards with the date; the button says «Buyurtma berish» (was «So'rov
  yuborish» — for the customer it is an order; the operator still confirms by phone, the hint says so).
- Standard / express in the form (2026-12-08, owner, after the Mavsum app): «Qancha vaqtda tayyor bo'lsin?»
  shows only for a workshop order when a chosen service has its own express price (`offersExpress`; the server
  applies the same condition in `requestServices`, `expressUnitPrice`). Without a price the customer would be
  promised express at the standard price. A chosen service with no express price keeps its standard price. Days
  come from `customerLeadDays` (shared with the bot AI) and show only when express is really faster. Stored in
  `customer_order_requests.order_type`; the operator sees «Tezkor» and the order form opens with it. One choice for
  the whole request, because `orders.order_type` is per order. The bot's step form does not ask it.
- «Xizmatlar» tiles open the form with that service and the tab's mode (`new?service=…&mode=…&from=prices`; back
  returns to the list). Not tappable while a request is open or ordering is off. Rejected: a Mavsum-style cart —
  sizes are often unknown and the operator calls anyway; the form already takes several items on one screen.
- Home header (2026-12-01): company name + round 🌐 language, 🎧 contact (→ «Aloqa» screen) and the bell
  (signed-in only). Language and contact are there for guests too — they were only inside Profil, where
  a Russian speaker or a customer with a question did not look. The Profil rows stay; both open the same
  `useLanguagePicker` sheet. Rejected: a contact sheet of its own (the «Aloqa» screen already has call /
  chat / route).
- Home header chip (2026-12-02): exactly ONE chip under the name — greeting, or on a
  relative's card `FamilyCardLine` («X buyurtmalari · O'zimnikiga qaytish»). Rejected:
  greeting chip + family line together (the name showed twice). On a relative's card the
  orders tile says «Buyurtmalar», not «Buyurtmalarim». The guest orders tile shows the
  neutral line, not a «kiring» call. Sign-in card: no «Parol kerak emas» notes; only
  `offNote` / `oldTelegram`, which explain a button that can't work.
- Home copy (2026-12-02): slides speak as a promise (title + one short line), the first
  slide's kicker is only the company's own tagline. Rejected: «{{company}} bilan oson»
  (long names were cut to «Cleanet gilam yuvish…»), and the order card's ✓ chip
  «Bugun olib ketamiz» (dry). It is now a plain line «Bugunoq uyingizdan olib ketamiz».
- Orders tabs (2026-12-02): «Barchasi / Faol / Tugallangan», default «Barchasi» (active on top
  under their own label, then completed by month). `?tab=history` still opens «Tugallangan».
  Rejected: two tabs «Faol / Tarix», where an old order needed an extra tap.
- Home's active orders carry a stage line that answers «gilamim qayerda?» («where is my carpet?»).
- Language: a bottom-sheet list of five — see [Languages](#languages).

## New order, calculator, requests
- A new order asks items per selected service: m² — each rug size is a DECIMAL (3,4 × 5,2;
  `DecimalField`, not rounded to a half), piece/kg — a count; total estimate; sizes go to the operator at
  the start of the request comment. Choosing a service shows that several are allowed (empty circle,
  «Bir nechtasini tanlashingiz mumkin», «+ Palos» in the size section).
- **Price calculator is a BASKET** (`BasketCalculator`, 2026-11-22: «2 ta gilam, 1 ta ko'rpacha» — −/+
  per service, a size per rug, kg weight; per-row and total estimate). «Shu bilan buyurtma berish» fills
  the form with those items (`calc-draft.ts`); identical items group as «Gilam × 2» (`groupItems`).
  (`PriceCalculator`, price is a NUMBER from the server — `rate`, `unit`.) Always «Taxminiy narx… aniq
  o'lchangandan va chegirmalar hisoblangandan keyin chiqadi».
- Ratings show only the average and count (≥ 5 ratings), never another customer's name or comment.
  «Ishlarimiz» — name and description (`portfolio_items.description`, migration `1793620000000`);
  if the company has no photos, «Biz qanday ishlaymiz» (stage scenes) — another workshop's
  before/after («oldin/keyin») is NOT shown. Owner setting: «Mijoz boti → Kabinet»
  (`CabinetLookCard`, `CabinetHomeCard`, `CabinetAboutCard`; an old form saving does not erase it — `keepStoredCabinet`).
- The request card: service, «Olib ketish» / «Usta kelishi», address lines, and when the operator will
  call (`nextCall`). Empty states — `EmptyCard` (scene/character, title, hint, ONE action: open request —
  the garniture operator; no active order — the washer); «not found» — `NotFoundState` (unknown address,
  404 order, outside Telegram).
- **Overdue debt is from the SERVER** (`overdueDays`, Tashkent day; `account.debtOverdueDays`, on an
  order `overdueDays`) — home, Profil, the list chip and the receipt all say the same («Muddati o'tgan · 20-oktabr edi — 33 kun o'tdi»).
- A finished order's header comes from MONEY state (`closedOrderStatus`: «Topshirildi — qarz qoldi» /
  «To'lov to'liq — buyurtma yopildi»), NO «Rahmat» (repeated every time); the bot's `customerFacingStatus`
  is untouched. A closed order draws no scene and no full lines. «Topshirilganda to'lanadi» → «Joriy buyurtmalar» + a note, no card at zero. Cash staff has not yet handed over (manual PENDING) is shown as
  PAID, not «tasdiq kutilmoqda».
- Service pictures match the item: the server sends `itemKind` (`customerItemKind` — from the service
  name; a rug if rug), quilt/curtain orders get quilt/curtain scenes (`SceneIllustration item`).

## Editing a request
- The customer may edit a request ONLY until an operator picks it up (`updateByCustomer`; the condition
  is in the DB: `first_contact_at`, `handled_at`, `owner_at` empty and no call within 10 minutes — the
  same as `customerCanEdit`); `new?edit=<id>`; the draft is `request.draft` (not translated —
  `CYRILLIC_SKIP_TREES`). A request service quantity is `detail` plus raw `sizes` / `count` (jsonb, no
  migration).

## «Biz haqimizda» (was «Aloqa», 2026-12-02)
- Route stays `contact` (`AboutScreen`); Profil → company group has ONE row «Biz haqimizda» — the
  separate «Ishlarimiz» and «Aloqa» rows were removed (one home per fact).
- Header: logo on a white plate (initial if none) + company name + tagline (`cabinet.tagline`); a wordmark logo (`cabinet.logo`, `logoKindFromSize`) is not followed by the name again. The bot
  description (`telegramBotDescription`) is NOT shown — it is written for BotFather («Demo bot») and says
  nothing about the company to a customer (owner, 2026-12-02). Rejected: keeping it as a fallback.
- Order by the customer's question: open now? + two actions (call, «Yozish» → `backToChat`) → «Biz
  haqimizda» card: owner text (`cabinet.about`, settings «Mijoz boti → Kabinet», up to `CABINET_ABOUT_MAX`) and
  facts from DATA only — founding year (`ai.foundedYear`) and completed orders rounded down ON THE SERVER (`roundDownOrders`, the endpoint is guest-readable) and shown with «+»,
  hidden below `ABOUT_ORDERS_MIN` (a small number reads as weakness) → 3 work thumbnails → `works` →
  one card with map, address + «Yo'l ko'rsatish», hours → extra numbers (the main one is the call button
  only — it was twice before) and socials as rows with the full `@name`. Telegram opens in-app with
  `openTelegramLink`. Icons live in ONE place — `components/common/social-icons.tsx`. Socials data:
  [profile-content](../customer-bot/profile-content.md).
- Profil avatar (owner reversed «no customer photo», 2026-12-02): Telegram `initDataUnsafe.user.photo_url`
  (display only), else a person icon on a white rounded-square plate like the logo (option A). Rejected:
  a hand-drawn SVG person («odamga o'xshamaydi»), an initial letter, a round tinted circle.
- No owner text → `defaultAboutText`: built ONLY from active service kinds and modes (workshop → «uyingizdan
  olib ketamiz…», on-site → «joyida yuvamiz»); no deadline, price or wash method. No known kind → no text.
- «Maxfiylik siyosati» is a small link at the BOTTOM of «Biz haqimizda» (guests too), not a Profil row —
  apps keep legal links under «about/legal» (owner, 2026-12-02). The consent sheet keeps its own link.

## New customer and addresses
- **New customer — no non-cancelled order** (bot `isFreshCustomer`, cabinet `customer.isNew` — ONE rule):
  NO «buyurtmalaringiz va hisobingiz», «Qarzingiz yo'q», «rahmat»: greeting, number linked, «Hisobim»
  (`accountFresh`), «Buyurtmalarim» and cabinet Profil give one call to action and «Buyurtma berish»
  (`ai:order`).
- **Address in ONE place — «Manzillarim»** (`customer_addresses`, migration `1793660000000`,
  `CustomerAddressesService`, at most `CUSTOMER_ADDRESS_LIMIT` = 10): Uy / Ishxona / own name, podyezd,
  qavat, xonadon, mo'ljal; NO lift question (owner's decision). The service lives in the bot module (the
  cabinet imports it). An address on the card shows in the cabinet as «Asosiy manzil» (earlier «Oldingi buyurtmadagi» — «from the previous order»). A point is shown
  only when EXACT (`pinQuality`; else the app sent a guess as «mijoz yuborgan»).
- Bot side: each saved address is a bottom button in the order step (`savedAddressButtons`, matched by
  text); the menu «📍» also writes the place on the card (for the driver, meaning unchanged) and asks
  «Uy / Ishxona / Boshqa nom» to save to the list (`saveFromBot`; Uy and Ishxona are one each — the point
  updates).
- Map: `AddressEditor` (over the WHOLE screen, the form is kept), a fixed center point with a moving map,
  the address name from `GET /customer-app/geo/reverse` (the staff form's SAME `GeocodeService`; before,
  the customer app called a staff endpoint and the name did not refresh), search `geo/search`. Saved
  addresses are one tap in the form (`AddressChooser`); the request gets the `full` text.

## Messages feed («Xabarlar»)
- Replaces the earlier «notifications only in chat» («bildirishnomalar faqat chatda») decision (2026-11-22). A copy of each message
  sent to the customer is stored in `customer_app_messages` (`CustomerFeedService`, migration
  `1793640000000`). The draft is in `meta.feed` (`notifyCustomer` — a `kind` on every call; scheduler:
  debt and pick-up reminders). Text has no HTML, uz/ru separately (title, facts, comment); on a queue
  retry `dedupe_key` (`sourceActivityId:chat:kind`). Kept 90 days (`CustomerFeedPurge`, only in the
  notifications module; `CUSTOMER_FEED_DAYS` = 90).
- **Every customer gets the feed, Telegram or not** (2026-12-02). Writers: `TelegramChannel` after the
  send — ALSO when Telegram rejects it (bot blocked); `NotificationsService.deliver` when no outgoing
  message carries the draft (no Telegram chat — SMS or browser customer; followers muted),
  key `sourceActivityId:card:kind`. Rejected: «only what Telegram accepted» — a browser/SMS customer saw
  an empty «Xabarlar» and a silent bell.
- Cabinet-only entries (`CustomerAppService`): `received` — a request sent from the cabinet
  (`submitRequest`, key `req:<id>:received`; the result still comes as `request` / `opened`);
  `welcome` — once, at the privacy consent (`acceptPrivacy`, key `welcome:<company>:<customer>`).
- UI: a bell at the top (unread count — `overview.unreadMessages`) and `/messages`: by day, one card
  per day; filter «Barchasi / O'qilmagan»; «Hammasini o'qildi» in the header. A message is read when
  TAPPED (`readMessages(ids)`), not when the screen opens (owner, 2026-12-02 — before, opening marked
  all read and the customer could not tell what they had seen). An unread row: tinted background + dot;
  an older `schedule` message of the same order is dimmed with its time struck through. No lead line
  under the title.
- Row = icon, title (2 lines), ONE preview line (facts, else note), time, unread dot — no driver
  card or call button in the list (owner, 2026-12-02: the list is history, an old «on the way» call
  is stale; the live driver is on the order page, `CourierCard`; phone facts are dropped from the
  row and the sheet).
- Tap opens EVERY message in a bottom sheet (`MessageSheet`): title, date and time, all facts, note,
  and ONE button to the message's own screen when it has one (`messageTarget`: order → `o/N`;
  debt/paid/refund → payments). An outdated schedule message says so in the sheet. Owner, 2026-12-02
  (second decision, replaces «tap goes straight to the screen, no-screen messages expand in place»):
  expanding in place made the list jump, and going straight to the order skipped the message itself.
  Empty «O'qilmagan» — an icon + «Hammasi o'qilgan», not a bare line.
- Browser back button (`BrowserBackButton`): a STICKY brand row before the screen content (like
  `TopBar`), not a `fixed` button — the fixed one floated over the list when scrolled. On a screen with
  a Hero the row sits over the Hero's empty top (`--ca-hero-top`) in the brand colour; on a screen
  without one (sent, not found, error) it stays in the flow in the page colour (CSS `.ca-backbar` +
  `:has(.ca-hero)`) — before 2026-12-02 it always overlapped and covered the picture and title there.
- A screen holding ONE state (sent, not found, error, «raqamni ulashing») is centred in the visible
  height under the row (`.ca-center`, `--ca-bar-h`), not stuck to the top (owner, 2026-12-02).
- A cancelled order with no items shows what was requested (`requested`: request services and the
  address — `requestedFor`) and when it was opened, above «Xizmat hali kerakmi?». When you add a new customer message,
  give it a `kind`. Empty feed picture `messagesEmpty`. In English the title comes from the kind
  (`feedTitleEn`), Uzbek facts are not shown.
- Not built: browser push.

## Languages
- Five cabinet languages (`AppLocale`; `APP_LOCALES` in `telegram-bot/telegram-locale.ts`): `uz`,
  `uz-cyrl`, `uz-new`, `ru`, `en`. Stored in `telegram_chat_prefs.app_locale` (migration `1793650000000`);
  the bot language `locale` is separate (the bot writes uz/ru; a Cyrillic or English chooser gets Uzbek;
  choosing a language in the bot clears `app_locale`).
- Server: `withAppLocale` — the third argument of `L(uz, ru, en)` (ignored in the bot context); tables,
  dates, ranges and the route estimate have an `'en'` branch.
- Cyrillic is NOT a translation: `cyrillicDeep` runs at the end of the response
  (`common/utils/uz-cyrillic.util.ts`; DB names, links, codes are skipped — `CYRILLIC_SKIP_KEYS`).
- New alphabet `uz-new` («Özbek») — `newLatinDeep` (`toNewLatin`, the same rule as the web
  `i18n/new-alphabet.ts`).
- When you add a NEW server text to the cabinet, write the English too (guard
  `customer-app-locales.spec.ts` turns red if English equals Uzbek).

## Announcements — promo and news for customers (2026-11-27)
The owner writes them in «Marketing → E'lonlar» (`/announcements`, owner only): title,
text (≤ 800 — so a Telegram caption fits 1024), image (EXIF/GPS stripped,
`/uploads/announcements/<company>/`), button (`order` — service preselected, `details`, `none`), a period,
audience (`all` / `customers` — has a non-cancelled order / `prospects` — none, guests too), «birinchi tursin». Table `announcements` (module `modules/announcements`, migration `1793800000000`). The state is
NOT a column — `announcementPhase` (draft / scheduled / live / ended). For CUSTOMERS only, not an internal
staff notice.
- **Channels:** a «Yangiliklar» carousel on the cabinet home (`pages/customer-app/news.tsx` →
  `NewsFeature`), `/news`, `/news/:id`; API `GET /customer-app/announcements[/:id]` (guests too),
  `POST …/seen` (`click` — the button; a guest is not counted, one row per person —
  `announcement_views`). Live announcements come from ONE query — `liveAnnouncementsFor` (cabinet, the AI
  data `announcements` line): the audience is filtered in SQL, there is no small cap (a cap of 10 hid the
  rest from customers while the owner still saw «Amalda», 2026-12-24). **NO SMS in an announcement**: SMS distribution is the separate «SMS
  xabarnoma» page ([sms](../sms/promo-and-balance.md)); the announcements module never touches SMS (guard).
- **Bot is optional** (`bot_status`: scheduled → sending → sent / cancelled): queue
  `AnnouncementBroadcastService` (every 10 s, `BOT_BATCH_SIZE` chats, `announcement_deliveries` — an
  audience snapshot at start; 403 — `blocked`, 429 — later), **production only**
  (`ANNOUNCEMENT_BOT_DEV=1` — locally), never at night (21:00–09:00 Tashkent — moved to the morning,
  `botSendTime`; a half-sent one resumes in the morning). At most `ANNOUNCEMENT_BOT_WEEKLY_MAX` (2) per
  week to the bot — rejected on save. A sent message does not come back; an edit changes only the
  cabinet. In a draft the intent is in `bot_send_at`; it joins the plan when published.
- **Promotion ↔ announcement (2026-12-24):** when the code in the text belongs to a promotion that ended,
  was paused or ran out (`stoppedPromoCheck`), the announcement is hidden from customers, the AI and the bot
  queue, and the owner sees it under «Tugagan» (`promoStopped`). It is computed on READ, so resuming the
  promotion brings it back. Rejected: writing `ends_at` when a promotion stops (it would not come back).
- The queue re-checks the end date and the promotion before every batch (a send can roll over to the
  morning). Telegram 429 (`slow`) never counts as an attempt; 5xx/network counts only for the tried chat.
- «−20%» sticker — only a percent next to a discount word (`announcementDiscount`); the countdown is for
  `promo` only; a `news` page shows the publication day, not «Amal qiladi».
- **The service is an ITEM, not a variant** (owner, 2026-12-24): the form lists «Gilam», «Parda» once each
  (`serviceItems`), stores the item's first service id and shows the base name everywhere. From an
  announcement or article (`ann` / `art`) the order form opens the variant sheet instead of preselecting one.
- Buttons are web_app (`/news/<id>`, `/new?service=…&ann=<id>`; `ai:order` if there is no link) and
  «Bunday xabarlar kerak emas» (`an:off:<id>` → `customers.promo_opt_out_at`, `opted_out_at` on the
  delivery row; «Qayta yoqish» — `an:on`). Order messages still reach someone who opted out.
- **Result — a request is linked EXPLICITLY** (2026-11-28): the announcement's «Buyurtma berish» opens the
  form with `?ann=<id>`, the cabinet sends the request with `announcementId`, and the lead gets
  `customer_order_requests.announcement_id` + `announcement_title` (a copy)
  (`CustomerAppAnnouncementsService.attachRequest`, migration `1793810000000`). «Murojaat keldi» = those
  leads, «Buyurtma ochildi» = those `converted`; ones linked later by another path within 7 days
  (`ANNOUNCEMENT_REQUEST_DAYS`) are a SEPARATE `later`, never mixed. In «Murojaatlar» the source reads
  «E'lon: …». «Ko'rdi» = opened the announcement page in the cabinet; delivered / blocked / opted out come
  from the bot.
- Not built (as of 2026-11-30, not re-verified): translation of announcement text (the owner writes in
  one language; Cyrillic and the new alphabet are automatic), writing to the «Xabarlar» feed, an
  announcement opt-out switch in the cabinet (the promo-SMS consent switch `profile/promo-sms` exists),
  a mobile app.
