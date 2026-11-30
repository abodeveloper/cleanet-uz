# Mijoz Telegram boti va botdagi AI

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Mijoz Telegram boti — buyurtma so'rovi, baho, to'lov, til

**Ikki bot — ikki auditoriya, aralashmaydi (MUHIM).** Cleanet (platforma)
boti — FAQAT XODIMLAR (`telegram-bot.service.ts`); korxona boti — FAQAT
MIJOZLAR (`telegram-customer-bot.service.ts`). Kirish nuqtasi
(`handleUpdate`) runtime bo'yicha bo'ladi. Ilgari bitta servis ikkalasini
xizmat qilardi: platforma botida `/start` avval mijozni, keyin xodimni
qidirardi, korxona botida esa «Yordam»/«Bekor qilish» chatni xodimlar
jadvalidan ham izlardi — super admin o'z korxonasining botini mijoz
sifatida sinaganda xodim deb tanilgan (foydalanuvchi topgan). Endi:
- korxona botida xodim TANILMAYDI — u yerda rahbar ham oddiy mijoz;
- platforma botida mijoz oqimi YO'Q — xodim bo'lmagan odamga «korxonangiz
  botiga yozing» (`COPY.platformNotStaff`). Platforma boti qaysi korxonaga
  yozilayotganini bilmaydi, ya'ni u yerda yangi mijoz baribir buyurtma bera
  olmasdi;
- mijozga Telegram xabari FAQAT korxona boti orqali (`TelegramChannel`):
  boti yo'q korxona mijoziga Telegram xabari bormaydi, platforma botiga
  zaxira YO'Q;
- mijoz chati KORXONA bo'yicha: indeks `(company_id, telegram_chat_id)`,
  har qidiruv `companyId` bilan. Bir odam bir necha korxonaning mijozi
  bo'lishi tabiiy — ilgari cheklov global edi va B korxona boti A korxona
  mijozini «band» deb rad etardi yoki chatga jimgina ulamasdi.
Migratsiya `1792700000000-CustomerChatPerCompany`: indeksni almashtiradi va
boti YO'Q korxona mijozlarining (platforma orqali ulangan) chatini
tozalaydi. Guard: `telegram-bot/telegram-bot-split.spec.ts`.

