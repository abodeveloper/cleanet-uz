# Murojaatlar, leadlar, reklama, Instagram

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

**Buyurtma so'rovi — ALOHIDA jadval va sahifa** (`customer_order_requests`,
«Murojaatlar» (2026-11-18 gacha «Botdan so'rovlar»), `/order-requests`, modul `modules/order-requests`).
Avval so'rov qo'ng'iroqlar navbatiga (`customer_follow_ups`) yozilardi:
operatorning o'zi rejalashtirgan qayta qo'ng'iroqlar bilan aralashib,
xizmat/manzil/vaqt bitta o'zbekcha izoh qatoriga tiqilgan va yorliq xom
kalit bo'lib chiqqan edi — foydalanuvchi rad etgan. Migratsiya
`1792670000000` eskilarini ko'chirib, navbatdan o'chiradi. Endi:
- maydonlar TUZILGAN (yuvish turi, xizmatlar `{id,name}` muzlatilgan,
  lokatsiya, manzil, qulay vaqt, izoh) va ekranda alohida, to'rt tilda;
- **«Rad etish» tugmasi YO'Q — QO'NG'IROQ NATIJASI bor** (foydalanuvchi
  bitta «Rad etish» ni rad etgan: u besh xil vaziyatni aralashtirardi va
  mijoz qorong'ida qolardi). Kartada yagona amal «Qo'ng'iroq qilish»: u
  «X hozir qo'ng'iroq qilyapti» belgisini qo'yadi (`calling_*`, 10 daqiqa,
  TO'SIQ EMAS) va natija oynasini ochadi:
  - «Kelishildi» → buyurtma formasi so'rov bilan (`customerId`, `phone`,
    `fulfillmentMode`, `requestId` URL'da); buyurtma saqlanganda
    `converted` O'ZI (`OrderRequestsService.convertForOrder`, sotuv
    qo'ng'irog'i handler'ida) va mijozga «#N buyurtma ochildi».
    **So'rov IZOHGA YOZILMAYDI** — formada tepada ma'lumotnoma
    (`OrderRequestReference`, `GET /order-requests/:id`): xizmat, vaqt,
    manzil, mijoz izohi; mijoz izohi faqat «Izohga qo'shish» bilan
    ATAYLAB o'tadi. Ilgari izoh «Botdan so'rov · … · Olib ketish:
    Qo'ng'iroqda kelishiladi» bilan to'ldirilar va haydovchi/yuvuvchi
    kartasida eskirgan gap qolardi. Manba buyurtma tafsilotida belgi
    («Botdan so'rov orqali ochilgan», `fromOrderRequest`). Guard:
    `modules/order-requests/utils/order-request-href.spec.ts`;
  - «Javob bermadi» → `attempts` + `attempt_log`, mijozga botda xabar;
    `ORDER_REQUEST_MAX_ATTEMPTS` (3) dan keyin `unreachable` + xabar;
  - «Keyinroq» → `callback_at`; vaqt kelganda belgilagan operatorga
    `order_request_callback` (cron, claim kaliti vaqt bilan);
  - «Voz kechdi» → `declined` + `decline_reason` kodi, mijozga
    xushmuomala xabar;
  - «Soxta» → `fake`, chat `ORDER_REQUEST_BLOCK_DAYS` (30) kun to'siladi
    (`blocked_until`; bot «Buyurtma berish» ni ko'rsatmaydi, server ham
    qabul qilmaydi), shu so'rov bilan yaratilgan buyurtmasiz mijoz
    O'CHIRILADI (`customer_id` → SET NULL, ism/raqam nusxasi so'rovda
    qoladi); mijozga hech narsa yozilmaydi. To'siqni rahbar oladi.
  Mijozga xabarlar `meta.textRu` bilan uning tilida.
- Ochiq ro'yxat tartibi: vaqti kelganlar (yangi + vaqti yetgan qayta
  qo'ng'iroq) eng uzoq kutgani tepada, kelajakdagi qayta qo'ng'iroq
  pastda; badge (`counts.due`) kelajakdagilarni sanamaydi;
- `new_customer` — mijoz shu so'rov bilan yaratilgan (vaqtdan taxmin EMAS);
- yangi mijoz faqat Telegram «Raqamni ulashish» (`contact.user_id ===
  from.id`) bilan yaratiladi; bir mijozda bitta ochiq so'rov (advisory
  lock bilan — «Yuborish» ikki marta bosilsa ham);
- **Ro'yxat va natija oynasi:** kartalar ro'yxati 2026-11-19 dan bitta ish
  joyiga almashgan (pastda «Murojaatlar — mijoz bilan ishlashning BITTA
  joyi»). Natija oynasi (`CallDialog`) — 4 katak (Kelishildi / Keyinroq /
  Voz kechdi / Javob bermadi, `OutcomeOptionGrid`), «Soxta» pastda kichik
  havola (kamdan-kam va qaytmas oqibatli);
- **«Qachon» — NIMANING vaqti bilan** (`orderRequests.whenLabel`): sexda
  «Olib ketish», joyida «Usta kelishi». Avval «Qachon: Operator bilan
  kelishadi» / botda «Qachon qulay?» edi va nima so'ralgani tushunarsiz
  edi. Bot savoli ham shunday (`orderAskWhen(mode)`), xodim xabari ham;
- qayta qo'ng'iroq vaqti KUN va SOAT tugmalari bilan (brauzerning xom
  datetime maydoni EMAS);