Mijoz matni va tugmalari BITTA faylda — `telegram-bot/telegram-customer-copy.ts`
(`CUSTOMER_COPY`, `cbtn`, `matchCustomerButton`); xodim matni `telegram-copy.ts`
da (o'zbekcha). Aralashtirilsa ruscha tanlagan mijoz yarim tarjima ko'rardi.

**Til — parametr emas, KONTEKST** (`telegram-locale.ts`): har update
`withBotLocale` ichida, matn `L('uz', 'ru')`. Tanlov `telegram_chat_prefs`
da (session'da EMAS — u har amaldan keyin tozalanadi; mijoz jadvalida ham
emas — bazada yo'q mehmon ham tanlaydi). Tanlanmagan bo'lsa Telegram tili;
platforma boti (xodim) doim o'zbekcha. Tugma IKKALA tilda taniladi — til almashganda eski
klaviatura ekranda qolishi mumkin. Mijoz BILDIRISHNOMASI ham: router
`{uz, ru}` beradi (`meta.textRu`), `TelegramChannel` chat tiliga qarab
tanlaydi; SMS o'zbekcha.

**Sozlama** — `companies.customer_bot_settings` (JSONB,
`common/settings/customer-bot.ts`): `ordering`, `rating` (default **true** —
«defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB istisno: ikkalasi hech
bir oqimni o'zgartirmaydi, faqat yangi yozuv qo'shadi) va `hours` (null =
kiritilmagan). UI: «Sozlamalar → Mijoz boti → Botdagi imkoniyatlar».

**`/start` salomlashuvi — tuzilma QAT'IY, mazmun korxonaniki.** Ilgari
matn hamma korxonada bir xil edi va «Gilam va parda yuvish» deb
qotirilgan edi — parda yuvmaydigan korxona boti yo'q xizmatni va'da
qilardi. Endi `customer_bot_settings`: `welcome: {uz, ru}` (≤ 500 belgi,
≤ 6 qator, HTML emas — matn), `welcomePhoto` (`/uploads/...`, faqat o'z
yuklamamiz; rasm + izoh bo'lib ketadi, `file_id` keshlanadi —
`TelegramApiService.sendPhoto`), `descriptionRu` (bot tavsifining
ruscha nusxasi, `language_code: 'ru'`). Sozlanmaydi: sarlavhadagi nom,
raqam ulashish chaqirig'i, menyu tugmalari — bot ishlashi uchun kerak.
Standart qator xizmat NOMLAMAYDI («Rasmiy mijoz boti»). Mijoz tilida
matn bo'lmasa standart qator (boshqa tildagi aksiya matni ko'rsatilmaydi).
Bog'langan mijozning «Xush kelibsiz» ida ham korxona matni. UI:
«Sozlamalar → Mijoz boti → Salomlashuv xabari» (`CustomerBotWelcomeCard`,
o'ngda jonli Telegram ko'rinishi). Guard: `customer-bot-welcome.spec.ts`.

**Sozlamani saqlash mijozlarni botdan UZMAYDI (MUHIM).** Sozlamalar
formasi bitta va har «Saqlash» `telegramBotUsername` ni yuboradi. Ilgari
server username BERILGANIGA qarab `clearCustomerTelegramLinks` ni
chaqirardi — ya'ni istalgan sozlamani (muddat, javon, ish vaqti) saqlash
BARCHA mijozlarni botdan uzar, bot profili esa har safar Telegram'ga
qayta yozilardi (`setMyName` qattiq cheklangan). Endi faqat QIYMAT
o'zgarganda: `botChanged` (token yoki username), profil esa
`customerBotProfile` oldin/keyin solishtiriladi.


**Bot JAVOBLARI — emojisiz sarlavha** (2026-11-14, foydalanuvchi «bachkana»
degan): menyu bo'limlari, oqim qadamlari, xatolar `head()` bilan — faqat
qalin, emoji YO'Q (ilgari har xabarda o'z emojisi: 👋 📦 🔍 📱 ⏳ 🧾 …).
Emoji faqat menyu tugmalarida (`cbtn`) va «Yordam» dagi tugmalar
ro'yxatida. Salomlashuv — ism bilan («Assalomu alaykum, Ali Valiyev!»,
«Siz X mijozisiz» emas). Tutuq belgisi bitta — `esc` → `typeset`
(korxona/AI/baza matnidagi `'` → `‘`). «Ishlarimiz» menyuda emas,
«Narxlar» ostida. «So'rovingiz yuborildi» («qabul qilindi» — rost emas).
AI ishlamasa «Hozir javob bera olmadim» (`aiUnavailable`), «Tushunmadim»
faqat AI o'chiq korxonada.
**Buyurtma oqimi — BITTA panel** (`OrderDraft.panelId`, `showPanel`):
tugmali qadam (tur, xizmatlar, vaqt, xarita tanlovi) o'sha xabarni JOYIDA
tahrirlaydi; mijoz yozgan/joy yuborgan qadamda va pastki klaviatura kerak
bo'lganda (joylashuv tugmasi faqat u yerda ishlaydi — raqam, ism,
joylashuv, izoh) eski panel O'CHIRILIB pastda yangisi chiqadi. Yuborish,
«Bekor qilish» (inline ham, pastki ham — `dropFlowPanel`) panelni olib
tashlaydi. Ilgari har qadam yangi xabar edi (chatda 7–8 ta). Yangi qadam
yozsang `sendMessage` emas, `showPanel`. Guard: `order-flow-panel.spec.ts`. Guard: `telegram-customer-copy.spec.ts`
(«vazmin ko'rinish»). Quyidagi qoida endi STATUS BILDIRISHNOMALARIGA:

**Mijoz xabarlari dizayni — sarlavhada BITTA emoji, faktlar KARTADA.**
Ilgari har qatorda emoji va qalin yorliq turardi («📱 Telefon: …,
📍 Manzil: …»), salomlashuv menyu tugmalarini matnda takrorlar, har
xabar oxiriga to'liq «Aloqa» bloki qo'shilardi — foydalanuvchi «chiroyli
emas» degan. Endi (`telegram-copy.ts` → `fact`, `card`, `foldCard`):
- emoji faqat sarlavhada; fakt — «Yorliq: <b>qiymat</b>» (ko'z qiymatga);
- bir-biriga tegishli faktlar `card` ichida (Telegram blockquote —
  rangli chiziqli karta); `iconLine` / `iconBullet` / `sectionPad` mijoz
  matnida ISHLATILMAYDI (guard);
- buyum qatori IKKI qator: nom — <b>summa</b>, ostida kursivda isboti
  (o'lcham × narx; o'lchanmagan bo'lsa «×» emas «·»);
- ochiq buyurtma qoldig'i «To'lanadi», «Qarz» faqat yopilganda
  («Hisobim» qoidasi bilan bir xil);
- menyu tugmalari matnda faqat «Yordam» da, «Aloqa» — faqat o'z tugmasida.
**Rangli tugma** (Bot API `style`) — ekranda BITTA asosiy harakat yashil
(`success`: «Buyurtma berish», «Yuborish», Click'da to'lash), bekor
qilish qizil (`danger`); qolgani odatiy. `TelegramApiService.inlineKeyboard`
`style` ni o'tkazadi (ilgari ortiqcha maydonlarni tashlab yuborardi).
`icon_custom_emoji_id` ATAYLAB ishlatilmaydi — bot egasida Premium bo'lishi
shart. Xabarni o'zgartirganda KO'RIB tekshir (Telegram ko'rinishidagi
preview sahifa + headless skrinshot). Guard: `telegram-customer-copy.spec.ts`.

**Tugmalar QISQA, qatorda ko'pi bilan 2 ta** (`MAX_BUTTONS_PER_ROW`):
telefonda qatordagi tugmalar enini teng bo'lishadi va uzun yozuv kesilardi
(productionda 3 tugmali qator sig'magan). Til tugmasi menyuda emas —
«Yordam» xabari ostida va `/til` da. Eski yozuvlar `aliases` da: mijoz
telefonida eski klaviatura qolgan bo'lishi mumkin. Guard:
`telegram-customer-copy.spec.ts`.

**Migratsiya faylidan FAQAT migratsiya klassi eksport qilinadi.** TypeORM
glob'dagi fayldan har eksport qilingan funksiyani migratsiya deb `new`
qiladi — yordamchi funksiya eksporti production deployni yiqitgan
(`migration-exports.spec.ts`). Yordamchi raqamsiz nomli faylga.

**Buyruqlar menyusi BITTA manba** — `CUSTOMER_BOT_COMMANDS` (uz + ru);
korxona botiga `companies.service` (saqlashda) va server ishga tushganda
`CustomerBotHealer` yozadi. Ilgari ro'yxat ikki joyda qotirilgan
edi va yangi buyruqlar korxona botining menyusiga yetmagan.

**Deploy'dan keyin bot O'ZI tuzaladi** (`CustomerBotHealer` →
`CompaniesService.healCustomerBots`, FAQAT `NODE_ENV=production`): webhook
manzili kutilganidan farq qilsa qayta ulanadi, buyruqlar yoziladi, tavsif /
qisqa tavsif / nom esa faqat FARQ bo'lsa (`setMyName` Telegramda qattiq
cheklangan; profil rasmi faqat saqlashda). Profil matni BITTA joyda —
`customerBotProfile` (saqlash ham, tekshiruv ham). Ilgari bularning
hammasi faqat «Botni saqlash» da yozilardi.

**Lokal muhit ishlayotgan serverning botini O'G'IRLAMAYDI.** Bitta tokenda
webhook BITTA. Lokal bazada production tokeni bo'lgan: lokalda «Saqlash»
webhook'ni ngrok'ga ko'chirgan va serverdagi bot «eski holatda» qolib,
faqat serverda qayta saqlash tuzatgan (foydalanuvchi topgan). Endi
production bo'lmagan muhitda `webhookOwnedElsewhere` bot boshqa (vaqtinchalik
bo'lmagan — `DEV_WEBHOOK_HOST`) serverga ulangan bo'lsa webhook'ni
ko'chirmaydi va «test bot oching» deydi; healer ham lokalda ishlamaydi.
Guard: `companies/customer-bot-healer.spec.ts`.

**Baho** — `orders.customer_rating` (+ izoh), bir marta (`IsNull` sharti
bilan update). Hodisa `CUSTOMER_RATED` jurnalga; ≤ `LOW_RATING_MAX` (3) da
izoh so'raladi va hodisa IZOHDAN keyin yoziladi (rahbar sababsiz xabar va
alohida izohni o'zi bog'lamasin) → router `customer_rating_low` (rahbar +
menejer, darajasiz). Yulduzlar buyurtma yopilganda mijoz xabari ostida
(`meta.replyMarkup`, `ratingKeyboard`).

**Baho va sifat qo'ng'irog'i — BITTA ish (MUHIM).** Ilgari baho faqat
bazaga yozilib, hech qayerda ko'rinmasdi, sifat qo'ng'irog'i esa undan
bexabar edi: 5 ⭐ qo'ygan mijozga ertasi kuni yana qo'ng'iroq qilinardi,
1 ⭐ va izoh qoldirganiga operator muammoni bilmay qo'ng'iroq qilardi.
- `CUSTOMER_RATED` sifat qo'ng'irog'i iste'molchisini ham uyg'otadi
  (`QUALITY_FOLLOW_UP_TRIGGERS`, `QualityFollowUpHandler.applyBotRating`):
  4–5 ⭐ — qo'ng'iroq «Rozi» bo'lib O'ZI yopiladi (`operator_id` bo'sh =
  botda baholangan; hisobot shu bilan sanaydi); 1–3 ⭐ — qo'ng'iroq qoladi
  va darhol navbatga chiqadi (`scheduled_at` = hozir). Qo'ng'iroq bahodan
  KEYIN yaratilsa ham shu qoida (`fitToBotRating`).
- Ko'rinadi: buyurtma tafsilotida (mijoz kartasi, web va mobil), mijoz
  sahifasida (o'rtacha, soni, oxirgi 5 tasi izohi bilan —
  `customers.findOne` → `ratings`), sifat qo'ng'irog'i kartasida va
  tarixida («Botda baholadi»). Yulduzlar — `RatingStars`.
- Izoh HAMMA bahoda: 1–3 da so'raladi, 4–5 da «Rahmat» ostida ixtiyoriy
  «✍️ Izoh qoldirish» (`rcm:`). Yuqori bahoning izohi jurnalga ikkinchi
  «baholadi» yozuvini qo'shmaydi.
Guard: `follow-ups/quality-bot-rating.spec.ts`.
**«Sifat nazorati» — bitta sahifa, uch bo'lim; shikoyat — ISH** (2026-11-22,
rahbar bilan kelishilgan; kodni tekshirib topilgan kamchiliklar: shikoyatda
mas'ul ham holat ham yo'q edi, bitta shikoyat ikki xabar berardi, izohsiz
past baho jim qolardi, raqamlar davrga qaramasdi va 4 ⭐ «rozi» edi). Menyuda
bitta «Sifat nazorati» (`/follow-ups/quality`), ichida `QualityTabs`:
Qo'ng'iroq navbati · Shikoyatlar (`/follow-ups/complaints`, `ComplaintsPanel`)
· Natijalar (`/follow-ups/quality-results`, `QualityResultsPanel`).
- **Shikoyat** — `quality_complaints` (`QualityComplaint`, migratsiya
  `1793590000000` — oxirgi 30 kundagilarini asl vaqti bilan ko'chiradi),
  `QualityComplaintsService`, `/quality-complaints/*`. Bitta buyurtmaga bitta
  ochiq (qisman unikal indeks). Ikki manba IDEMPOTENT: `openFromBot`
  (`CUSTOMER_RATED` hodisasidan, `QualityFollowUpHandler`) va `openFromCall`
  (sifat qo'ng'irog'ida «norozi»); ikkinchi manba shu shikoyatga qo'shiladi.
  Xabar: botdan — router'ning `customer_rating_low` i (havolasi shikoyatga),
  qo'ng'iroqdan YANGI ochilsa — `quality_complaint` faqat rahbar va menejerga
  (`supervisors`; ilgari hamma operatorga ketardi). 24 soat yechimsiz —
  bitta yig'ilgan `quality_complaint_overdue` (`remindStale`).
- Izohsiz 1–3 ⭐ — 30 daqiqadan keyin hodisa izohsiz yoziladi
  (`CustomerRatingService.finalizeSilentLowRatings`); kech kelgan izoh
  ikkinchi «baholadi» yozmaydi (`isLogged`).
- Mas'ul (rahbar/menejer belgilaydi) va YECHIM: `rewash` · `discount` (pul
  yozuvi avtomatik EMAS — matn shuni aytadi) · `apology` · `unfounded`
  (izoh majburiy); qayta ochish sababi bilan. Shikoyatda buyurtma
  ijrochilari (`staffOf`: ish jurnali + olib kelgan/yetkazgan haydovchi).
- Sifat qo'ng'irog'i: sabab — botdagi bilan BITTA ro'yxat (`RATING_REASONS`,
  `reason_category`); botdagi sabab kartada; oxirgi 30 kunda yakunlangan
  sifat qo'ng'irog'i bo'lgan mijozga yangi qo'ng'iroq YO'Q (past baho
  bundan mustasno); «Javob bermadi» — birinchisida ertaga yana urinish,
  ikkinchisida yopiladi.
- Natijalar (`stats`, davr bo'yicha): bitta 1–5 shkala, «rozi» = 4–5 (pastdagi
  «buyum va ulush» bandi; botda baholangan buyurtmaning qo'ng'irog'i ikki marta sanalmaydi; qo'ng'iroq yakunlanganda `operator_id` yoziladi),
  sabablar, yechimlar, hal qilish vaqti, xodim kesimi (ishlagan buyurtmalari
  va ulardan nechtasiga shikoyat; < 5 da foiz emas son).
**Shikoyat qachon aytilsa — o'sha paytda; buyum va ulush bo'yicha** (2026-11-22,
chizmalar «Mijozlar natijalari» kanvasida: Etiroz-yollari, Shikoyat-buyum, Xodim-kesimi):
- **Bitta 1–5 shkala hamma joyda** — bot, operator qo'ng'irog'i (`RatingScalePicker`,
  `customer_follow_ups.rating`, yozuvlar botniki: Hammasi a'lo … Qoniqarli … Shikoyatim
  bor), 1–3 — shikoyat. Natija: «rozi» = 4–5, o'rtacha baho, taqsimot; eski
  «rozi/o'rtacha/norozi» qo'ng'iroqlar 5/3/2 deb sanaladi.
- **Topshirishda e'tiroz** (`HandoverCheckFields` + `use-handover-check`; haydovchi
  «Yetkazildi», sexdan beruvchi «Mijoz olib ketdi», usta yakunlash oynalari):
  «E'tirozi bor» → `POST /quality-complaints/staff` (`kind: handover`) — shikoyat DARHOL,
  kutilayotgan sifat qo'ng'irog'i `cancelled`. **«Hammasi joyida» HECH NARSANI yopmaydi**
  (`handover-ok` — faqat `orders.handover_check`): xodimning so'zi mijozniki emas, aks holda
  haydovchi o'z kechikishi/muomalasi haqidagi e'tirozni yashirardi. Keyin shikoyat chiqsa —
  `handover_said_ok` (shikoyatda sariq belgi, «Kimning ishiga» da «Joyida» degan» ustuni).
  Tanlov majburiy emas; huquq servisda (`staffOrder`: haydovchi/usta faqat o'z buyurtmasi).
- **Operator «Shikoyatni qayd etish»** — buyurtma sahifasi «Amallar» (`RecordComplaintDialog`,
  `kind: manual`, faqat ofis).
- **Bot:** past bahoda bir nechta buyum bo'lsa «Qaysi buyumda muammo?» (`rit:` →
  `orders.customer_rating_item_ids`, shikoyat shundan oladi); «Buyurtmalarim» da (bitta
  buyurtma kartasi va ro'yxat ostida) «⚠️ Shikoyat qilish» (`cmp:` / `cmpl`, 30 kun ichida
  yakunlangan) — baho qo'ygandan keyin ham: baho 1 ga yangilanadi va «Shikoyatim bor» yo'li;
  `isLogged` faqat SHU bahodan keyingi hodisani sanaydi (`created_at >= customer_rated_at`).
  Asosiy menyuga tugma ATAYLAB qo'shilmagan (8 tugma allaqachon yarim ekran).
  **Mini App ham shu yo'l:** past bahoda (bir nechta buyum bo'lsa) «Qaysi buyumda
  muammo?» chiplari (`itemIds` → `setItems`), baho qo'yilgan buyurtmada «Shikoyat
  qilish» (`POST /customer-app/orders/:n/complaint` → `startComplaint`, sabab va
  izoh birga; bo'sh shikoyat rad — bahoni bekorga 1 ga tushirmasin; `canComplain`
  — yakunlangan, 30 kun). Buyum id'si faqat SHU buyurtmaning tirik buyumidan
  (`ownItemIds`).
- **Qo'ng'iroq vaqti — sozlama** `quality_call_delay_hours` (1–72, odatiy 18 → ertasi kuni;
  `qualityCallTime`): `quality_call_hour` endi «eng erta soat», 20:00 dan keyin — ertasi kun.
- **Kimning ishiga** — sof qoida `follow-ups/quality-attribution-rules.ts`
  (`attributeComplaints`): buyum ko'rsatilsa faqat o'sha buyum ishtirokchilari, rol ichida ish
  jurnali ULUSHI bilan (ish haqi bilan bitta manba); sabab → rol (`REASON_ROLES`: dog' —
  yuvgan, shikast — yuvgan va qadoqlagan, kech — haydovchilar, muomala — yetkazgan va usta,
  narx — hech kim, boshqa — hamma); haydovchi — buyurtma bo'yicha. Bo'limlar Yuvish /
  Qadoqlash / Haydovchi, < 5 ishda foiz emas son, jamoa o'rtachasi bilan. Jazo emas — signal.
Guard: `follow-ups/quality-attribution-rules.spec.ts`, `common/utils/business-time.util.spec.ts`.
Guardlar: `follow-ups/quality-complaints.int.spec.ts`, frontend
`modules/quality-complaints/quality-complaints.spec.ts`.
**Baho tugmalari — YOZUVLI, har biri qatorda** (2026-11-21, rahbar Oqtepa
botini ko'rsatgan): «Hammasi a'lo ⭐⭐⭐⭐⭐» … «Yoqmadi ⭐⭐», «Shikoyatim
bor» (= 1), eng yaxshisi tepada (`ratingKeyboard`, `CUSTOMER_COPY.rateLabel`).
Ilgari bitta qatorda «1⭐ … 5⭐» edi — «3» ma'nosi noma'lum, tugmalar mayda.
Yuz emojisi ATAYLAB yo'q (vazmin bot). Tugmalar tilga bog'liq — xabarda
`replyMarkupRu` (`TelegramChannel.localized` mijoz tiliga qarab tanlaydi).
Past bahodan keyin SABAB tugmalari (`RATING_REASONS`: kech olib kelishdi,
dog'/hid, shikastlangan, muomala, narx, boshqa — `rrs:` callback,
`CustomerRatingService.setReason`, `orders.customer_rating_reason`,
migratsiya `1793570000000`) + «O'tkazish»; yozib yuborsa ham izoh
qabul qilinadi. Sabab rahbar xabarida («Sabab: …», `data.ratingReason` →
`ratingReasons.*`), «Natijalar» dagi «Past baho sabablari» va AI
`lead_results` da. Guard: `telegram-bot/rating-buttons.spec.ts`,
`telegram-bot/customer-rating.int.spec.ts`.

**To'lov** — «Hisobim» ostida faqat summasi YAKUNIY buyurtmalar
(`PAYABLE_STATUSES`: qadoqlangan va keyingi) va faqat onlayn Click sozlangan
korxonada. `createOrderClickCheckout(…, actor = null)` — mijozning o'zi;
avans mijozga yopiq. Qaytish manzili — bot (`t.me/...`), xodim sahifasi emas.

**Xodimning Click havolasi botga** (`CustomerPayLinkService`,
`GET|POST /payments/:paymentId/click/bot-share`). Haydovchi avans yoki
to'lov havolasini ochganda u faqat uning ekranida (QR) turardi — bot
bundan bexabar edi («Hisobim» faqat qadoqlangan buyurtmani ko'rsatadi).
Endi Click oynasida «Mijozga botda yuborish» (web `ClickPayLinkBlock`,
mobil `PendingClickPaySheet`) — faqat yuborib BO'LADIGAN holatda
(korxona boti bor, mijoz unga ulangan, havola amalda; aks holda tugma
chizilmaydi). AVTOMATIK yuborilmaydi: summani xodim mijoz bilan kelishadi.
**Tugma havolani emas, BUYURTMANI olib yuradi** (`cpay:<orderId>`):
summani o'zgartirish YANGI to'lov yozuvi yaratadi, URL tugmasi eski
summaga olib borardi. Bosilganda bot AMALDAGI havolani beradi
(pastdagi «Bitta to'lov so'rovi»). Ruxsat havola
yaratish bilan bir xil; haydovchi/joyida yuvuvchi — faqat o'ziga
tayinlangan buyurtmada. Guard: `telegram-bot/customer-pay-link.spec.ts`.

**Bitta to'lov so'rovi — summani XODIM belgilaydi, mijoz uni AYNAN oladi
(MUHIM).** Botdagi BARCHA to'lov tugmalari — «Hisobim → To'lash» (`pay:`)
va xodim yuborgan so'rov (`cpay:`) — bitta funksiyadan o'tadi
(`TelegramCustomerFlowService.sendPayLink`): mijoz hozir to'layapti →
«to'lov jarayonda»; ochiq havola bor → o'sha, o'zgarmay (summa qoldiqdan
kam bo'lsa «Buyurtma qoldig'i» ham yoziladi); yo'q va summa yakuniy →
butun qoldiqqa yangisi; aks holda «amalda emas». Ilgari ikki tugma ikki
xil ishlardi va «To'lash» haydovchining «20 000 Click, qolgani naqd»
havolasini butun qoldiqqa QAYTA YOZARDI: haydovchining QR'i Click'da summa
mos kelmay rad etilar, kelishuv jimgina buzilardi. Qaror serverda, qulf
ostida: `createOrderClickCheckout` aktorsiz (mijoz) chaqirilsa ochiq
havolani tegmay qaytaradi. **Yagona istisno — mijozning ATAYLAB tanlovi:**
havola qoldiqdan kam bo'lsa botda IKKI tugma — «💳 20 000 so'm to'lash»
(kelishilgan qism) va «Hammasini to'lash · 268 000 so'm» (`payall:`,
`customerFullBalance`), ikkinchisi o'sha havolani butun qoldiqqa
almashtiradi. Aks holda unutilgan qismli havola mijozni ikki marta
to'lashga majburlardi. Mijoz to'lov tasdiqlayotgan (Prepare) havolaga hech
qaysi yo'l tegmaydi. Guard: `telegram-bot/customer-pay-flow.spec.ts`.

**Ochiq havola ≠ «to'lov kutilmoqda» (MUHIM).** Mijoz botda «To'lash»ni
bosib to'lamay qo'yishi odatiy, havolaning esa muddati yo'q. Ilgari
bunday havola haydovchining yakunlash oynasini QULFLARDI (naqd va qarz
yopiq, tasdiqlash to'silgan) va kartada «Click to'lovi kutilmoqda» deb
turardi. Endi backend havola holatini beradi (`onlineClickLinkState`:
`inProgress` — Click Prepare o'tgan, mijoz AYNAN HOZIR to'layapti;
`byCustomer` — botdan ochilgan), ekran esa BITTA sof funksiyadan o'qiydi
(`modules/payments/utils/click-link-state.ts`, web va mobil):
- qulf faqat `inProgress` da (`clickLinkBlocksCollection`) — faqat o'shanda
  naqd olish ikki marta to'lov bo'lishi mumkin;
- shunchaki ochiq havolada naqd va tasdiq OCHIQ: server yakunlashda
  tayyorlanmagan havolani yopadi (`cancelUnpreparedOnlineOrderClicks`),
  naqdda qoldiqqa moslaydi (`fitClickLinksToBalance`), Prepare'da esa
  `reconcileClickLink` ortiqcha to'lovni rad etadi;
- sarlavha rost (`clickLinkLabelKey`): «Mijoz botda Click havolasini
  ochgan — hali to'lamagan» / «Mijoz hozir Click orqali to'layapti».
Guard: `modules/payments/utils/click-link-state.spec.ts`.

**Portfolio — «Ishlarimiz» (oldin / keyin).** Rahbar «Sozlamalar → Mijoz
boti → Ishlarimiz» da (`CustomerBotPortfolioCard`) juftlik joylaydi: oldin
va keyin rasmi, ixtiyoriy nom va xizmat, «Botda» o'chirgichi, tartib.
Jadval `portfolio_items`, modul `modules/portfolio` (`/portfolio`, faqat
rahbar), ko'pi bilan `PORTFOLIO_MAX_ITEMS` (60). **Buyurtma rasmlaridan
OLINMAYDI va bu ataylab** — foydalanuvchi: «portfolio joylash uchun qism
bo'lsa bo'ldi»; mijoz gilamining surati uning roziligisiz reklamaga
chiqmasin.
- Rasm serverda kichraytiriladi va METADATA o'chiriladi
  (`savePortfolioPhoto`, `withMetadata` YO'Q): `/uploads` ochiq, telefon
  suratidagi GPS mijoz uyini ko'rsatardi. Yozuvga faqat o'z korxonasi
  papkasidagi fayl qabul qilinadi (`ownPhoto`).
- Bot: ish bor bo'lsa menyuda «🖼 Ishlarimiz» (Narxlar yonida, qatorda 2 ta)
  → oxirgi 5 ta birlashtirilgan «OLDIN | KEYIN» rasm albom bo'lib
  (`combinedPhoto`, `sendMediaGroup`) + «Hammasini ko'rish» `web_app`
  tugmasi `/tg/<id>/works` ga.
- Mini App: bosh sahifada lenta, `works` ekranida surgichli solishtirish
  (`CompareSlider`); xizmat bog'langan bo'lsa narx va «Shunday buyurtma
  berish» (`new?service=` — xizmat oldindan tanlanadi). Ma'lumot
  `catalog.portfolio` da, faqat `published` va faol xizmat bilan.
Guard: `modules/portfolio/portfolio.spec.ts`.


**Mijoz ko'radigan qoldiq = SERVER qoldig'i — kutilayotgan kechish ham
ayiriladi (MUHIM).** Limitdan oshgan kechish rahbar tasdig'iga ketadi va
`waived_amount` ga hali yozilmaydi, lekin qarz va Click havolasi uni
ayirib hisoblaydi (`orderRemainingBalance`, `PENDING_WAIVER_SUM_SQL`).
Ilgari bot va Mini App faqat `waived_amount` ga qarardi: bosh sahifada qarz
260 000, buyurtma ichida 268 000, havola esa «qisman» deb o'ylanib ortiqcha
«Hammasini to'lash · 268 000» tugmasi chiqardi (foydalanuvchi topgan).
Endi mijozga ko'rsatishdan oldin buyurtma NUSXASIGA kutilayotgan kechish
qo'shiladi — `telegram-bot/customer-balance.ts` → `withPendingWaivers`
(chek «Kechish» qatorini ko'rsatadi, «tasdiq kutilmoqda» deyilmaydi; rad
etilsa server qayta hisoblaydi). Mijozga qoldiq ko'rsatadigan yangi joy
yozsang shu funksiyadan o'tkaz. Guard: `customer-pay-flow.spec.ts`.

**Mijozga chegirma va kechish — BITTA «Chegirma» (MUHIM).** Mijoz uchun
ikkalasi ham «kamroq to'layman», «Kechish» / «Списано» esa ichki
buxgalteriya so'zi («списано» — «qarz hisobdan chiqarildi» deb o'qiladi).
Ilgari «Kechish» qatori «Yakuniy summa»dan YUQORIDA turib, unga kirmas edi
(200 000 − 20 000 − 10 000 ≠ 180 000). Endi qoida BITTA sof funksiyada —
`telegram-order-format.ts` → `customerTotals`: Yakuniy summa = jami −
kechish, Chegirma = Xizmatlar jami − Yakuniy summa, qoldiq = Yakuniy summa
− to'langan. Foiz («Chegirma (5%)») faqat chegirmaning yolg'iz manbai
bo'lsa. Qo'llanadi: bot buyurtma kartasi va ro'yxati, Mini App (bosh
ekran, chek), yopilish xabari («Jami» kutilayotgan kechishsiz —
`debt` dan farq bilan topiladi). XODIM interfeysida ikkalasi ALOHIDA
qoladi (hisobot, javobgarlik, rahbar tasdig'i). Guardlar:
`telegram-order-format.spec.ts`, `notification-customer-journey.spec.ts`.

**«Hisobim»da ikki raqam ALOHIDA:** `debtBalance` (yopilgan buyurtmalar
qarzi) va ochiq buyurtmalar qoldig'i. Qo'shilsa mijoz hali olmagan gilami
uchun «qarzdor» bo'lib ko'rinardi.

**Xarita** — «Aloqa» dagi sex nuqtasi davomat sozlamasidagi sex joyidan
(`attendanceRules.location`). Bu nuqta korxonaning YAGONA joyi: mijozlar
xaritasi («Mijozlar → Xaritada») ham shuni o'qiydi. Ikki joyda tahrirlanadi —
«Sozlamalar → Davomat → Sex joyi» (radius bilan) va «Sozlamalar → Korxona →
Mijozlar uchun aloqa → Xaritadagi joy» (faqat nuqta, `workshopLocation`).
Ikkinchisi `withWorkshopLocation` orqali yozadi: davomat radiusi va boshqa
qoidalar tegilmaydi. Sozlamalar formasi bitta va har saqlash hammasini
yuboradi, shuning uchun nuqta faqat shu formada O'ZGARTIRILGANDA ketadi
(`workshopLocationTouched`) — aks holda davomatda keyin o'zgartirilgan joy
eski qiymat bilan bosilardi. Ilgari joy faqat davomat telefon usuli yoniq
bo'lganda kiritilardi va davomatsiz korxona xaritada ko'rinmasdi.

**Qo'shimcha aloqa — `companies.contact_links`** (JSONB,
`common/settings/contact-links.ts` → `sanitizeContactLinks`): asosiy
raqamdan tashqari ko'pi bilan 3 telefon va ijtimoiy tarmoqlar RO'YXATI
(`socials: [{kind, handle}]`). Asosiy raqam va manzil avvalgidek
`customer_phone` / `address` da.
- **Tarmoqlar — qat'iy maydon EMAS, «Tarmoq qo'shish» ro'yxati**
  (`SOCIAL_KINDS`: Telegram, Instagram, Facebook, YouTube, TikTok,
  veb-sayt; har tur bir marta, korxona qo'shgan tartibda). Qat'iy
  maydonlarda ko'pchilik korxonada bo'sh maydon turib formani shishirardi;
  foydalanuvchi variant bilan qo'shishni so'ragan. Eski shakl
  (`telegram` / `instagram` maydonlari) o'qishda ro'yxatga o'tadi.
- **Havola emas, NOM saqlanadi** (`@nom`, `t.me/nom`, to'liq havola —
  hammasi nomga keltiriladi), URL serverda yasaladi (`socialUrl`): erkin
  URL qabul qilinsa mijoz botida korxona nomidan istalgan saytga havola
  chiqardi. Veb-sayt — faqat domen (+ yo'l), doim `https://`.
- **Botda tarmoq MATNDA yozilmaydi, faqat URL tugmasi** (`socialButtons`,
  qatorda 2 ta): Telegram matndagi `@nom` ni Telegram akkaunti deb havola
  qiladi — `@navoiy.gilam` (Instagram) begona Telegram profiliga olib
  borardi. Telefonlar kartada HAR BIRI o'z qatorida, `+998 90 123 45 67`
  shaklida (`prettyPhone`) — vergul bilan tizilganda o'qilmasdi.
- Kiritish — «Sozlamalar → Korxona» dagi ALOHIDA «Mijozlar uchun aloqa»
  kartasi (`CustomerContactCard`). Har qator BIR XIL shaklda — chapda
  belgi va nom, o'rtada TO'LIQ kenglikdagi maydon, o'ngda olib tashlash.
  Yonidagi «bot ko'rinishi» ATAYLAB yo'q: sinab ko'rilgan, maydonlarni
  yarmigacha siqib qo'yardi va foydalanuvchi uni keraksiz deb topgan. Telefonlar BITTA ro'yxat: birinchi qator asosiy
  (`customer_phone`), qolgani `contact_links.phones`; manzil ham shu
  kartada. «Korxona» kartasida faqat nom, logo va `phone` — bu CLEANET
  bilan aloqa raqami (obuna/to'lov), mijozga ko'rsatilmaydi. Ilgari bitta
  sahifada uch xil telefon maydoni turardi.
- Forma shakli web va mobil uchun BITTA (`contact-links-form.ts`; mobil
  tarmoqlarni tahrirlamaydi, lekin saqlashda bo'shatib yubormasin).
- Kabinet «Aloqa»: katta kartalar faqat asosiy amal (qo'ng'iroq, yo'l),
  tarmoqlar — ixcham dumaloq ikonkalar qatori (ulashish panelidek),
  ro'yxatda takrorlanmaydi; Telegram `openTelegramLink` bilan ilova
  ichida. Ikonkalar BITTA joyda — `components/common/social-icons.tsx`
  (lucide'da brend ikonkalari yo'q).
Guardlar: `common/settings/contact-links.spec.ts`,
`telegram-customer-format.spec.ts`.

Guardlar: `telegram-customer-format.spec.ts`, `telegram-customer-copy.spec.ts`,
bildirishnoma guardlari (yangi turlar to'rt tilda),
`notification-activity-coverage.spec.ts` (`customer-rating.service.ts`
yozuvchi sifatida ro'yxatda).


## Mijoz botida AI — faqat GAPIRADI, hech narsa yozmaydi

Foydalanuvchi bilan kelishilgan (2026-11-13). 1-bosqich (erkin matnga
javob) va 2-bosqich (suhbatdan buyurtma so'rovi) QILINGAN. 3-bosqich (jonli
operator chati) — foydalanuvchi «hozircha qilma» degan (2026-11-14).
- **2-bosqich — qoralama, MAVJUD tasdiqlash kartasi.** `intent = order` va
  mijoz ulangan bo'lsa model `order*` maydonlarini qaytaradi, server
  tekshiradi (`judgeOrderPrefill`: xizmat katalogda va o'sha turda; «bugun /
  ertaga» mijozning O'Z so'zida — `TODAY_RE`/`TOMORROW_RE`; manzil mijoz
  yozgan matnning ICHIDA, aks holda tashlanadi), bot esa
  `TelegramCustomerFlowService.startOrderFromAi` → `askConfirm` — oddiy
  oqimning kartasi va to'siqlari (buyurtma o'chiq, to'silgan chat, ochiq
  so'rov). Yuborish faqat «Yuborish» bilan, `submit` orqali. **Istakning
  o'zi karta EMAS** (foydalanuvchi rad etgan, 2026-11-18: «gilam
  yuvdirmoqchi edim» ga AI «nechta?» deb so'rab turib karta chiqarardi):
  karta faqat mijoz OCHIQ so'raganda («olib keting», «rasmiylashtiring»,
  oxirgi xabar «ha» — `ORDER_GO_RE` / `ORDER_YES_RE`) yoki xizmat aniq VA
  tafsilot aytilganda (son/o'lcham, manzil, kun). Aks holda AI bitta savol
  beradi, ostida «Buyurtma berish» tugmasi; matn «tayyorladim» desa —
  `order_text` bilan qayta yozdiriladi. Izoh — mijozning shu suhbatdagi
  xabarlari (`orderComment`, salom va «ha» siz; javob olmagan savollar ham —
  `customerWords`), oxirgisi emas. Saqlangan joy kartada manzil matni
  bilan. Tafsilot = o'lcham yoki SON («2 ta»), har qanday raqam emas
  («soat 18»). Kun mijozning oxirgi xabaridan ham («ertaga» — model
  'agree' desa ham). Karta ochiq turganda yozilgan «ha», «yuboring»,
  «да» — «Yuborish» bosilgani (`confirmByText`, `CONFIRM_YES_RE`):
  ilgari matn AI ga ketib, yana yangi karta chizilardi.
- **Jonli suhbat sinovi — `npm run ai:dialogs`** (`backend/scripts/customer-bot-dialogs.ts`,
  `-- --only <nom>`): haqiqiy model bilan ko'p qadamli ssenariylar (istak →
  tafsilot → «ha», narx, rus/kirill, shikoyat, manipulyatsiya, ochiq so'rov,
  har xil o'lcham), `CustomerBotAiReplyService.reply` orqali; oylik $
  chegarasi sinovda o'chiriladi, chatlar `__eval_` — oxirida o'chadi.
  Prompt yoki model o'zgarsa ishga tushirib suhbatni O'QIB tekshir.
  2026-11-18 sinovida topilib tuzatilgan: har xil o'lchamlar bitta o'lcham ×
  son bo'lib hisoblanardi (`sizes` → `parts`, «3 × 4 + 2 × 3 = 18 m²»; har
  o'lcham mijoz so'zida bo'lmasa yoki oxirgi xabardagi o'lcham hisobda
  bo'lmasa hisob tashlanadi — `groundedEstimate`); «qabul qildik» yolg'on
  da'vosi (`claim` — faqat so'rov oti / 1-shaxs fe'li; «Buyurtma qabul
  qilindi» — HOLAT nomi, o'tadi); ochiq so'rovli mijozdan qayta savol
  (`open_request`); operator izohi ikki marta; «robotmisan?» ga «yo'q» —
  endi HALOL «AI yordamchiman». Ikkalasi ham `CUSTOMER_AI_RETRYABLE`. Manzil yozilmasa kartadagi saqlangan joy. Mehmon —
  oddiy oqim (kontakt). Ikkinchi yangi oqim YOZILMAGAN — ataylab.
- **Mijoz AI borligini qayerdan biladi** (`aiChatOn` = sozlama VA super
  admin o'chirgichi): yozish maydonidagi «Savolingizni yozing…»
  (`input_field_placeholder`, eng ko'rinadigan joy), salomlashuv, «Bog'landingiz»
  va «Yordam» da MISOLLI qator (`aiHintLine`). /start dan keyin raqam
  kutilayotganda raqamga o'xshamagan matn — AI javobi («raqam noto'g'ri»
  emas). AI o'chiq korxonada hech biri chiqmaydi.
- Gemini 3 da `lowThinking` (`thinkingLevel: low`) — o'lchangan: o'ylash
  tokeni ~3 marta kam, javob tezroq; 2.x modelga yuborilmaydi (400).
- Kirish — `TelegramCustomerBotService.answerFreeText`: tugma, buyruq va
  oqim bo'lmagan matn. AI o'chiq / kalit yo'q / javob rad etildi — eski
  «Tushunmadim». Sozlama `customer_bot_settings.ai` (`enabled`, standart
  O'CHIQ — pul; `faq`), «Sozlamalar → Mijoz
  boti → AI javoblari» (`CustomerBotAiCard`). Super admin `ai_enabled` ustun.
- **Modul aylanasi:** bot moduli `AiAssistantModule` ni import qila OLMAYDI
  (davomat/obuna → `CompaniesModule` → `TelegramBotModule`). Yo'nalish
  teskari: `CustomerBotAiModule` ishga tushganda `CustomerBotAiBridge` ga
  o'zini yozadi. Bot tomoni (`customer-bot-ai-reply.service.ts`) ma'lumot
  yig'adi va javobni chizadi, AI tomoni (`modules/customer-bot-ai`) —
  chegara, xotira, model, tekshiruv, sarf, jurnal.
- **Ma'lumotni kod beradi** (`factsText`): korxona, katalog, va FAQAT shu
  chatga ulangan mijozning ochiq buyurtmalari/qarzi (matnlar bot bilan bir
  manbadan). Mehmonga shaxsiy ma'lumot yo'q. Shuningdek: hozirgi Toshkent
  vaqti va «hozir ochiqmi» (`tashkentNowText`, `customerSchedule` — pastda),
  xizmat
  hududi radiusi (faqat ishlaydigan hudud), to'lov usullari, korxonaning o'z
  matni (salomlashuv + bot tavsifi, `aboutText`; aksiya faqat shundan
  aytiladi) va har ochiq buyurtmaning vaqti — bot kartasidagi qator bilan
  BIR manba (`customerScheduleFact`). Xizmat haqida (nima kiradi, dog',
  quritish) AI faqat ikki manbadan gapiradi: xizmat TAVSIFI
  (`services.description`, «Xizmatlar» formasida, migratsiya
  `1793350000000`) va korxonaning SAVOL-JAVOBLARI (`customer_bot_settings.ai.faq`,
  ≤ 30 ta, bitta tilda — model o'giradi; «Mijoz boti → AI javoblari»
  kartasida). Ularda yo'q savol — «operator aniqlaydi».
- **Javob tili — mijoz XABARIDAN, bot tilidan emas** (`detectReplyLang`:
  rus, o'zbek lotin, o'zbek KIRILL — ў/қ/ғ/ҳ va so'zlar bo'yicha; harfsiz
  xabarda suhbatdagi oldingi xabar, keyin bot tili). Boshqa yozuvdagi javob
  rad etilib qayta yoziladi (`language`). Karta va tugmalar javob tilida
  (`withBotLocale`); o'zbek kirillda karta lotinda qoladi (bot matnlari
  faqat uz/ru). Ilgari ruscha yozgan mijozga o'zbekcha javob berilardi.
- **Dam olish kuni ham so'rov QABUL QILINADI — mijozga bugun nima
  bo'lmasligi va eng erta qachon aytiladi** (foydalanuvchi bilan kelishilgan,
  2026-11-17). Jadval BITTA sof funksiyada — `common/settings/customer-schedule.ts`
  → `customerSchedule`, lekin IKKI savol ALOHIDA: (1) OPERATOR qachon javob
  beradi — bot ish vaqti (`customer_bot_settings.hours`), bayramda yopiq
  (`openNow`, `next`, sabab `closedReasonText`, jumla `operatorCallText` —
  soatsiz ham grammatik); (2) OLIB KETISH qaysi kun mumkin — sex kalendari
  (`attendance_rules.workDays/holidays`; `canToday` / `canTomorrow` /
  `earliestPickup`, izoh `pickupLimitText`). Birlashtirilsa operator yakshanba
  ishlaydigan, sex dam oladigan korxonada «yopiq» deyilardi. Biri kiritilmagan
  bo'lsa ikkinchisidan; ikkalasi ham yo'q — noma'lum, hech narsa taqiqlanmaydi.
  Qo'llanadi: «Qachon?» qadami (bo'lmaydigan kun tugmasi YO'Q, nega va eng
  erta kun izohda, «Ertaga (dushanba)»), «So'rov yuborildi» xabari, «Aloqa»
  dagi «hozir ochiq», AI ma'lumoti (`closedNote`, `pickupNote`; «so'rov HOZIR
  HAM qabul qilinadi») va so'rovning o'zi: bo'lmaydigan kun (eski tugma,
  Kabinet, AI qoralamasi) `CustomerBotRequestService.submit` da `feasibleWhen`
  bilan «qo'ng'iroqda kelishiladi» ga tushadi. AI raqam tekshiruvida hozirgi
  vaqt qatori manba EMAS («14:20» da «20% chegirma» o'tmasin). Yangi joyda
  «hozir ochiqmi» kerak bo'lsa SHU funksiyani chaqir, `isWithinCustomerHours`
  emas (u bayram va sex kalendarini bilmaydi). Kabinet formasi hali «Bugun»
  ni yashirmaydi — server tushiradi. Savol-javoblarni bilmaydigan eski mijoz
  saqlasa `keepStoredFaq` saqlanganini qoldiradi.
- **Narx — Air Canada qoidasi** (bot aytgani korxona va'dasi): model summani
  YOZMAYDI, faqat `estimateServiceId` + o'lcham qaytaradi, summani server
  hisoblaydi (`estimateTotal`) va «yakuniy summa o'lchangandan keyin»
  kartasi qo'shiladi. Javobdagi har raqam ma'lumotda yoki mijoz xabarida
  bo'lishi shart (`ungroundedNumbers`), havola rad — aks holda shablon.
  Ruxsat manbalari: ma'lumot, mijoz xabari, mijoz sonlaridan HISOBLANGAN
  ko'paytma (`derivedCustomerNumbers`: «3×4» → 12 — ilgari «3 × 4 = 12 m²»
  javobi rad etilardi; javobda faqat `m²` yonida, aks holda «2 ta 3×4»
  savolida «24 soat» va'dasi o'tardi) va shu suhbatdagi avvalgi javoblarimiz
  (jurnalga server taxmini bilan yoziladi — `historyAnswerText`). Katalog
  narxi bilan ko'paytma (jami summa) KIRMAYDI. Rad etilsa model BIR marta
  sababi bilan qayta yozadi (`retryInstruction`, jami 45 s —
  `CUSTOMER_AI_TOTAL_BUDGET_MS`), jurnalda `retried: …`.
  Chegirma, aniq sana — taqiq (prompt) va raqam tekshiruvi ushlaydi.
- **Tugmani server qo'yadi** (`intent` → `ai:*` callback → MAVJUD bo'lim:
  buyurtma, narxlar, aloqa, buyurtmalarim, hisobim — to'lov o'sha yerdagi
  `resolvePayLink` dan). «Operator» — «Aloqa» tugmasi VA
  2026-11-22 dan murojaatga «Operator kerak» belgisi + mas'ulga xabar
  (pastda «Sotuvchi agent»; ilgari navbatga yozilmasdi).
- Chegara (kodda, siljuvchi 24 soat, `customer_bot_ai_messages` dan): chat
  20, mehmon 5, korxona 400 — chat chegarasiga faqat JAVOB OLGAN savol
  (`answered`) sanaladi, yiqilgan/rad etilgani mijozni yemaydi; korxona
  chegarasi har model chaqiruvini sanaydi; chatda jami urinishlar ham
  chegara × 3 bilan cheklangan (`CUSTOMER_AI_ATTEMPTS_FACTOR`). «Yozmoqda…» javob tayyor
  bo'lguncha har 4 s qayta yuboriladi (`AI_TYPING_REPEAT_MS`).
  Cleanet kalitida oylik $ tugasa to'xtaydi.
  Sarf `ai_usage_days` da `AI_CUSTOMER_BOT_USER_ID` qatori
  (`recordCustomerBot`) — xodimlar ro'yxatiga kirmaydi, rahbarga «Mijoz
  boti» qatori. Jurnal — xotira (oxirgi 3 savol, 2 soat) va 30 kunlik iz.
  Javob keshlanmaydi.
- **Kutish 30 s** (`CUSTOMER_AI_TIMEOUT_MS`, `LlmGenerateInput.timeoutMs`):
  Gemini JSON standarti 12 s o'ylovchi modelda uzun o'zbekcha javobga
  yetmasdi — production'da HAR savol «Tushunmadim» bo'lgan. Raqam
  tekshiruvi bosh nollarni e'tiborsiz qoladi (`9:00` = `09:00`).
- **Sabab ko'rinadi** (`customer_bot_ai_messages.detail`, `GET
  /customer-bot-ai/recent`, kartada «Oxirgi savollar»): AI javob bermagan
  har savol sabab kodi bilan (`model:`, `numbers:`, `config:`, `budget:`,
  `facts:`) — serverga kirmasdan topiladi. Ro'yxat bo'sh qolsa — AI umuman
  chaqirilmagan (sozlama). Xato matnida `key=` yashiriladi.
- Jonli sinov production'da (lokal Gemini kaliti bepul, kvotasi tugagan);
  Gemini JSON chaqiruvi endi `maxOutputTokens` ni hisobga oladi (512 da kesilardi).
Guard: `modules/customer-bot-ai/customer-bot-ai-rules.spec.ts` (summa
serverda, asossiz raqam rad, mehmon doirasi, tugmalar, servis faqat o'z
jurnaliga yozadi).
**Sotuvchi agent — ikkala kanalda bir xil (2026-11-22 tahlili).**
- USLUB (`salesStyleRules`) endi Telegram'da ham: avval javob, keyin BITTA
  savol/taklif bilan buyurtma tomon; bir xil taklif ketma-ket takrorlanmaydi;
  e'tirozda tushunish + afzallik; ikkilanishda bosimsiz; boshqa xizmatni
  suhbatda bir marta taklif qilish mumkin. Ilgari faqat Instagram'da edi.
- **«Operator kerak» Telegram'da ham** (`TelegramChatService.handOff`,
  xabar `bot_ai_handoff` — mas'ulga / `forLead`, savol matni bilan):
  AI niyati `operator` (chegirma, shikoyat, bilmaydi), chegara yoki javob
  bera olmasa. Ilgari AI «operator aniqlab beradi» derdi-yu, hech kimga
  xabar bormasdi va murojaat «AI gaplashyapti» da qolardi. Belgi AI'ni
  TO'XTATMAYDI (Instagram qoidasi), `failed`/`limit` keyingi yaxshi
  javobda tozalanadi (`clearAiFailure`).
- **Belgi = «Javob kutmoqda»** (`aiHandoffWaitingSql`, ikkala kanal, AI
  keyin yozgan bo'lsa ham): tugaydi — operator yozsa (belgi tozalanadi),
  belgidan keyin `first_contact_at` / `handled_at`, «AI'ga qaytarish».
  «Olish» tugatmaydi. AI faol bo'lgani uchun avtomatik taqsimlashga
  tushmaydi (u AI suhbatini olmaydi). Javobda `aiHandoffAt` endi yuqori
  darajada (bot ham), ekran `requestState` shundan o'qiydi.
- **Telegram xotirasi — yozishmadan** (`telegram_chat_messages`, 7 kun / 20
  xabar, `buildChatMemory` — Instagram bilan BIR funksiya): operator
  xabarlari «(Operator)» bilan, `operatorSaid`, `continuing` (qayta
  salomlashmaydi). Ilgari AI jurnalidan 2 soat / 3 savol edi. Yozishma
  bo'lmasa — eski jurnal yo'li.
- **Murojaat faqat kerak bo'lsa** (rahbar tanlagan, 2026-11-22;
  `leadNeedOf`): `sales` — buyurtma niyati, narxlar, taxmin, qoralama;
  `human` — operator niyati, AI javob bera olmadi, chegara, AI o'chiq;
  qolgani (buyurtma holati, to'lov, aloqa, salom, «rahmat») — murojaat
  OCHILMAYDI. Ilgari har erkin xabar (`chat.inbound`) murojaat ochardi: xizmat
  savoli voronkaga «keldi» bo'lib tushar va 3 kundan keyin «bog'lanib
  bo'lmadi» — yo'qotilgan lead bo'lib yopilardi. Yozishma baribir saqlanadi
  (`request_id` bo'sh); murojaat keyin ochilsa 7 kunlik murojaatsiz xabarlar
  unga biriktiriladi. Ochiq murojaat bo'lsa yangi xabar avvalgidek unga.
- **Xizmat savolida AI ishni o'zi hal qiladi:** holat va vaqt ma'lumotdan,
  to'lamoqchi bo'lsa «Hisobim» emas DARHOL to'lash tugmalari
  (`flow.payButtons` — «Hisobim» bilan bir qoida, ≤ 3 ta, `pay:` yo'li);
  summasi yakuniy bo'lmagan buyurtma (`payable: false` — `PAYABLE_STATUSES`
  dan tashqari) uchun «o'lchanmoqda, to'lov keyin», onlayn to'lov faqat
  yakuniy summaga. Ochiq buyurtmasi yo'q mijozdan buyurtma raqami
  so'ralmaydi (boshqa raqam bilan bergan bo'lishi mumkin — operator).
  Ma'lumotda yakunlangan buyurtmalar soni — yangi / qaytgan / doimiy mijoz
  (`completedOrders`). Ichki atamalar («tizimda qayd etilgansiz») aytilmaydi.
  Javobdagi «#12» / «№12» — «№ 12» ga keltiriladi. Hozirgi vaqt raqam
  manbai (foiz/muddatni baribir oqlamaydi).
- **Yangi odamning savoli — sotuv** (`leadNeedOf` → `existingCustomer`,
  `isExistingCustomer`): buyurtmasi yo'q odamning oddiy savoli («gilam
  yuvasizlarmi?») ham lead — ilgari faqat narx/buyurtma sanalib, bunday
  potentsial mijoz izsiz yo'qolardi. Salom / rahmat (`SMALL_TALK_RE`) va
  mehmonning «buyurtmam qayerda?» si — lead emas.
- **Instagram ham shu qoidada** (`InstagramAiAgentService.claimLead` /
  `dropIfNotLead`). Tuzilma sababli murojaat qatori birinchi DM'da ochiladi,
  lekin AI yoqiq va matn bo'lsa «yangi murojaat» xabari KECHIKTIRILADI:
  AI javobidan keyin — sotuv bo'lsa `instagram_request` (inbox'ning
  `notifyNewLead`, bir marta, kalit `igLead:<id>`), odam kerak bo'lsa
  `handOff`. Lead bo'lmagan, odam tegmagan murojaat (raqam, reklama, xizmat,
  manzil, izoh, mas'ul yo'q) O'CHIRILADI, yozishma `request_id` siz qoladi va
  keyingi murojaatga biriktiriladi (`store`). Mijoz raqam yozsa yoki
  reklamadan kelsa — lead. AI o'chiq yoki faqat rasm — avvalgidek darhol.
- **Instagram'da to'lov HAVOLASI** (tugma yo'q): `pay` niyatida server
  javob ostiga «To'lash № N · summa: <havola>» qo'shadi
  (`CustomerBotAiReplyService.payLinks` → `payButtons` + `resolvePayLink`,
  botdagi bilan bir qoida, ≤ 3 ta). Model havola yozmaydi (rad).
- Bir xil taxminiy narx kartasi qayta chiqmaydi (`notRepeated` — oldingi
  javobda o'sha hisob bo'lsa). «Sexda yuvamizmi yoki olib ketamizmi?»
  savoli taqiqlangan (bu bitta narsa).
- **Ochiq so'rovni AI BILADI** (`openRequest`, `requestFactsText`): nima
  yuborilgan (xizmat, tur, kun, manzil, izoh), qachon («18-noyabr 10:20» —
  `tashkentWhenText`) va holati (operator hali qo'ng'iroq qilmagan /
  N marta javob bo'lmadi / gaplashgan / qayta qo'ng'iroq vaqti). Manba —
  o'zi yuborgan (bot, Kabinet / Mini App), bo'lmasa BOSHQA kanaldagi ochiq
  murojaati (qo'ng'iroq, Instagram) — bitta odam, bitta murojaat. Ilgari
  faqat «so'rovi bor» deyilardi va «so'rovim nima bo'ldi?» ga javob yo'q edi.
  Ochiq so'rovda: karta va «Buyurtma berish» tugmasi YO'Q (takror so'rov
  ochardi), «Yuborish ni bosing» — rad (`OPEN_REQUEST_RESEND_RE`), «belgiladim
  / qo'shib qo'ydim» — yolg'on da'vo. Qo'shimcha ma'lumot (intent `order`)
  — mas'ulga `telegram_message` (`reply.hadOpenRequest` → `notifyOperator`),
  ya'ni AI'ning «operatorga yetkazdim» gapi rost.
- **Instagram raqam TUZATISHI — server** (`phoneFromMessage`,
  `findUzPhones`): oxirgi RAD ETILMAGAN raqam («76 emas, 77» → 77; ilgari
  birinchisi — xatosi — olinardi), faqat bo'shliq bilan ajralgan ikki raqam
  ham ajratiladi, qisman tuzatish («uzr, oxiri 77» — faqat tuzatish so'zi va
  ma'lum raqam bilan), bir necha xabar ketma-ket. Raqam HAR kiruvchi xabarda
  yangilanadi (`InstagramAiAgentService.syncPhone`, inbox `afterStore`) —
  operator olgan, AI jim murojaatda ham; ilgari faqat AI javob berganda.
- `ai:dialogs -- --channel instagram` — Instagram agenti yo'li (o'sha
  faktlar, `buildChatMemory`, `instagramReplyText`).
- DeepInfra'ga ULANISH uzilsa (vaqt tugashi emas) bir marta darhol qayta
  urinadi — sinovda birinchi so'rov ~10 s da «fetch failed» bo'lardi.
- **Ketma-ket xabarlar — bitta javob** (`aiBusy`/`aiAgain`, chat bo'yicha,
  jarayon XOTIRASIDA — bitta server): javob tayyorlanayotganda kelgan xabar
  yozishmaga tushadi, so'ng BITTA javob hammasiga (javobsiz xabarlar 15
  daqiqa / 5 tagacha; qolmagan bo'lsa model chaqirilmaydi — `'nothing'`).
  AI javobi suhbatga yozishma O'QILGAN payt bilan yoziladi (`readAt`,
  Instagram'da ham) — aks holda o'ylash paytida kelgan xabar javobdan
  oldinga tushib, javobsiz yo'qolardi. Ilgari har xabarga parallel javob
  ketardi.
- **Kichik sonli va'da ham tekshiriladi** (`promiseNumbers`): foiz va
  muddat yonidagi son (≤ 7 bo'lsa ham) va so'z bilan yozilgani («ikki
  soatda», «пять дней») manbada ham FOIZ/MUDDAT bo'lib turishi shart —
  mijozning «2 ta gilam» idagi 2 «2 kunda tayyor» ni oqlamaydi. Bitta so'z ichida lotin
  + kirill («tumanда») — `language` rad, qayta yozdiriladi.
- Joyida narx: ikkala turdagi xizmatda mijoz «joyida» desa (`orderMode`)
  taxmin joyida narxida.
- `npm run ai:dialogs -- --only <aniq nom>` (masalan `chegirma-etiroz`,
  `xotira-operator`) — endi haqiqiy bot yo'li: xabar `chat.inbound` bilan
  yozishmaga, javob `outboundAi` bilan; «OP: …» qatori — operator xabari.