- oyna NATIJASIZ yopilsa «X qo'ng'iroq qilyapti» belgisi olinadi
  (`DELETE /order-requests/:id/calling`, faqat o'z belgisi) — aks holda
  hech kim gaplashmayotgan mijoz 10 daqiqa «band» ko'rinardi;
- konversiyada mijozga botda «#N buyurtma ochildi» xabari;
- menyu bandi `NavFlags.orderRequests === true` da — 2026-11-19 dan HAR
  korxonada (`useOrderRequestsEnabled`: branding yuklangach; operator
  qo'ng'irog'i va qayta qo'ng'iroqlar ham shu yerda) — mobil bayroq
  uzatmaydi, ekrani hali yo'q (mobilda qayta qo'ng'iroq ro'yxati YO'Q);
- xabar `bot_order_request` — operatorlar bajaruvchi, rahbar/menejer
  kuzatuvchi; operator yo'q bo'lsa rahbar bajaruvchi.
Mijoz o'z so'rovini botdagi «Buyurtmalarim» tepasida ko'radi va bekor
qiladi (`req_x:` callback).
**Bekor qilish SABABI — keyin va ixtiyoriy** (2026-11-23, rahbar bilan
kelishilgan): so'rov DARHOL bekor bo'ladi, so'ng «Nega bekor qildingiz?»
(`rcx:` callback, Kabinetda karta joyida; `CUSTOMER_CANCEL_REASONS`: narx,
vaqt, boshqa joy, hozir kerak emas, xato yubordim + «O'tkazish»;
`setCancelReason` — faqat o'ziniki, bir marta, 1 kun ichida). Majburiy savol
mijozni chatdan haydab, so'rov ochiq qolardi. Voronkada mijoz bekor qilgani
«yo'qotilgan», sababi operator sabablari bilan bitta ro'yxatda; «Xato
yubordim» (`mistake`) voronkaga UMUMAN kirmaydi.
**So'rov QAYERDA to'ldirilgani saqlanadi** (2026-11-22, rahbar: «botning
o'zi kiritdimi yoki mini app'danmi — noma'lum»): `customer_order_requests.via`
(`bot` — botdagi forma, `app` — Kabinet, `ai` — AI suhbatdan tuzilgan
qoralama, mijoz «Yuborish» ni bosgan; eskisida bo'sh — «Telegram», taxmin
yo'q) va `submitted_at` (AI suhbatidan ochilgan murojaatda `created_at` suhbat
boshi). `source` o'zgarmaydi — filtr va voronka bir xil. Kanal yozuvchisi
`BotOrderRequestInput.via` (majburiy). Ekranda: sarlavha
(`requestSourceLabel`), ro'yxat qatori, xabar («Qayerdan: …», `botVia`) va
tarixda so'rov KARTASI (`RequestCardEntry`: buyumlar, tur, qachon, manzil,
izoh — yuborilgan joyida). Xizmat qatorida BUYUM va miqdor, xizmat nomi
faqat farq qilsa (`services[].itemName` so'rovda muzlatiladi;
`requestItemText`, `requestServiceName`). Tanlangan murojaat ro'yxatda yo'q
bo'lsa — qaysi bo'limda ekani (`findOne` → `inboxView`, `NotInListBar`).

**Bitta odam — bitta karta (2026-11-20, «Cleanet mijoz oqimi» 3-bosqichi).**
- Takror karta — `CustomersService.duplicates` (`GET /customers/:id/duplicates`):
  faqat ANIQ mos kelish — raqamlardan biri (asosiy yoki ikkinchi) boshqa
  kartaning raqami, yoki ikkala kartaning murojaatida bitta Instagram akkaunt.
  Kartada sariq «Takror karta bo'lishi mumkin» (`DuplicateCards`).
- Birlashtirish — FAQAT rahbar (`POST /customers/:id/merge`, tasdiq bilan,
  ortga qaytmaydi): ikkinchi kartaning izlari `CUSTOMER_REF_TABLES` (yangi
  `customer_id` ustuni qo'shsang shu ro'yxatga yoz — int-test bazadagi
  ustunlar bilan solishtiradi) bo'yicha ko'chadi, bo'sh maydonlar (ikkinchi
  raqam, ism — ismsiz bo'lsa, manzil, nuqta, Telegram, reklama, so'ralgan
  manba) to'ldiriladi, ikkinchi karta o'chadi, qarz qayta hisoblanadi
  (`syncCustomerDebt`), iz — nazorat jurnali `note: 'merge'` (o'chgan kartaning
  nusxasi bilan). Ikki xil Telegram bog'langan bo'lsa — rad.
- «Aloqa manzillari» uchun alohida jadval ATAYLAB qilinmagan: kartadagi
  «Bog'langan» qatori (`LinkedChannels`) Telegram va murojaatlardagi Instagram
  akkauntlaridan; Instagram yuboruvchisi avvalgi murojaat orqali o'sha odamga
  tushadi (Instagram bo'limi). WhatsApp qo'shilganda qayta ko'riladi.
- Murojaatni berish — `POST /order-requests/:id/assign` (`AssignRequestMenu`):
  operator o'z yoki mas'ulsiz murojaatini, rahbar va menejer istalganini;
  oluvchi — faol operator/menejer/rahbar, unga `order_request_assigned`.
- Vaqti o'tgan «Keyinroq» — `order_request_slow` ogohlantirishiga qo'shilgan
  (`alertSlowFor`): `callback_at` dan sozlangan daqiqa o'tib, undan keyin
  `handled_at` yozilmagan; kalit har yangi vaqt uchun alohida. Sozlama
  (`lead_response_minutes`) o'chiq bo'lsa xabar yo'q.
Guard: `customers/customer-merge.int.spec.ts`,
`order-requests/operator-call-requests.int.spec.ts`.

**IP telefoniya: qo'ng'iroq kartasi va natijasi yozilmagan qo'ng'iroq**
(2026-11-20, «Cleanet mijoz oqimi» 2-bosqichi).
- Kiruvchi qo'ng'iroq bosqichi (chalinyapti → javob berildi → tugadi)
  `TelephonyService.announceIncoming` bilan korxona kanaliga (`kind: 'call'`:
  faqat id, bosqich, holat, operator — mijoz ma'lumoti EMAS, kanalda
  haydovchi ham bor). Ekran (`IncomingCallCard`, `DashboardLayout`) kim
  ko'rishini o'zi hal qiladi (`modules/telephony-call/incoming-call.ts`):
  chalinayotganda operator/menejer/rahbar, javob berilgach faqat javob
  bergan, tugaganda faqat gaplashgan xodimga «natijani yozing»; javobsiz —
  karta yo'q (murojaatga o'zi tushadi). Ma'lumot
  `GET /order-requests/call-context/:callId` dan (huquq bilan).
- Gaplashilgan, natijasi YOZILMAGAN kiruvchi qo'ng'iroq →
  `MissedCallRequestsService.sweepAnswered`: 15 daqiqadan keyin, 6 soat
  ichida, 20 soniyadan uzun suhbat; «yozilgan» = qo'ng'iroqdan keyin shu
  odamning murojaatiga natija (`handled_at` / birinchi bog'lanish) yoki
  buyurtma. Yangi murojaat `source = 'call'`, birinchi bog'lanish BO'SH
  (`inboxWaitingSql` — «Javob kutmoqda»), mas'ul — javob bergan operator,
  xabar yo'q (karta allaqachon aytgan); ochiq murojaat bo'lsa faqat
  bog'lanadi. Ekranda «Gaplashildi, natija yozilmagan». Yangi manba
  qo'shilmagan: operator yozgan `call` da birinchi bog'lanish doim bor.
- Jonli Zadarma bilan sinalmagan (lokal kalit yo'q) — karta brauzerda
  hodisa qo'lda berilib ko'rilgan.
Guard: `order-requests/missed-call-requests.int.spec.ts`,
`modules/telephony-call/incoming-call.spec.ts`.

**Javobsiz qo'ng'iroq → murojaat** (2026-11-18, lead/marketing rejasining
birinchi tez ishi; `LEAD_MARKETING_CONTEXT.md`). Ilgari Zadarma javobsiz
qo'ng'irog'i `missed` bo'lib yozilardi-yu, undan ish chiqmasdi. Endi
`MissedCallRequestsService` (har daqiqa, qoidalar `missed-call-rules.ts`):
- olinadi: kiruvchi `missed`, tugaganiga 3 daqiqadan ko'p va 2 soatdan kam
  (tarixdan tiklangan eski qo'ng'iroq bugun ish bo'lmasin); keyin shu raqam
  bilan JAVOB berilgan qo'ng'iroq bo'lsa (u qayta qildi yoki operator
  qildi) — o'tkaziladi; xodim va korxonaning o'z raqamlari ham;
- `source = 'missed_call'` so'rov; raqamda ochiq so'rov bo'lsa (botdagi
  ham) yangisi OCHILMAYDI — `missed_calls` + 1 va «Mijoz yana qo'ng'iroq qildi» (`missed_call_request_again`, faqat bajaruvchiga). Qulf botdagi
  `submit` bilan BIR (`bot-request:<korxona>:<raqam>`);
- qo'ng'iroq `telephony_calls.order_request_id` bilan ATOMAR egallanadi;
  telefoniya moduli order-requests'ni bilmaydi (navbat jadvalni o'qiydi);
- **notanish raqam ODAM sifatida SAQLANADI** (2026-11-19 qarori — pastdagi
  «Odamlar bazasi va bosqich»): ismsiz (`customers.name_unknown`, ism
  o'rnida raqam), manba `phone`, so'rov `new_customer = true` — «Soxta»
  uni o'chiradi. Cron'da tenant yo'q — odam `attach()` tranzaksiyasida,
  raqam qulfi ostida yaratiladi. `convertForOrder` eski (odamsiz)
  yozuvlar uchun RAQAM bo'yicha ham izlaydi va mijozning HAMMA ochiq
  so'rovini o'sha buyurtmaga yopadi;
- tizim ochgan so'rov mijozga ko'rinmaydi va botdan buyurtmani to'smaydi
  (`CUSTOMER_SUBMITTED_SOURCES` — `pendingRequest`, `submit`,
  `cancelByCustomer`);
- yangi natija `not_order` — ekranda «Boshqa masala» (2026-11-21 gacha
  «Buyurtma emas» — rahbar tushunmagan): yangi buyurtma haqida emas —
  mavjud buyurtma, savol, shikoyat. Busiz operator «voz kechdi»/«soxta» ni
  bosib voronkani buzardi. Mijozga xabar yo'q. Savdo hisobiga UMUMAN
  kirmaydi: «Natijalar» voronkasi, konversiya, tezlik, tahlil topilmalari
  va «Bosqichlar» ustunlari uni chiqarib tashlaydi, «Natijalar» da alohida
  qator (`otherMatters`) aytadi;
- xabar `missed_call_request` (`_new` — notanish raqam), mavzu `followup`.
Guard: `order-requests/missed-call-requests.int.spec.ts`.

**Odamlar bazasi va bosqich — HubSpot «kontakt + deal» naqshi** (2026-11-19,
rahbar bilan kelishilgan; 18-noyabrdagi «mijoz faqat buyurtmada» qarorini
ALMASHTIRADI — rahbar: «qiziqqan odamni o'zimizda olib qolishimiz kerak»).
Har qiziqqan odam `customers` da SAQLANADI va hech qachon yo'qolmaydi
(faqat «Soxta» o'chadi); har qiziqish — unga bog'langan murojaat
(`customer_order_requests`). Bosqich USTUNDA SAQLANMAYDI, buyurtmalardan
hisoblanadi (`common/utils/customer-stage.util.ts`): Qiziqqan (bekor
qilinmagan buyurtmasi yo'q) · Mijoz · Doimiy (3+ yakunlangan —
`RHYTHM_MIN_ORDERS` bilan bir chegara, guard) · Yo'qotilgan (o'z ritmida
qaytmagan — `lapsedByRhythm`, «Tahlil» bilan BITTA qoida; 1,5 yildan
ko'p jim doimiy ham). Bosqichlar kesishmaydi. «Mijozlar» sahifasida
chiplar (`GET /customers/stage-counts` — ro'yxat bilan bir filtr),
ism yonida belgi (oddiy «Mijoz» — belgisiz).
- **«Yangi mijozlar» = BIRINCHI buyurtmasi davrda** (`FIRST_ORDER_SQL`),
  bazaga yozilgan sana EMAS — hisobot (`countNewCustomers`), «Tahlil»
  (`business_day_stats`, migratsiya `1793390000000` yig'indini tozalab
  qayta hisoblatadi) va «jami mijozlar» (`hasOrderSql`) bitta qoidada.
  Yangi «mijozlar soni» yozsang shu util'dan ol. Guard:
  `common/utils/customer-stage.util.spec.ts`.
- **Ismsiz odam** (`name_unknown`): ekranda «Ismi noma'lum», buyurtma
  ISMSIZ ochilmaydi (`orders.service` → «Avval mijozning ismini
  kiriting»; formada ism maydoni — `customerNameUnknown`, server
  `nameUnknownPerson` faqat belgisi bor odamga yozadi). Ism o'zgarsa belgi
  tushadi (raqamni qayta saqlash tushirmaydi).
- **Murojaatda javob tezligi:** `first_contact_at/by_id` — birinchi
  GAPLASHILGAN payt (keyinroq, voz kechdi, buyurtma emas, buyurtma ochildi;
  javob bermagan urinish va «soxta» emas). «Keyinroq» sababi —
  `defer_reason` (`FollowUpDeferReason` kodlari).
- **Operator qo'ng'irog'i = murojaat; sotuv qo'ng'iroqlari BIRLASHTIRILGAN**
  (`OrderRequestsService.recordOperatorCall`, `handleOperatorCall` dan):
  buyurtma — ochiq murojaat «Kelishildi», yo'q bo'lsa `source = 'call'`
  qatori (outbox'dagi `convertForOrder` ikkinchi marta yozmaydi); «Keyinroq»
  — sotuv qo'ng'irog'i EMAS, ochiq murojaat (vaqt + `defer_reason`, eslatma
  murojaatdan); «Rad etdi» — murojaat `declined` (sabab kodlari bir xil).
  Odamda ochiq murojaat bo'lsa yangisi ochilmaydi — o'shanga yoziladi. AI
  «qo'ng'iroq rejalashtir» amali — `schedulePlannedCall`, manba `outreach`
  (hech kim gaplashmagan — birinchi bog'lanish yozilmaydi). «Qo'ng'iroqlar →
  Reja» menyuda YO'Q, `/follow-ups/scheduled` → `/order-requests`;
  «Murojaatlar» endi HAR korxonada (`useOrderRequestsEnabled`). Eski ochiq
  sotuv qo'ng'iroqlari migratsiya `1793400000000` bilan murojaatga ko'chadi
  (o'zi `completed` bo'lib tarixda qoladi). Sifat qo'ng'iroqlari o'z joyida.
  «Murojaatlar» natija oynasida «Keyinroq» sababi majburiy, ismsiz odamga
  ixtiyoriy ism maydoni (`adoptName` — faqat `name_unknown` odamga).
  Guard: `order-requests/operator-call-requests.int.spec.ts`.
- **Odam kartasi** — «Murojaatlar» tabi (`CustomerRequestsCard`,
  `GET /order-requests/customer/:id`; kassir ko'rmaydi), sarlavhada bosqich
  belgisi. Buyurtma formasida odamning OCHIQ murojaati bo'lsa ogohlantirish
  (`operatorCall.openRequest`) — natija uni yopadi/yangilaydi.
- **Voronka** — «Hisobotlar → Mijozlar» ichida bo'lim (`LeadFunnelSection`,
  `GET /reports/lead-funnel`, rahbar va menejer): avval xulosa jumla, keyin
  manba jadvali (keldi / gaplashildi / buyurtma / yo'qotildi / ochiq /
  birinchi javob — mediana), YANGI va QAYTGAN odam alohida (doimiy mijoz
  konversiyani yolg'on oshirardi), yo'qotish sabablari, operatorlar.
  «Soxta» sanalmaydi; `call`/`outreach` javob tezligiga kirmaydi.
  Guard: `reports/lead-funnel.int.spec.ts`.
- **«Mijozlar bilan ishlash» — menyuda BITTA guruh** (`customerWorkNavGroup`,
  2026-11-21, rahbar bilan kelishilgan chizma): Murojaatlar · Mijozlar ·
  Sifat nazorati · Reklama va Natijalar (rahbar,
  menejer) · Telefoniya (ulanganda). «Qo'ng'iroqlar» guruhi yo'q, «Reklama»
  «Hisobotlar» dan ko'chgan. **«Natijalar»** (`/customer-results`,
  `CustomerResultsPage`, `GET /reports/lead-results` → `getLeadResults`,
  voronka `leadFunnelFor` bilan BIR hisob) — rahbarning olti savoli, har
  bo'lim avval xulosa: davr (o'tgan teng davr bilan; reja — `outreach` —
  «keldi» ga kirmaydi), voronka (yangi/qaytgan), kanallar (shu murojaatlardan
  ochilgan buyurtmalar summasi), yo'qotish sabablari, javob tezligi
  (≤5 / 5–30 / 30+ daqiqa → buyurtma foizi; har guruhda < 3 bo'lsa hukm
  yo'q), operatorlar (olgan, gaplashgan, buyurtma, birinchi javob,
  o'tkazib yuborilgan qayta qo'ng'iroq — kelishilgan vaqtdan 1 soat ichida
  natija ham, chatda odam javobi ham yo'q), yangi mijozlar qaytishi va
  qaytarish ishi natijasi, bot baholari. 2026-11-22 dan (chizma «Mijozlar
  natijalari» kanvasida): tepada 4 raqam kunlik `Sparkline` bilan (murojaat,
  aylanish, murojaatdan tushum — `revenue`, birinchi javob — `daily`),
  «Hafta bo'yicha» grafigi (oxirgi 12 hafta — `weekly`, davrdan mustaqil,
  `WeeklyLeadsChart`), «Yangi mijozlar qaytyaptimi?» (`cohorts`: birinchi
  buyurtma oyi → 30/90/180 kunda ikkinchisi; vaqti to'lmagan katak `null`,
  < 5 mijozli oyda foiz emas son) va «Qaytarish ishi foyda beryaptimi?»
  (`lapsed`: qaytmagan · rejalashtirilgan · gaplashilgan · qaytdi · tushum —
  `winback` belgili murojaatlardan). QAYTARISH RO'YXATI hisobotda YO'Q
  (rahbar: «hisobotga ish tugmalari qo'yish noto'g'ri») — u «Mijozlar →
  Yo'qotilgan» da (pastda). Operator qatori bosilsa —
  `/customer-results/operators/:userId` (`LeadOperatorPage`,
  `GET /reports/lead-results/operator/:userId` → `getLeadOperatorResults`):
  raqamlar «Natijalar» jadvali bilan BIR ta'rifda (mas'ul — `owner_id`, gaplashgan/buyurtma/tushum — `first_contact_by_id`), jamoa o'rtachasi bilan,
  haftalik javob tezligi, sabablar, kech javob / o'tkazib yuborilgan qayta
  qo'ng'iroq ro'yxati (`MISSED_CALLBACK_SQL` — «Natijalar» bilan bitta). Eski «Hisobotlar
  → Mijozlar» (`/reports/customers`) shu yerga yo'naltiriladi, sahifasi
  o'chirilgan; qarz — «Moliya → Qarzdorlar». Sutkadan uzun vaqt kun bilan.
  Guard: `reports/lead-funnel.int.spec.ts` («Natijalar»).
  **AI ham shu raqamlarni biladi** (2026-11-21): tool `lead_results` (rahbar,
  menejer; matn sof — `tools/assistant-lead-results.ts`, `getLeadResults`
  dan — chat va sahifa bir raqam), zaxira kalit so'zlari `LEAD_RESULTS_QUESTION`.
  Tahlilda (`customers` sohasi) to'rt yangi topilma, qoida sof —
  `health/lead-health-rules.ts`: `lead_conversion` (natijasi yozilgan ≥ 15
  murojaatda 10+ punkt pasayish), `lead_response` (14 kunda ≥ 8 murojaat,
  birinchi javob ≥ 1 soat yoki ≥ 20 daqiqa va 1,5 baravar sekinlashgan),
  `missed_callbacks` (7 kunda ≥ 2), `loss_reason` (bitta sabab ≥ 5 va 2
  baravar). Chuqurlashtirish — `lead_results`. `customer_queues` endi faqat
  HAQIQATAN javob kutayotganlarni sanaydi (`inboxWaitingSql`), matn kanalsiz
  («N ta murojaat 2 soatdan ko'p javob kutmoqda»). Guard:
  `health/lead-health-rules.spec.ts`, `reports/lead-funnel.int.spec.ts`.
- **Qaytarish — «Mijozlar → Yo'qotilgan»** (2026-11-22, `WinbackPanel`,
  `GET /order-requests/winback` → `winbackList`): «Yo'qotilgan» chipi tanlansa
  oddiy jadval o'rniga qaytarish ro'yxati — ritm («har 3 oyda»), qancha
  kechikkan, jami, qaytarish holati (`none` · `planned`/`open` · `talked` ·
  `declined`, oxirgi 180 kundagi qaytarish murojaatidan), xulosa jumlasi va
  30 kunda qaytgani (`winbackReturned`). Chip soni ham, ro'yxat ham BITTA
  qoidadan — `lapsedForStage` (`lapsedByRhythm` + 1,5 yildan ortiq jim).
  Bir nechtasini belgilab birdan — `POST /order-requests/plan-calls`
  (`planCallsFor`, ≤ 200; rahbar/menejer mas'ulni tanlaydi, operator faqat
  o'ziga): har biriga `winback = true` reja murojaati (migratsiya
  `1793580000000`), ochig'i bo'lsa o'sha. «Natijalar» dagi qaytarish natijasi
  SHU belgidan sanaladi.
- **Qayta qo'ng'iroq eslatmasi — BITTA xabarga yig'iladi** (2026-11-22,
  `callbackReminderNotification`): bir tikda bir odamga bitta bo'lsa —
  ismi va telefoni bilan (`order_request_callback`), bir nechta bo'lsa — bitta
  `order_request_callbacks` (son, `data.people`, «Vaqti keldi» ochiladi).
  «Hozir» ga O'ZIGA rejalashtirgan odamga eslatma YO'Q (`schedulePlannedCall`
  claim kalitini darhol egallaydi). Rahbar: «6 ta mijozga 6 ta xabar —
  shovqin». Guard: `order-requests/callback-reminder.spec.ts`.
- **«Murojaatlar» — IKKI o'q: KIMNIKI va HOLAT** (2026-11-21, rahbar:
  «menda 8 ta bor, lekin qaysi bosqichda bilmayman»; chizma «Mijozlar
  natijalari» kanvasida). Sarlavha yonida doira (`INBOX_SCOPES`: Meniki ·
  Mas'ulsiz · Hammasi; operatorda standart «Meniki», rahbar/menejerda
  «Hammasi»; «Mas'ul» filtri faqat «Hammasi» da), ostida holat
  (`INBOX_VIEWS`: waiting · due · later · ai · working · closed) — ochiqlari
  KESISHMAYDI (`inboxViewWhere` ustunlik tartibida), sonlar doira ichida,
  yig'indisi doira soniga teng. AI javob berayotgan suhbat «AI gaplashyapti»
  da, AI `AI_REPLY_GRACE_MINUTES` (3) dan ko'p jim bo'lsa «Javob kutmoqda».
  Qatordagi holat so'zi ham shu qoidadan (`inboxRowState`, frontend) —
  bosqich so'zi («Ishlanmoqda») «Javob kutmoqda» tabida ko'rinmaydi. Menyu
  belgisi serverda rolga qarab (`inboxCounts.badge`): operatorga o'ziniki
  (kutmoqda + vaqti keldi) va mas'ulsiz kutayotganlar, rahbar/menejerga
  butun korxona. Eski `?view=mine|open` havolalari o'qiladi. «Menda» va
  «Jarayonda» tablari OLIB TASHLANGAN — qaytarilmasin. Guard:
  `order-requests/request-inbox.int.spec.ts` («doira va holat»),
  frontend `modules/order-requests/utils/inbox-row-state.spec.ts`.
- **Murojaat xabari KIMGA — bitta qoida** (`NotificationRecipientsService.forLead`,
  2026-11-21): mas'ul bor va faol — FAQAT unga; yo'q — operatorlarga (yangi
  murojaatda rahbar/menejer kuzatuvchi), operator yo'q — rahbar va menejerga.
  Bot so'rovi, Instagram (yangi va davom), Telegram xabari, AI o'tkazishi,
  javobsiz/takror qo'ng'iroq va qayta qo'ng'iroq eslatmasi shu bilan. Ilgari
  Instagram davomi natijani oxirgi yozganga, eslatma «Keyinroq» bosganga
  ketardi — boshqaga berilgan murojaatda xabar eski odamga borardi. Xabar
  havolasi murojaatning o'zini ochadi (`?id=`). Yangi murojaat xabari yozsang
  shu funksiyadan ol. Guard: `missed-call-requests.int.spec.ts` («forLead»).
- **Murojaatni ODAM olgach AI JIM** (`humanTookOver`, SQL `humanTookOverSql`
  — `instagramAiActiveSql` / `botAiActiveSql` ichida, int-test teng;
  2026-11-21, rahbar bilan kelishilgan). Odam olgani: birinchi bog'lanish
  (qo'ng'iroq, chatdagi javob), «Olish» / berish (`owner_at`) yoki natija
  (`handled_at`) — «AI'ga qaytarish» dan KEYIN bo'lsa. Ilgari AI faqat
  operator chatda yozsa jim bo'lardi: Instagram'dan yozgan mijoz bilan
  telefonda «keyinroq» kelishilsa, mijoz yana yozganda AI qo'ng'iroqdan
  bexabar javob berar, mas'ulga xabar bormasdi. Endi mijoz xabari mas'ulga
  (`forLead`), ekranda birinchi gap «javob kutmoqda» (`requestState` —
  «Keyinroq» faqat mijoz kutmayotganda), chatdagi odam javobi «Keyinroq»
  vaqti o'tgani ogohlantirishini (`order_request_slow`) yopadi. AI jim
  turganda mijozga «yetkazdim»: Telegram'da bot shabloni (`forwardedToOperator`,
  mas'ulga xabar ketgan va u 10 daqiqada chatda yozmagan bo'lsa; suhbatga
  YOZILMAYDI), Instagram'da YO'Q — u yerdagi har chiquvchi xabar murojaatni
  «Javob kutmoqda» dan yashirib qo'yardi.
- **Javob tezligi ogohlantirishi** — `timing_rules.lead_response_minutes`
  (standart 0 = o'chiq, 0–240; «Muddat va eslatma sozlamalari → Eslatmalar»):
  yangi `telegram`/`missed_call` murojaat shuncha daqiqa gaplashilmay tursa
  rahbar va menejerga BITTA yig'ilgan xabar `order_request_slow` (kuzatuvchi,
  «muammo»), har murojaat bir marta (`orderReqSlow:<id>`), operator ish
  vaqtidan tashqarida jim (`customerSchedule.openNow`), 2 kundan eskisi
  olinmaydi.

**Murojaatlar — mijoz bilan ishlashning BITTA joyi** (`/order-requests`,
2026-11-19, rahbar bilan kelishilgan; Kommo «Chat inbox» + Bitrix24 «leadsiz
oddiy CRM» naqshi). Avval bitta ish to'rt joyga bo'lingan edi — Murojaatlar
(bosqich tablari + issiq/iliq/sovuq), Yozishmalar (o'sha murojaatlar boshqa
ko'rinishda), AI suhbatlar, Qo'ng'iroqlar — rahbar «hamma narsa chalkashib
ketgan, issiq/iliq tushunilmaydi» deb rad etgan. QAYTARMA: yangi kanal yoki
ko'rinish shu sahifaga qo'shiladi, alohida menyu bandi bo'lib emas. Yangi
sahifa qo'shishdan oldin butun menyu bloki va korxona holatlari jadvalini
(hech narsa / bot / AI / Instagram / telefoniya) ko'rsat.
- **Har qiziqqan odam — murojaat**, kanalidan qat'i nazar: bot so'rovi
  (`telegram`), botda AI bilan suhbat (`bot_chat` — so'rov qoldirmagan bo'lsa
  ham, lekin 2026-11-22 dan FAQAT sotuv qiziqishi yoki odam kerak bo'lsa —
  `leadNeedOf`, `TelegramChatService.ensureLead`, AI javobidan keyin;
  chatda yoki mijozda ochiq murojaat bo'lsa yangisi ochilmaydi; mijoz keyin
  so'rov yuborsa O'SHA qator `telegram` ga aylanadi — `submit`), Instagram,
  javobsiz qo'ng'iroq, operator qo'ng'irog'i va reja.
- **Ko'rinishlar USTUNDA saqlanmaydi** (`order-requests/request-inbox.ts`,
  `GET /order-requests/inbox?view=&channel=&q=`, sonlar `…/inbox/counts`):
  Javob kutmoqda (`inboxWaitingSql` — kanal bo'yicha: Instagram — javobimizdan
  keyingi birinchi xabar; `bot_chat` — AI oxirgi savolga javob bera olmagan;
  bot so'rovi va javobsiz qo'ng'iroq — hali hech kim gaplashmagan; ENG UZOQ
  KUTGAN tepada), Menda, Vaqti keldi (`callback_at` yetgan), AI gaplashyapti
  (`inboxAiActiveSql`; Instagram qoidasi `aiShouldAnswer` bilan int-testda
  teng), Jarayonda (2026-11-21 gacha «Hammasi ochiq»), Yopilgan. Kanal — FILTR (`INBOX_CHANNELS`: Telegram,
  Instagram, Qo'ng'iroq), chip faqat murojaati bor kanalda. Javob muddati —
  `lead_response_minutes` (oshgani qizil, yarmi sariq; 0 — rangsiz). Menyu
  belgisi — javob kutmoqda + vaqti keldi.
- **O'rtada kanalga qarab:** Instagram — yozishma (`InstagramChatPanel fill`:
  javob, ichki izoh, «/» tez javoblar, AI rejimi); boshqasi — tarix
  (`RequestTimelinePanel`: ochilgan payt, botdagi AI suhbati — faqat o'qish,
  `GET :id/bot-chat`; javobsiz qo'ng'iroqlar, urinishlar, ichki izohlar).
  Telegram'dagi mijozga Cleanet'dan javob YO'Q (botdagi oddiy xabarlar
  saqlanmaydi) — ekran buni aytadi, asosiy amal «Qo'ng'iroq qilish» (`tel:`,
  IP telefoniyasiz ham). Ichki izoh — `order_request_notes` (mijozga ham,
  AI'ga ham berilmaydi); tez javoblar — `companies.quick_replies`.
- **O'ngda murojaat:** holat, mas'ul («Olish» / «Bo'shatish»), «Shu
  odammi?», faktlar, «Natijani yozish» (`CallDialog`, `request-parts.tsx`).
- **Holat** (`lead-pipeline.ts`, `leadStage` = SQL `leadStageSql`): Yangi →
  AI gaplashyapti (`bot_chat` yoki Instagram AI yozgan) → Ishlanmoqda
  (`owner_id` yoki `first_contact_at`) → Keyinroq → Yopilgan. Nom KANALGA
  bog'lanmaydi («Qo'ng'iroqqa tayyor» olib tashlangan). Issiq/iliq/sovuq
  toifasi OLIB TASHLANGAN (ustun ham, migratsiya `1793500000000`): hech qanday
  amalni o'zgartirmasdi. Mas'ul — navbatdan «Olish» (birinchisi yutadi),
  qo'ng'iroq/natija/Instagram javobi mas'ulsizni o'zi oladi. Yakuniy natija
  faqat ODAMDAN; avtomatik — buyurtma ochilsa va 3 kun harakatsiz
  (`autoCloseStale`, `unreachable`). AI topgan raqam boshqa mijozga mos kelsa
  `customer_match_check` → «Shu odammi?».
- **Qo'ng'iroqlar menyusi** — faqat «Sifat qo'ng'iroqlari», «Baholash
  natijalari» va «Telefoniya» (FAQAT ulanganda, `NavFlags.telephony`; Kommo:
  telefon belgisi faqat integratsiya bilan). Qo'ng'iroqlar jurnali mijoz
  kartasida; `/follow-ups/logs` menyuda yo'q. `/conversations` →
  `/order-requests?channel=instagram`.
**Telegram yozishma, eslatma, taqsimlash, birlashtirish (2026-11-20):**
- Telegram'dagi mijozga Cleanet'dan JAVOB: `telegram_chat_messages` (mijoz, AI,
  operator xabarlari; `TelegramChatService`, `GET|POST /order-requests/:id/telegram`,
  `…/telegram/ai`). Operator yozsa AI shu chatda jim (`botAiActiveSql`), «AI'ga
  qaytarish» bilan qaytadi; AI o'chiq korxonada mijozga «operatorga yetkazdim» va
  operatorga `telegram_message` (10 daqiqada bitta). Matn oddiy (HTML emas), ≤ 3500.
- Murojaatga ESLATMA — `assistant_reminders.request_id` (mavjud cron yuboradi,
  bosilsa murojaat ochiladi); qayta qo'ng'iroq vaqti EMAS (u «Keyinroq»).
- Avtomatik TAQSIMLASH — `companies.lead_auto_assign` (standart o'chiq, «Ish qoidalari
  → Kim nima qiladi → Murojaatlarni kim oladi»), `autoAssignTick` har daqiqa: javob
  kutayotgan / vaqti kelgan, mas'ulsiz, AI gaplashmayotgan murojaat oxirgi 20 daqiqada
  tizimda bo'lgan (`last_seen_at`), ochiq murojaati eng kam operatorga; atomar
  (`owner_id IS NULL`), xabar `order_request_assigned`. Ishda hech kim bo'lmasa navbatda qoladi.
- BITTA ODAM — BITTA MUROJAAT: yangi Telegram/Instagram xabari odamning (mijoz
  ma'lum bo'lsa) ochiq murojaatiga qo'shiladi. Raqam keyin bog'lanib ikkitasi qolsa —
  `GET :id/duplicates`, `POST :id/merge` (bitta odam, ikkalasi ochiq; ikki xil chat
  yoki IG akkaunt — rad): yozishma, izoh, eslatma, qo'ng'iroqlar ko'chadi, bo'sh
  maydonlar to'ldiriladi, ikkinchisi `merged` (`merged_into_id`) — ro'yxatlarda va
  voronkada YO'Q. Murojaatda ikkala kanal bo'lsa o'rtada Instagram/Telegram tablari.
**O'ng ustun — «qayerda turibdi, kim bu, nima xohlaydi»** (2026-11-20, rahbar
production ekranini ko'rib «hech narsaga javob olib bo'lmaydi» degan): tepada
BITTA jumla (`modules/order-requests/utils/request-state.ts` → `requestState`:
qayta qo'ng'iroq vaqti o'tdi / keyin, mijoz N dan beri javob kutmoqda — AI
to'xtagan yoki operatorga o'tkazgan, AI gaplashyapti, gaplashildi — natija
yozilmagan; rang faqat kechikishda), ostida mas'ul va asosiy tugma; «Kim bu»
(`RequestWhoFacts`: bosqich, oxirgi buyurtma, qarz va muddati, qayerdan bildi
— so'ralmagani «So'ralmagan», baho, aloqa) — ma'lumot faqat bitta murojaat
javobida (`GET /order-requests/:id` → `profile`), ro'yxatda emas; «Nima
xohlaydi». **AI holati rost:** AI chegara/xato bilan to'xtagan yoki mijoz
xabari 3 daqiqadan ko'p javobsiz bo'lsa sarlavha «AI javob bermayapti»
(`aiIssue`: `limit`/`failed` murojaatdagi belgidan — chegara jurnalga
yozilmaydi; `unanswered`). Operator yozgan qo'ng'iroq murojaati yozgan
odamniki (`ownerId`). Mijoz oxirgi xabarida kunni ANIQ aytsa («yaxshisi
ertaga») AI qoralamasi yozilgan kunni almashtiradi (`dayNamedIn`; «hozir» —
kun emas). AI «kelishdik / договорились» deb yozsa — yolg'on da'vo
(`DONE_CLAIM_RE`).
**Joylashuv — navbatlar tepada, holat BITTA joyda** (2026-11-20, rahbar
«UI UX joylashuv, boshqarish to'g'ri yechim berilmagan» degan; eskiz
claude.ai/artifact/KoRz33nFzrtMcP1G8TF6Tj): ko'rinishlar sahifa tepasidagi
segment tablarda sonlari bilan (ochiladigan ro'yxat EMAS — «Menda (2)»
ko'rinmasdi), kanal — yonidagi tanlov. Ro'yxat qatorida chip YO'Q: kutish
(rang faqat muddat o'tsa), bitta holat so'zi, mas'ul. Instagram suhbat holati
FAQAT yozishma ustidagi qatorda (`ChatStateBanner`: yozib bo'lmaydi →
qo'ng'iroq; AI javob bermayapti; AI / operator) — ostidagi va yozish
maydonidagi takror ogohlantirishlar olib tashlangan, yozib bo'lmasa maydon
o'zi «Ichki izoh» da ochiladi, sarlavhadagi qo'ng'iroq yashiriladi. Mas'ul —
o'ng ustunda bitta menyu (`RequestOwnerMenu`: bo'shatish, boshqaga berish),
eslatma uning ostida, «Mijoz kartasi» ustun sarlavhasida. Rahbar va menejerga
«Ro'yxat | Jamoa» (`?mode=team`, `InboxTeamView`, `GET /order-requests/inbox/team`):
avval xulosa jumla, keyin har mas'ul qatori — ochiq, javob kutmoqda
(`inboxWaitingSql` — ro'yxat bilan BIR qoida, int-testda teng), eng uzoq
kutgani, vaqti o'tgan qayta qo'ng'iroq; murojaati yo'q xodim ham (nol).
«Ko'rish» — ro'yxat mas'ul filtri bilan (`?owner=<id>|none`). Ro'yxatda
«Belgilash» — bir nechtasini birdan berish (`BulkAssignBar`, har biri oddiy
`assign` yo'lidan).
**Tez javoblar** (2026-11-20, rahbar «mukammal emas» degan): ikkala
yozishmada (Instagram va Telegram) BITTA joyda — `ChatComposer` `quick`
(chiplar: ko'p ishlatilgani birinchi, shu brauzer bo'yicha; «/» — qidiruv
ikkalasida, Enter tanlaydi, yubormaydi). Matndagi `{ism}`, `{korxona}`,
`{telefon}`, `{ish vaqti}` bosilganda to'ladi (`utils/quick-replies.ts` →
`fillQuickReply`; ism noma'lum — vergul bilan tushadi; kiritilmagan qiymat
matnda qoladi), ma'lumot `GET /instagram/quick-replies/vars` (telefon —
`customer_phone`, Cleanet bilan aloqa `phone` EMAS; ish vaqti bot
sozlamasidan, ikki tilda). Ixtiyoriy `textRu` — mijoz ruscha yozgan bo'lsa
(`customerLang`). Bo'sh ro'yxatda 6 ta namuna (`QUICK_REPLY_SAMPLES`; narx va
muddat yozilmaydi — guard), yozish maydonida «Tez javob qilib saqlash»
(rahbar, menejer). Tahrir tugmasi Instagram YOKI bot bo'lsa.
Guard: `order-requests/request-inbox.int.spec.ts` (ko'rinishlar, kanallar,
bot AI suhbati → murojaat → so'rov), `order-requests/lead-pipeline.int.spec.ts`.

**«Qo'ng'iroq keldi» — bitta odam, bitta murojaat, bitta ish joyi** (2026-11-21,
rahbar bilan kelishilgan; chizma claude.ai/artifact/8vTKRCo1SybtwCaw6uHJ9R).
Mijozlar ko'pincha Instagram/Telegram'da ko'rib TELEFON qiladi. Ilgari kiruvchi
qo'ng'iroq ikki ekranga tushardi: ochiq murojaati bor odam — «Murojaatlar»ga,
yo'q odam — «Mijoz bilan aloqa» formasiga; Instagram'da raqamsiz yozgan odam
qo'ng'iroq qilsa yangi odam ochilib, Instagram murojaati «javob kutmoqda» bo'lib
qolardi. Endi «Murojaatlar» sarlavhasidagi «Qo'ng'iroq keldi» (`CallStartDialog`,
`GET /order-requests/phone-lookup`, `POST /order-requests/call-start`):
raqam bazada va ochiq murojaati bor — o'sha; bor, murojaati yo'q — shu odamga
`source = 'call'` murojaat (operator mas'ul); yo'q — bugun va kecha (Toshkent; oxirgi
XABARI bo'yicha, xabar bo'lmasa ochilgani) RAQAMSIZ yozgan ochiq Instagram/Telegram
murojaatlari taklif qilinadi
(«Shu odammi?», ≤ 8), «Shu odam» — raqam o'sha murojaatga (`attachPhoneFor`;
server murojaat odamsiz va raqamsiz ekanini, raqam boshqa odamniki emasligini tekshiradi), aks holda ismsiz odam + murojaat. Har holda
tarixga `attemptLog` `call_in` («Qo'ng'iroq keldi · X»; Instagram yozishmasida
ham), «qo'ng'iroq qilyapti» belgisi va birinchi bog'lanish (`first_contact_at`).
Birinchi bog'lanishni natijagacha qoldirish sinab ko'rilgan va QAYTARILGAN:
murojaat «Javob kutmoqda» ga tushib, telefonda turgan operatorga «Mijoz 15
daqiqadan beri javob kutmoqda» deb chiqardi (rahbar ko'rsatgan). Natija
bu yerda yozilmaydi — ish joyidagi «Natijani yozish». Qulf botdagi `submit` bilan
BIR (`bot-request:<korxona>:<raqam>`). Kiruvchi qo'ng'iroq kartasi
(`incomingCallActionHref`) → `/order-requests?call=<raqam>&auto=1`: tanlash
kerak bo'lmasa oyna o'zi davom etadi. «Mijoz bilan aloqa» MENYUDAN olingan
(sahifa `/orders/new` qoladi — «Buyurtmalar»dagi «Yangi buyurtma», do'konga
kelgan mijoz). Murojaat BOSQICHI endi ko'rinadi: ish joyi tepasida
`LeadStageSteps` (Yangi › Ishlanmoqda › Keyinroq › Buyurtma ochildi /
Buyurtmasiz yopildi, qoida sof — `utils/lead-steps.ts`), ro'yxat qatorida
bosqich so'zi; rahbar va menejerga «Ro'yxat | Bosqichlar | Jamoa» →
`InboxBoardView` (`GET /order-requests/board?days=7`: ochiq — `leadStage`
bo'yicha, yopilgan — natija bo'yicha; ustunda ≤ 30 karta, sudrash ATAYLAB yo'q —
bosqich natija yozilganda o'zi o'tadi). Natija oynasida oldindan hech narsa
tanlanmaydi, sarlavha kanalga qarab («Qo'ng'iroq natijasi» / «Murojaat
natijasi»). Hisobotdagi eski «Sotuvga aylanish» kartasi (qo'ng'iroq jurnalidan)
olib tashlangan — foiz faqat voronkada. WhatsApp formada tanlanmaydi
(`PICKABLE_CONTACT_CHANNELS`). Guardlar: `order-requests/operator-call-requests.int.spec.ts`
(«Qo'ng'iroq keldi»), frontend `modules/order-requests/utils/lead-steps.spec.ts`.

**Kanal va manba AJRATILGAN, «Mijoz bilan aloqa» (2026-11-20, rahbar bilan
kelishilgan; loyiha — «Cleanet mijoz oqimi» sahifasi).** KANAL — odam bu safar
QANDAY bog'landi (`CONTACT_CHANNELS`: qo'ng'iroq, do'konga keldi, Telegram,
Instagram, WhatsApp, boshqa), murojaatda; operator yozganida
`customer_order_requests.channel` (faqat YANGI murojaatga — ochiq botdagi
murojaatning kanali o'zgarmaydi), tizim ochganda `source` dan. MANBA — «bizni
qayerdan bildi», faqat odamda, faqat yangi odamda so'raladi, standartsiz
(ilgari formada «Instagram» o'zi turardi va marketingni buzardi), «Bilmayman»
(`CustomerSource.UNKNOWN`) bor; so'ralgan payt `customers.source_asked_at` —
hisobotda manbasi so'ralmagan mijozlar «ishonchsiz» deb aytiladi. Voronka
qatori — `requestChannelSql`. Reklama hisobotidagi buyurtma va tushum ODAM
bo'yicha (`customers.campaign_id` + birinchi buyurtma davrda, tushum 90 kun —
`CAMPAIGN_REVENUE_DAYS`), murojaat zanjiri bo'yicha EMAS. Migratsiya
`1793550000000`.
- «Yangi buyurtma» menyu bandi → **«Mijoz bilan aloqa»** (`nav.customerContact`,
  sarlavha ham shu; buyurtmalar ro'yxatidagi «Yangi buyurtma» tugmasi qoladi).
  Tartib: telefon → (yangi odamda) ism va «Qayerdan bildi» → «Qanday
  bog'landi» → natija → faqat o'sha natija savollari; manzil va xarita faqat
  «Buyurtma» da. Ochiq murojaat telefondan keyin darhol, havola bilan.
  2026-11-21 dan menyuda YO'Q — kiruvchi qo'ng'iroq «Murojaatlar» → «Qo'ng'iroq
  keldi»; forma «Buyurtmalar» dagi «Yangi buyurtma» tugmasidan ochiladi.
- Murojaatdagi «Kelishildi» — forma YON PANELDA (`OrderFormSheet`,
  `CreateOrderPage embedded`), natija va kanal qayta so'ralmaydi, saqlangach
  keyingi murojaat ochiladi. Ilgari boshqa sahifaga chiqib, natijani yana
  ko'rsatib, buyurtma sahifasiga o'tardi.
- Yozish maydoni BITTA (`ChatComposer`): tepada «Mijozga yozish» / «Ichki
  izoh» tablari doim; yozib bo'lmasa tab ichida sabab va «Qo'ng'iroq qilish».
  AI paneli faqat bot javob bera olsa. O'ng ustun tepasida «Keyingi qadam»
  (bitta tugma: «Olish» yoki «Natijani yozish»), «Qachon» aniq sana bilan.
- Mijoz kartasi tepasida ochiq murojaat qatori (`OpenRequestLine`).
- Hali YO'Q: operator formasida «Buyurtma emas» natijasi (murojaat oynasida
  bor), «Segment» standarti (bazada standart `narx` qoladi), IP telefoniya
  kartasi, odam kartalarini birlashtirish — keyingi bosqichlar.
Guard: `modules/follow-ups/contact-channels.spec.ts`,
`marketing/marketing.int.spec.ts`, `reports/lead-funnel.int.spec.ts`,
`order-requests/operator-call-requests.int.spec.ts`.

**Reklama kuzatuvi — «mijoz qaysi reklamadan keldi?»** (2026-11-19, rahbar
bilan kelishilgan; `modules/marketing`, sahifa «Hisobotlar → Reklama»
`/reports/marketing`, ko'rish — rahbar va menejer, yozish — faqat rahbar).
Reklama (`marketing_campaigns`) — nom, kanal (Instagram / Telegram /
Facebook / flayer / boshqa), bot havolasi belgisi va ixtiyoriy reklama
raqami. Ikki yo'l, ikkalasi Meta tekshiruvisiz:
- **Bot havolasi** `t.me/<bot>?start=c_<code>` (QR bilan; Instagram
  reklamaning «Saytga o'tish» manzili, flayer). `/start c_…` — kirish
  `marketing_visits` ga (chat × reklama bir marta, `last_at`), keyingi
  murojaat (30 kun, `CAMPAIGN_ATTRIBUTION_DAYS`) — chatning OXIRGI bosgan
  reklamasiga (`customer_order_requests.campaign_id`).
- **Reklama raqami** — Zadarma `callee_number` shu raqam bo'lsa: javobsiz
  qo'ng'iroq murojaati va operator yozgan qo'ng'iroq (odam 3 soat ichida
  shu raqamga qo'ng'iroq qilgan bo'lsa — `campaignForRecentCall`).
  Bir raqam ikki faol reklamada bo'lmaydi.
Odamni BIRINCHI olib kelgan reklama — `customers.campaign_id` (o'zgarmaydi),
yangi odamda manba ham reklama kanalidan («Qayerdan bildi» = reklama
nomi). Bog'lash funksiyalari ODDIY funksiyalar (`marketing-attribution.ts`)
— bot va order-requests modul aylanasisiz chaqiradi. Sarf
(`marketing_spends`) — rahbar Meta'dan qo'lda kiritadi, kassaga YOZILMAYDI.
Sahifa: avval xulosa (murojaat, yangi mijoz, tushum, bitta yangi mijoz
narxi), reklamasiz qator bilan; jadval: bosganlar, murojaat, yangi mijoz,
tushum (90 kun), sarf, 1 yangi mijoz narxi — 2026-11-20 dan ODAM bo'yicha
(yuqoridagi «Kanal va manba» bandi); «⋯» — havola va QR, sarf, tahrir, tugatish.
Instagram Direct'ga to'g'ridan-to'g'ri yozganlar aniqlanmaydi — Meta ulanishi
(3-bosqich). Migratsiya `1793410000000`. Guard:
`marketing/marketing.int.spec.ts`, `missed-call-requests.int.spec.ts`.

**Instagram reklamasidan kelgan Direct** (2026-11-20, «Cleanet mijoz oqimi»
4-bosqichi). «Xabar yozish» (Click to Direct) reklamasidan kelgan birinchi
xabarda Meta `message.referral` (`ad_id`, ixtiyoriy `ref`) yuboradi —
`messages` obunasining o'zida, qo'shimcha maydon kerak emas.
`parseInstagramMessages` → `adId`/`adRef`, murojaatda
`customer_order_requests.ad_id`; reklama `campaignForAd`: ID reklamaning
`marketing_campaigns.meta_ad_ids` ida yoki `ref` = reklama belgisi
(`c_<code>` / `<code>`). Tanilmasa TAXMIN YO'Q — «Reklama» sahifasida
`UnlinkedAdsCard`, rahbar bir marta bog'laydi (`POST
/marketing/campaigns/:id/ads`): avvalgi murojaatlar va ular olib kelgan YANGI
odamlar ham shu reklamaga. Odamga reklama faqat buyurtmasi yo'q bo'lsa
yoziladi (eski mijoz «reklama olib keldi» bo'lib chiqmasin). Migratsiya
`1793560000000`. Guard: `meta/instagram-inbox.int.spec.ts` («referral»).
Instagram TARGET TAHLILI (sarf va ko'rsatkichlarni Meta'dan avtomatik
olish) KEYINGA qoldirilgan (2026-11-20): rahbar o'zi reklama bermaydi —
sinov hisobi yo'q, mijoz korxonalar hisoblari uchun `ads_read` Full Access,
App Review va biznes tekshiruvi kerak. Sarf hozircha qo'lda kiritiladi.
WhatsApp HOZIRCHA KERAK EMAS (rahbar qarori, 2026-11-20) — qilinmasin;
kerak bo'lsa: boshqa korxonalar raqami uchun Meta Tech Provider maqomi va
WhatsApp ruxsatlari kerak. Korxona saytidagi forma — qayerda turishi
belgilanmagan.

**Buyurtmada mijoz manbasi** — `orders.customer_source`: ochilgan PAYTDAGI
`customers.source` nusxasi (mijoz kartasida manba keyin tahrirlanadi).
Yangi buyurtma yaratuvchi yo'l yozsang uni ham to'ldir (split — ota
buyurtmadan). Eski buyurtmalar migratsiyada mijozning hozirgi manbasi bilan.
Hisobotda hali ishlatilmaydi — 1-bosqich (kanal lug'ati) uchun tarix.


## Meta (Instagram) — platformaning BITTA ilovasi

Instagram Direct va reklama natijalari Meta ilovasi orqali keladi. Ilova
butun platformaga bitta (Telegram platforma boti kabi): uni super admin
«Sozlamalar → Meta (Instagram)» da sozlaydi (`PlatformMetaTab`), korxonalar
esa keyin o'z Instagram'ini shu ilova orqali ulaydi. Foydalanuvchi bilan
kelishilgan (2026-11-19): App Secret serverning `.env` iga EMAS, paneldan.
- `platform_settings.meta_app_id`, `meta_app_secret` (SHIFRLANGAN —
  `seal`/`open`, ekranga faqat maska), `meta_login_config_id`,
  `meta_webhook_verify_token` (App ID saqlanganda server o'zi yaratadi,
  «Yangi so'z yaratish» bilan almashtiriladi). Runtime — `getMetaConfig()`;
  env zaxirasi YO'Q. Migratsiya `1793420000000`.
- Yangi ilovalarda oddiy «Instagram login» YO'Q — faqat **Unified login**
  (`facebook.com/dialog/oauth` + `config_id`, system-user token, muddatsiz).
  Redirect URL — FRONTEND sahifasi `META_REDIRECT_PATH`
  (`/integrations/instagram/callback`), Meta panelida ro'yxatga olingan:
  marshrut aynan shu yo'l bilan quriladi.
- Webhook — `GET|POST /meta/webhook` (`modules/meta`, ochiq marshrut,
  tenant yo'q). GET `hub.verify_token` ni tekshirib `hub.challenge` ni
  qaytaradi; POST `X-Hub-Signature-256` ni XOM tanadan tekshiradi
  (`main.ts` → `rawBody: true`; JSON qayta yozilsa imzo mos kelmaydi),
  logga faqat TUZILISH (`describeWebhook` — matn yozilmaydi), so'ng
  `InstagramInboxService.handleWebhook`.
- **Korxona ulashi** (`InstagramConnectService`, faqat rahbar): «Sozlamalar →
  Instagram» (`InstagramConnectTab`) → `POST /instagram/connect-url`
  (imzolangan `state`: korxona + xodim, 15 daqiqa) → Meta oynasi →
  `/integrations/instagram/callback` (`InstagramCallbackPage`, kod bir
  martalik) → `POST /instagram/connect`: token SHIFRLANIB
  `company_instagram_accounts` ga, har hisob `subscribed_apps`
  (`messages`) ga obuna. Boshqa korxonaga ulangan hisob o'tkazib yuboriladi
  (faol hisob platformada bitta — qisman unikal indeks). Uzish — obunani
  olib, `disconnected_at` (suhbatlar qoladi). Meta xatosi `last_error` da.
- **Direct → murojaat** (`InstagramInboxService`): xabar `instagram_messages`
  ga (`mid` unikal — Meta 36 soatgacha qayta yuboradi), shu IGSID + hisobning
  OCHIQ murojaatiga, bo'lmasa yangi `source = 'instagram'` murojaat (qulf
  `ig:korxona:hisob:igsid`). Echo (biz Instagram ilovasidan yozgan javob)
  murojaat OCHMAYDI, birinchi bog'lanishni yozadi. Xabar
  `instagram_request` (yangi) / `instagram_message` (o'sha murojaatga,
  10 daqiqada bir).
- **Instagram yuboruvchisida TELEFON yo'q** (qaror 2026-11-19): murojaat
  ODAMSIZ ochiladi (`instagram_username`, `instagram_sender_id`); oldingi
  murojaatda odam bog'langan bo'lsa o'sha odam. Operator raqamni yozsa
  (`POST /order-requests/:id/phone`, `attachPhone`) odam topiladi yoki
  yaratiladi (manba INSTAGRAM). «Kelishildi» raqamsiz BOSILMAYDI — aks
  holda buyurtma ochilgach murojaat yopilmasdi.
- **Javob — murojaat kartasidan** (`InstagramChatPanel`,
  `GET|POST /order-requests/:id/instagram`): faqat mijozning oxirgi
  xabaridan keyingi 24 soat ichida (`replyWindowOpen`; `HUMAN_AGENT` 7 kun
  ATAYLAB ishlatilmaydi), ≤ 1000 bayt; yopiq oynada sababi ekranda.
- **Nashr qilinmagan ilovaga haqiqiy webhook UMUMAN kelmaydi** (Tester
  hisobdan ham) — faqat panel «Test» i. Ilova 2026-11-19 nashr qilingan,
  ochiq sahifalar `/privacy`, `/data-deletion` (uz/ru/en, `?lang=en`).
  Har korxonaning Instagram ilovasida «Ulangan vositalar → Xabarlarga
  ruxsat berish» yoqilishi SHART — busiz Direct kelmaydi (jonli sinovda
  oxirgi to'siq shu edi). Boshqa korxonalar uchun Advanced Access (App
  Review + biznes tasdig'i) hali olinmagan.
- Super admin «Meta (Instagram)» tabida «Oxirgi webhook xabarlari»
  (`MetaWebhookJournal`, XOTIRADA, oxirgi 20, matnsiz) — server jurnalisiz
  «Test keldimi, imzo to'g'rimi».
- **AI agenti** (`InstagramAiAgentService`, qoidalar sof —
  `instagram-ai-rules.ts`; foydalanuvchi bilan kelishilgan 2026-11-19):
  `companies.instagram_ai_enabled` (standart o'chiq, Telegram AI'dan
  ALOHIDA, «Sozlamalar → Instagram»). Model, qoidalar, tekshiruv va sarf —
  Telegram AI bilan BIR (`CustomerBotAiBridge`, ma'lumot
  `CustomerBotAiReplyService.instagramFacts`, prompt `channel:
  'instagram'` — tugma/karta yo'q, tafsilotni birma-bir so'raydi, so'ng
  telefon). Telefonni SERVER mijoz xabaridan topadi (`findUzPhone` →
  `attachPhoneFor`), qoralama faqat bo'sh murojaat maydoniga. Ketma-ket
  xabarlarga 4 s kutib bitta javob, fonda (webhook kutmaydi). AI javobi
  `instagram_messages.by_ai`; echo matn bo'yicha ham tanilib AI'niki
  qoladi. **Operator shu murojaatga yozsa (Cleanet'dan yoki Instagram
  ilovasidan) yoki «AI'ni to'xtatish» ni bossa AI JIM; «AI'ga qaytarish»
  (`POST /order-requests/:id/instagram/ai`, `ai_resumed_at` / `ai_paused_at`)
  bilan qaytadi — undan oldingi operator xabarlari hisobga olinmaydi, javobsiz
  mijoz xabari bo'lsa AI darhol javob beradi, operator yozgan oxirgi 3 xabar
  AI ma'lumotida (`operatorSaid` — zid gapirmasin). Avtomatik qaytish ATAYLAB
  yo'q (operator «hozir aniqlab aytaman» deb ketgan bo'lishi mumkin).**
  Yozishma kun bo'yicha ajratilgan (kun scroll'da tepada yopishadi), xabarda
  faqat soat (`businessDayKey`, `formatTimeOfDay`), chiquvchida ✓ / ✓✓
  (`read_at`). Instagram yuboruvchisi chegarasi — ulangan mijozniki (20),
  mehmonniki (5) EMAS. AI javob bermasa sababi yozishmada (`aiIssue`,
  texnik tafsilot faqat rahbarga) va operatorga «yana yozdi» xabari boradi
  (`handlesAlone`); shablon ketma-ket takrorlanmaydi. Profil surati
  (`instagram_profile_pic`, Meta havolasi — suhbat ochilganda sutkada bir
  yangilanadi).
  **Xotira — Instagram yozishmaning O'ZIDAN** (`conversationMemory`: 7 kun,
  20 xabar, operator xabarlari «(Operator)» bilan; bridge `history` /
  `customerText`) + murojaatda yig'ilgani (`requestSummary`) + `continuing`
  (qayta salomlashmaydi). AI jurnali (2 soat, 3 savol) faqat Telegram'da —
  jonli sinovda zayavka qoldirgan mijozga AI qayta tanishtirgan edi. Telefon
  har xabarda qaraladi: mijoz tuzatsa almashtiriladi (shu murojaat yaratgan
  buyurtmasiz odamning raqami), AI'ga haqiqiy raqam beriladi, «yangiladim /
  qayd etdim» da'vosi `DONE_CLAIM_RE` bilan rad etiladi.
  Mijoz odam so'rasa / model yiqilsa / chegara — `ai_handoff_at` +
  `instagram_ai_handoff` xabari va kartada «Operator kerak», lekin bu
  faqat BELGI: AI suhbatni davom ettiradi (dastlab jim bo'lardi — jonli
  sinovda chegirma so'ragan mijoz «nega jim bo'lib qoldingiz?» deb qolgan).
  Model yiqilsa mijozga BIR marta shablon («operatorga yetkazdim»).
  Instagram uchun alohida USLUB qoidalari (`INSTAGRAM_ORDER_RULES`:
  salom faqat birinchi javobda, avval javob keyin bitta savol, narx
  e'tirozida tushunish + qiymat + davom). Mijoz «Ko'rildi» va «yozmoqda…»
  ni ko'radi (`senderAction`), Cleanet'da «AI yozmoqda» (`aiTyping`) va
  «Ko'rildi» (`messaging_seen` → `instagram_messages.read_at`; obuna
  maydoni deploy'da o'zi yangilanadi, Meta panelida ham `messaging_seen`
  yoqilishi kerak). AI faol paytda «mijoz yana yozdi» xabari operatorga
  ketmaydi. AI javobi birinchi bog'lanish (`first_contact_at`) sanalmaydi.
  Migratsiyalar `1793440000000`, `1793450000000`, `1793460000000`,
  `1793470000000`.
Guardlar: `modules/meta/meta-webhook-rules.spec.ts`,
`modules/meta/instagram-inbox.int.spec.ts`.
