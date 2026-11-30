# Logistika — kelishilgan vaqt oralig'i, reys, safar, taqsimlash

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

### Kelishilgan vaqt — NUQTA emas, ORALIQ (olib kelish va yetkazish)

Mijoz kamdan-kam aniq soat aytadi: «kun davomida», «soat 14 gacha», «2 bilan
5 orasida». Ilgari bitta soat maydoni (`datetime-local`) bor edi va operator
tasodifiy soat yozardi — «kun davomida» deyilgan buyurtmaga 10:00 qo'yilib,
15:00 da borgan haydovchi «5 soat kechikdi» bo'lib chiqardi (logistika,
hisobot «vaqtida», AI tahlili). Onfleet (`completeAfter/Before`), Routific,
Yandex Routing, Urbantz — hammasida oraliq, kechikish OXIRIDAN.

**Saqlash:** `*_scheduled_at` — oraliq BOSHI (tartib, eslatma, kun
bo'yicha muddat eskicha ishlaydi), `*_window_end` — OXIRI, `*_window_kind` —
mijoz NIMA DEDI (`exact` | `range` | `until` | `day`; bo'sh = eski yozuv,
aniq vaqt). Migratsiya `1792990000000-OrderTimeWindows` soati 00:00 eski
rejalarni «kun davomida» qiladi (ular amalda «faqat sana» edi).

**Qoida BITTA joyda:** backend `common/utils/time-window.util.ts`
(`normalizeTimeWindow` — server mijozga ishonmaydi: «kun davomida»
chegarasi va «… gacha» boshini o'zi qo'yadi; `windowDeadline` /
`windowDeadlineSql`; `reminderAnchor`; `timeWindowLabel`), web/mobil
`modules/orders/utils/time-window.ts` (forma, holat, matn). Uchala ustun
BIRGA yoziladi (`windowColumns`) — faqat boshini almashtirish eski oxirni
qoldirib buzuq oraliq berardi; tozalanadigan joyda uchalasi ham.

- **Kechikish chegarasi** — oraliq oxiri; aniq vaqtda boshi +
  `EXACT_TIME_GRACE_MINUTES` (30, ikki tomonda bir xil — guard). Kechikish
  hisoblaydigan HAR joy shuni ishlatadi: logistika taxtasi (`deadlineAt`,
  `late`), hisobot «vaqtida», `driverPunctuality`, kechikkan yetkazish
  sanog'i. Yangi joy yozsang `*_scheduled_at` ga to'g'ridan-to'g'ri qarama.
- **Eslatma** «kun davomida» da YO'Q (boshi yarim tun — 23:00 da kelardi),
  «… gacha» da oxiriga.
- **Tartib — CHEGARA bo'yicha, boshi bo'yicha emas.** Haydovchi
  vazifalari ro'yxati, olib kelish reysi (`sortPickupStops` — SQL bilan bir
  xil), dispetcher navbati: shoshilinch → tezkor → oraliq OXIRI
  (`windowDeadlineSqlFor`). Boshi bo'yicha «kun davomida» (00:00) bugun
  10:00 dagi aniq vaqtdan ham oldin chiqardi. Logistika taxtasi
  `deadlineAt` (oraliq oxiri) bo'yicha; haydovchi paneli (`driverRoute`):
  reys tartibi → kechikkan → shoshilinch → chegara (haydovchi ilovasi
  bilan bir xil — ilgari shoshilinch panelda eng pastda qolardi).
- **Haydovchi ekranida reys TAXMINI** (`OrderStopRouteService.estimate`,
  `POST /orders/driver/{pickup|delivery}-stops/plan` — mijoz EKRANDAGI
  tartibni yuboradi, sudrab hali saqlanmagani ham to'g'ri hisoblansin;
  hisob «Optimal tartib» bilan bir xil `simulateRoute`). Har kartada KATTA
  raqam (①②, birinchisi «Keyingi»), «~19:35 yetib borasiz · 4,2 km» va
  ulgurish nuqtasi (ulguradi / vaqt qisqa / «… kech yetasiz»); tepada reys
  xulosasi «8 manzil · 66 km · oxirgisiga ~21:52» va hisob qayerdan
  (mashina / telefon / sex). Ulgurmaydiganlar ogohlantirishi shu taxmindan
  — «Optimal tartib» bosilmasa ham. Matn bitta joyda:
  `modules/orders/utils/driver-route-plan.ts` (web va mobil). Pinsiz
  manzilda taxmin yo'q («Xaritada nuqta yo'q»). Ilgari kartada faqat
  kichik kulrang «3 / 8» bor edi — foydalanuvchi «shunchaki ketma-ket
  turadi» deb ko'rsatgan.
  **Reys sarlavhasi — ODDIY GAP, ostida QOIDALAR alohida qatorda**
  (`routeHeadline`, `routeFacts`, `routeHowItems`; web `DriverTasksList`,
  mobil `DriverRouteOptimizeBar` — bir xil). Sarlavha: «Bugungi reys: 8 ta
  mijoz» / «Hammasini taxminan 00:57 da tugatasiz · jami 73,3 km yo'l».
  Ostida ikonkali faktlar: hisob QAYERDAN boshlandi («hozirgi joyingizdan»
  / «mashinangiz turgan joydan» / «joyingiz noma'lum — sexdan»), har
  mijozda necha daqiqa turish olindi, hisob qaysi navbat bilan (kartadagi 1, 2, 3 … yoki odatiy navbat). Navbatni KIM qo'ygani aytilmaydi: yetkazishda raqamni sexdan berishda tizim o'zi qo'yadi va «o'zingiz belgilagansiz» yolg'on chiqardi. Eng pastda
  ochiladigan «Tartib va vaqt qanday hisoblanadi?» — 5 band. Kartadagi km
  ham manbasini aytadi: birinchisida «sexdan / joyingizdan 11,6 km»,
  keyingilarida «oldingi mijozdan …» (`routeStopLine` + `from`). Ikki
  variant rad etilgan: «7 manzil · ≈57 km · oxirgisiga ~00:37» qisqartmasi
  va bitta qatorga tiqilgan «Sexdan hisoblandi · har manzilda ~10 daqiqa ·
  km — oldingi manzildan» («tushunarsiz»); ma'lumotni OLIB TASHLASH ham rad
  etilgan — «qayerdan hisoblanayotgani muhim». «Optimal tartib» bosilganda
  tugmada yuklanish, so'ng natija faqat O'ZGARGANI, sarlavha tilida («0,5 km kam
  yurasiz, kechikish 55 daqiqa kamayadi»; «Yo'l: 60,4 → 59,9 · oxirgisiga:
  01:07 → 01:07» tushunarsiz deb rad etilgan) yoki «allaqachon eng qulay edi»; «yangilandi» toast'i olib tashlangan — unga zid
  chiqardi).
  **Navbat qatori tizim TAVSIYASI bilan solishtiradi** (`summary.recommended`,
  `routeGain` — sof, `routeOrderFact`): taxmin so'rovining o'zida
  `planTimedRoute` ham hisoblanadi (qo'shimcha xarita so'rovisiz). Eng qulay
  bo'lsa «Kartadagi 1, 2, 3 … navbati — eng qulay tartib» (✓), aks holda
  «… eng qulayi emas: tizim tavsiyasi bilan 14,8 km kam yurasiz, 35 daqiqa
  erta tugatasiz» + «Tavsiyani qo'llash». Tartibni o'zgartirish — sudrash,
  «Reysda yuqoriga/pastga» — «Tartib saqlandi — vaqtlar qayta hisoblandi»
  toast'ini beradi. Ilgari qo'lda o'zgartirish jim saqlanar va haydovchi
  tavsiyadan chetga chiqqanini bilmasdi. Solishtirish tartibi: kechikadigan
  mijozlar soni → jami kechikish daqiqasi (soni bir xil bo'lsa ham bir soat
  kech borish muhim) → km/vaqt; tavsiya kechikishni oshirsa hech qachon
  «yaxshiroq» emas; arzimas farq (< 2 km va < 10 daqiqa) aytilmaydi.
  «Optimal tartib» natijasi ham SHU `recommended` dan (bosishdan oldingi
  taxmin — ikkala tartib bir paytda hisoblangan): ikki taxminni solishtirish
  o'tgan vaqtni «9 daqiqa kech tugatasiz» qilib ko'rsatardi.
  **«Ulgurmaysiz» ro'yxati — har buyurtma QATOR** (`routeLateItems`, web va
  mobil): #raqam va ism, «Kelishilgan: … · Yetib borasiz: …», qizil «… kech»
  va «Qo'ng'iroq» tugmasi (xabar aynan qo'ng'iroqni so'raydi). Mobil
  `Callout` ga shu uchun ixtiyoriy `children` qo'shilgan.
  **Reys HOZIRGI mijozdan keyin boshlanadi** (`activeLead`,
  `findActiveStopRow` — «bir vaqtda bitta mijoz» to'sig'i bilan BITTA so'rov,
  `active-stop.query.ts`). Ilgari «Menga biriktirilgan» reysi haydovchi
  to'g'ridan-to'g'ri 1-mijozga boradi deb hisoblanar, «Yo'lda» dagi mijoz
  e'tiborga olinmasdi — vaqtlar 20–40 daqiqa erta chiqardi. Endi: yetib
  kelgan bo'lsa (tugma yoki joydan) qolgan turish vaqti, aks holda u yergacha
  yo'l + turish; keyingi mijozlar O'SHA nuqtadan va o'sha paytdan
  (`summary.activeStop`, `from: 'active'`). Ekranda «Hozirgi mijoz #284
  tugagach hisoblandi (~14 daqiqa qoldi)», kartada «hozirgi mijozdan 9,9 km».
  Nuqtasi yo'q faol mijozda taxmin qilinmaydi va bu aytiladi. Taxmin
  bitta manzilda ham; yo'lda har 1 daqiqada, aks holda 2 daqiqada
  yangilanadi (har amaldan keyin darhol). Kechikish operator/mijozga
  avtomatik aytilMAYDI — alohida qaror.
  Manzilda turish QOTIRILMAGAN: korxonaning oxirgi 30 kundagi
  tashriflari medianasi (`order_visits`: yetib kelish → ketish/amal,
  2 soatdan uzoq yozuv olinmaydi), olib kelish va yetkazish ALOHIDA,
  kamida 5 tashrif, 3–45 daqiqa; kam bo'lsa 10 va matn «~10» (o'rtacha
  emas) deydi (`stopServiceMinutes`, `OrderStopRouteService.serviceMinutes`,
  1 soat kesh). «Optimal tartib» ham shu raqam bilan. Tirbandlik
  hisobga OLINMAYDI (OpenStreetMap yo'l vaqti).
- **Reys — BITTA KUNNING rejasi** (`route-day.ts` → `groupByRouteDay`,
  server aksi `time-window.util.ts` → `routeDayOf`; guard solishtiradi).
  Ilgari «Menga biriktirilgan» dagi hamma buyurtma bitta reys edi:
  ertangi «kun davomida» mijozga kechasi «~01:11 yetib borasiz», «Optimal
  tartib» esa ertangini bugungilar orasiga qo'yardi. Kun = kelishilgan vaqt
  boshlanadigan Toshkent kuni; o'tib ketgani — BUGUN (kechikkan, tepada);
  vaqtsiz — alohida, reysga kirmaydi. Ekranda KUN CHIPLARI — «Bugun 4 ·
  Ertaga 4 · Keyinroq 1 · Vaqtsiz 1» (foydalanuvchi tanlagan variant; ketma-ket
  bo'limlar «yaxshi emas» deb rad etilgan): bir vaqtda BITTA kun, «Bugun»
  doim (bo'sh bo'lsa «Bugun reys yo'q» + keyingi kunga tugma), qolganlari
  faqat buyurtma bo'lsa. Reys sarlavhasi, taxmin, km, «Ulgurmaysiz» va
  «Optimal tartib» faqat «Bugun» da; boshqa kunda — izoh qatori va raqamsiz
  yig'ilgan kartalar. Server ham faqat bugungilarni tartiblaydi, qolganlari
  reysdan keyin avvalgi tartibda (`optimizePickupStops` /
  `optimizeDeliveryStops`). Reys tablarida hammasi BITTA sahifada
  (`limit: 100`) — aks holda chip sonlari yarim bo'lardi. Ish vaqtidan
  tashqarida (`summary.afterHours`, davomat `workStart`/`workEnd`) qoidalar
  ro'yxatida «Hozir ish vaqtidan tashqari…» qatori; taxmin baribir hozirdan.
- **Haydovchi SAFARI** (`driver_trips` + `driver_trip_pauses`,
  `DriverTripService`, qoidalar sof — `orders/trip-rules.ts`, holat BITTA
  so'rovdan — `trip-state.query.ts`; migratsiya `1793000000000`). Ilgari
  «reys» tushunchasi yo'q edi: mashina to'lib sexga qaytsa yoki haydovchi
  yoqilg'iga ketsa, vaqtlar hamon «hozirdan ketma-ket» hisoblanar,
  dispetcherga soxta «yetib bormadi» chiqardi. Kelishilgan qarorlar:
  - safar O'ZI boshlanadi — birinchi «Yo'ldaman» / «Yetkazishni boshlash»
    (`ensureStarted` o'sha tranzaksiyada); mashina bo'shasa o'zi yopiladi
    (`endIfVanEmpty` — topshirish va oxirgi yetkazishdan keyin); kechagi
    yopilmagan safar bugun ochiq SANALMAYDI (`isTripOpenToday`);
  - safargacha — REJA: «Bugungi reja», «Hozir chiqsangiz … tugatasiz»;
  - TO'XTASH — sabab (yoqilg'i/tushlik/ta'mir/boshqa) + taxminiy vaqt
    (5–180): reys qolgan daqiqaga suriladi, dispetcherda «yetib bormadi»
    va «signal yo'q» chiqmaydi (`logisticsAttention` → `paused`);
  - «Sexga qaytaman» (mashina to'ldi) — qolganlari KEYINGI safar: hisob
    sexdan, topshirishdan (`WORKSHOP_HANDOVER_MINUTES`) keyin; sexda
    «Mashinadagilarni topshirish» — BITTA amal (`completePickupAll`, har
    biri oddiy `completePickup`);
  - reys oxiriga «sexga ~HH:MM» qo'shiladi (`returnAt`).
  **Sexda yuklangan gilam safar EMAS** — haydovchi hali sexda turibdi
  (foydalanuvchi ko'rsatgan), safar birinchi manzilga yo'lga chiqqanda boshlanadi.
  Haydovchi AMALDA yo'lda (olib kelish yoki yetkazishga chiqqan), lekin
  yozuv yo'q bo'lsa — safar TIKLANADI (`loadOrInferTripState`): aks holda
  funksiyadan oldin yo'lga chiqqan haydovchida «To'xtash» umuman chiqmasdi
  (foydalanuvchi topgan). Panel — `DriverTripBar` (web `pages/tasks`, mobil
  `features/tasks`); reja holatida ham ko'rinadi va safar qachon
  boshlanishini aytadi (yashirilganda haydovchi tugmani topolmagan).
  **Haydovchi ekranlari — «Hozir» va «Reja», tur tablari YO'Q** (2026-10-30,
  foydalanuvchi bilan kelishilgan; eski Olib kelish/Yetkazish va ichidagi 10
  ta bosqich tabi olib tashlangan: haydovchi «qaysi bosqich?» emas, «hozir
  nima qilaman?» deb o'ylaydi). Menyu: Bosh sahifa (kun xulosasi, ALOHIDA,
  aralashmaydi), «Hozir» (`/tasks`, `DriverNowView`) va «Reja»
  (`/tasks/plan`, `DriverPlanPage`, mobil tab `plan`: Bugun, Ertaga, Keyinroq,
  Vaqtsiz, Navbat, Xarita). Boshqa haydovchilar — faqat SON
  (`otherDriversToday`), mijoz va pul ma'lumoti berilmaydi. Tarix —
  «Natijalarim». Eski `/tasks?phase=…&stage=…` havolalari
  `legacyDriverTaskHref` bilan yangi joyiga boradi (`driver-now.ts`, web va
  mobil). Sex birinchi manzil bo'lsa olinadigan kartalar ochiq — «Qabul
  qildim» ularda. Mashinada topshiriladigan gilam bo'lsa ham reysda SEX
  to'xtashi chiqadi («Sex — 1 ta topshirish, 2 ta olish»), tugma shu yerda.
  Guard: `modules/orders/utils/driver-now.spec.ts`.
  **«Hozir» — BITTA savol: hozir nima qilaman (2026-11-12, kelishilgan;
  avvalgi «to'rt raqam + besh bosqichli chiziq + uch tab» varianti bekor —
  telefonda «Yetib keldim» 1286 px da, ekrandan tashqarida edi).** Tepada
  `DriverWorkBar` — ish kuni, yo'l holati va mashina BITTA ixcham qatorda,
  «Oxirgi buyurtmalar», «Ishni tugatish», «To'xtash», «Sexga qaytaman» va
  mashina «⋯» ortida (ochilsa to'liq panel + «Yig'ish»). To'liq panel O'ZI
  ochiq turadi, amal kutilganda: ish boshlanmagan, to'xtashda, sexga
  qaytyapti, mashina so'rovi, kechadan mashinada gilam. Ostida
  `DriverRouteView view="work"`: hozirgi ish (yoki reysning birinchisi)
  asosiy tugmasi bilan birinchi ekranda, «Keyin — bugungi reys (N)», so'ng
  «Bugun olib kelinadi». «Mashinamda» — tab emas, pastda ochiladigan qator.
  Haydovchi matnlarida «safar» yo'q («Yo'ldasiz», «keyingi reys»).
  **Bosh sahifa QOLADI** (foydalanuvchi talabi), lekin «Hozir» ni
  takrorlamaydi: holat jumlasi + «Ishga o'tish», «Bajarildi» / «Qoldi»
  (`driverTodayKeys` — «Hozir» bilan bir manba), haq, va faqat BOR muammo
  (topshirilmagan pul, kechikkan yetkazish, kechadan mashinada gilam).
  «Reja → Navbat» da muddat chiplari yo'q (`DriverTasksList hideUrgency`).
  Bosqich chizig'i (`DriverFlowBar`) ekrandan olib tashlangan, hook
  (`useDriverFlow`) qoladi.
  **Kun BOSQICHLARI — bitta ketma-ketlik** (2026-10-30, foydalanuvchi
  «reja ham, hozir ham chalkash» deb rad etgan; `driverFlowStep`, `useDriverFlow`,
  `DriverFlowBar`, web va mobil): Yuklash → Reys → Yo'lda → Sexga → Tugadi. Safar
  faqat «Yo'lga chiqish» (reysdagi birinchi mijoz, `firstRouteStop`) yoki
  kartadagi «Yo'ldaman» bilan boshlanadi. Hamma gilam olingach Reys bosqichi o'zi
  ochiladi. Mashina bo'sh bo'lsa «Olmasdan chiqish» (`skip`, `loadDone`,
  ogohlantirish bilan), qolganlari keyingi safarga. «Yo'ldaman» bekor qilinsa va
  safarda hech narsa bajarilmagan bo'lsa safar yopiladi (`closeIfNotDeparted`),
  haydovchi Reys bosqichiga qaytadi; oldindan yozilgan buyum bekor qilishni
  to'smaydi, faqat «Mashinaga oldim» to'sadi. «Keyingi manzillar» tabi faqat
  Yo'lda bosqichida; sexga qaytayotganda hozirgi ish — topshirish.
  **«Mashina to'ldi»** (`POST /orders/driver/route/van-full`,
  `users.driver_route.vanFull`, kun bo'yicha): sig'im tizimga noma'lum, shuning
  uchun haydovchi sex kartasida o'zi aytadi. Sexda qolganlari reysdan chiqadi
  (`leftAtWorkshop`, «Hozir» tepasida bekor qilish bilan), mashina bo'shaguncha
  tizim unga hech qaysi turdan yangi ish bermaydi (`ctx.loadFull`), bo'shagach
  belgi o'zi tushadi. Tizim bergan va yuklanmagan buyurtma `releaseNotLoaded`
  bilan navbatga qaytadi, dispetcher bergani haydovchida qoladi.
  **GIBRID REYS QOIDASI (2026-11-12, foydalanuvchi bilan kelishilgan —
  pastdagi «tartibni haydovchi tanlaydi» ni ALMASHTIRADI).** Reysning
  umurtqasi — yetkazishlar (manzil va vaqt aniq). Olib kelish reysga faqat
  ANIQ nuqta bilan kiradi; nuqtasi TAXMINIY (`search`/`map`) yoki YO'Q
  olib kelish reysda emas — `DriverRouteService.todayStops` → `loose`,
  javobda `loose` kalitlari, ekranda reys ostida «Bugun olib kelinadi»
  (vaqtsiz, raqamsiz, «qo'ng'iroq qilib boring»). Sababi: gilam yuvishda
  olib kelish nuqtasi ko'pincha operator taxmini, unga «~19:35 yetib
  borasiz» va «Optimal tartib» yolg'on edi. Bosqich, «qolgan manzil» va
  «Yo'lga chiqish» reys + `loose` dan (`driverTodayKeys`). Tartib tanlovi
  OLIB TASHLANGAN: doim «avval yetkazish» (`loadPref` saqlanganini
  o'qimaydi, `PUT …/route/mode` eski mobil uchun qoldi va e'tiborsiz),
  «Optimal tartib» tugmasi yo'q (`RoutePlanHeader hideOptimize`) —
  «Tavsiyani qo'llash» qoladi, `betterMode` taklifi yo'q. Taqsimlash:
  taxminiy nuqtali olib kelish yo'l bilan emas, ISH YUKI bilan beriladi
  (`pickLooseDriver`, tavsiyada `approxPin`); nuqtasizi avvalgidek
  `no_location`. «Yo'l-yo'lakay» qo'shish hozircha faqat bir joydagi
  tashrif (aniq nuqtali olib kelish yetkazishlardan keyin). Guard:
  `dispatch/order-dispatch.int.spec.ts` («gibrid reys»).
  **«Bugungi reys» — olib kelish va yetkazish BITTA ro'yxatda** (web
  `DriverRouteView view=current|next|plan`, mobil `DriverRouteMixedList`). Server — `DriverRouteService` (`GET|PUT /orders/driver/route`,
  `PUT …/route/mode`, `POST …/route/optimize`, `POST …/route/plan`):
  bugungi manzillar ikkala turdan (`pickupRouteStops` /
  `deliveryRouteStops`, faol mijoz chiqariladi — reys u tugagan joydan),
  kalit `phase:orderId`. **Tartibni haydovchi tanlaydi va istalgan payt
  almashtiradi** (`DriverRouteMode`: avval yetkazish — ODATIY, chunki
  odatda ertalab yetkaziladi; aralash; avval olib kelish) — tanlov
  `users.driver_route` da ESLAB QOLINADI, navbat esa faqat O'SHA kuni
  (`day`). Tanlov almashsa navbat serverda O'ZI qayta quriladi.
  Optimallash — `planGroupedRoute` (`routing-rules.ts`, sof): har guruh
  o'z ichida `planTimedRoute`, keyingisi oldingisining OXIRGI manzilidan va
  o'sha paytdan; «Aralash» — bitta guruh. Har manzil O'Z turishi bilan
  (`serviceMin` massiv: olib kelishda o'lchash uzoqroq) — faktda
  «yetkazishda ~8, olib kelishda ~12 daqiqa» (`stopMinutesByLeg`).
  **«Hozir» bloki — reys ustida** (`useActiveDriverStop`, web
  `DriverRouteView`, mobil `DriverRouteMixedList`): yo'lda yoki mijoz
  oldida turgan buyurtma (`activeStop`) TO'LIQ karta bo'lib tepada, ostida
  «Keyin — bugungi reys». Reys faol mijozni ATAYLAB chiqarib tashlaydi
  (u tugagan joydan hisoblanadi), shuning uchun ilgari haydovchi reysda
  faqat «Keyingi» ni ko'rardi va hozirgi ishini boshqa tabdan izlardi
  (foydalanuvchi ko'rsatgan). Reysda boshqa manzil bo'lmasa — «bugungi
  reysdagi oxirgi manzil».
  **Navbatdan chetlab o'tish** = kartadagi «Yo'ldaman» / «Yetkazishni
  boshlash»: manzil faol bo'lib reysdan chiqadi va QOLGANLARI o'sha joydan
  qayta tartiblanadi. Bu SERVERDA (`DriverRouteService.get`): navbat
  ASOSI (`basis` — faol mijoz + manzillar to'plami) o'zgarsa — boshqa
  mijozga yo'l oldi, yangi buyurtma tushdi, biri yakunlandi — navbat o'zi
  qayta tuziladi, qaysi ekran yoki qurilmadan bosilgani muhim emas (avval
  faqat ochiq «Bugungi reys» ekrani qilardi). FAQAT haydovchi navbatni
  qo'lda surmagan bo'lsa (`manual`), aks holda uning tartibiga tegilmaydi.
  **Tavsiya BARQAROR** (`bestRoute`, `order-stop-route.service.ts`):
  `planTimedRoute` taxminiy va natijasi boshlang'ich tartibga bog'liq edi —
  «Avval yetkazish» o'zi tuzgan navbatga darrov «eng qulayi emas, 25 km kam
  yurasiz» der edi (foydalanuvchi ko'rgan). Endi bir nechta boshlanishdan
  (joriy, teskari, chegara bo'yicha) quriladi, yaxshilanish to'xtaguncha
  takrorlanadi va JORIYDAN faqat aniq yaxshi bo'lsa olinadi; «Optimal
  tartib» ham, taxmindagi tavsiya ham SHU funksiyadan. Guard:
  `orders/best-route.spec.ts`. Izoh («Tartib va vaqt qanday hisoblanadi?»)
  «Bugungi reys» da o'z bandlari bilan (`routeHowItems(…, mixed)`: reys
  tartibi, boshqa mijozga borish, har turning turishi, sudrashsiz).
  **SEX TO'XTASHI — «Sex — N ta gilamni olish»** (`WORKSHOP_STOP_ID =
  'workshop'`). Bugun yetkaziladigan, lekin gilami hali SEXDA turgan
  buyurtmalar («Menda»: `ready_for_delivery`, `workshop_released_at IS
  NULL` — `heldDeliveryRouteStops`) reysga kiradi: o'zlari alohida
  manzil bo'lib emas, BITTA sex to'xtashi orqali (turish
  `WORKSHOP_HANDOVER_MINUTES`), ulardan keyingi yetkazishlar sexdan va
  o'sha paytdan hisoblanadi. Tartib SEGMENT bilan (`segment`, `bestRoute`
  segmentdan chiqarmaydi): safar boshlanmagan — sex 0, qolganlari 1
  (ertalab avval sexga); safarda — mashinadagilar va olib kelishlar 0,
  sex 1, sexdagilar 2. Sexdagi yetkazish bilan bir joydagi olib kelish 2
  ga o'tadi — bitta tashrif bo'lsin. Sexga qaytayotganda yoki sex nuqtasi
  yo'q bo'lsa to'xtash yo'q. Bu yerga faqat REJALASHTIRILGAN yetkazish
  tushadi (rejalashtirish qadoqlangandan keyin) — «tayyor emas» holati
  YO'Q. Kartada har buyurtmaning ombor joyi yoki javoni
  (`workshopPickupPlaces`) va izoh: har kartada «Qabul qildim» bosiladi.
  Web `WorkshopStopCard` (`pages/tasks`), mobil `features/tasks`.
  **Karta matni** (foydalanuvchi «chalkash» degan): BUYURTMA soni, gilam
  emas («Sexdan olish — 2 ta buyurtma» — bitta buyurtmada bir nechta buyum);
  ostida NEGA («Bu yetkazishlar sizda, gilamlari hali sexda»); hisob
  sexdan boshlansa «~16:25 yetib borasiz · sexdan 0 km» emas — «Reys sexdan
  boshlanadi» (`workshopStopLine`); joy yorlig'i bilan («Javon D2» /
  «Ombor A», `workshopPickupPlaceLabels`); izohda kim beradi va «Qabul
  qildim» qayerda (rolsiz — «sexdagi xodim»).
  Taqsimlash (qaysi buyurtma qaysi haydovchiga) — pastdagi «Buyurtmalarni
  haydovchilarga TAQSIMLASH».
  **BITTA TASHRIF — bir joydagi bir nechta ish** (`same-spot.ts`,
  backend va `modules/orders/utils` — `SAME_SPOT_METERS` = 60, guard
  tenglikni tekshiradi). Gilam yuvishda «tozasini topshirib, kirini olib
  ketish» oddiy hol; ilgari «Avval yetkazish» ularni 1- va 5-o'ringa
  ajratib, haydovchini bir uyga ikki marta yuborardi (+17 km). Endi:
  `bestRoute` bir joydagilarni BITTA to'xtash qilib rejalaydi (turishlar
  qo'shiladi, oraliq — eng qat'iysi, ichida tanlangan tartib turi
  birinchi); «bir vaqtda bitta mijoz» to'sig'i o'sha joydagi ikkinchi
  ishni o'tkazadi (`assertNoOtherActiveStop` → `findActiveStopRows` +
  `sameSpot`; kartada ham — `activeStop.lat/lng`); ro'yxatda ular bir
  ramkada, «Bitta tashrif — shu manzilda 2 ta ish» (`groupSameVisits`,
  web va mobil). **Boshqa tartib kamroq kechiktirsa — aytiladi**
  (`summary.betterMode`, `otherModeGain`): faqat KECHIKISH bo'yicha (km
  uchun haydovchi tanlovi buzilmaydi) — kamroq mijozga kechikadi yoki
  jami ≥ 20 daqiqa kam; faktda «Aralash tartibda 1 ta mijozga kamroq
  kechikasiz» + «O'tish». Surish — kartadagi «Reysda yuqoriga/pastga» (`onRouteMove`,
  umumiy navbatga saqlanadi), kartalarda tur belgisi (`showPhase`).
  Mashina SIG'IMI noma'lum — «avval olib kelish» da mashina to'lib qolishini
  tizim bilmaydi, shuning uchun tanlov haydovchida. Migratsiya
  `1793010000000-DriverRoute`. Guard: `routing-rules.spec.ts`
  («guruhli reys»).
  **To'xtash o'zi tugaydi — haydovchi «Davom etish»ni unutishi normal**
  (foydalanuvchi bilan kelishilgan): ish amali («Yo'ldaman», «Mashinaga
  oldim», «Yetib keldim», topshirish, yetkazish — `endOpenPause`) yoki
  HARAKAT (REJALANGAN vaqt tugagach, kamida 3 daqiqadan keyin, tracker/telefon
  ≥ 3 m/s — `pauseMoveCheckFrom`, `settlePauseByMovement`, o'qishda) to'xtashni
  yopadi. Reja ichidagi harakat to'xtashning o'zi: shoxobchaga haydash ham.
  To'xtash safarga bog'lanmaydi: yuksiz haydovchi ham oladi (`openForPause`),
  tugagach yuksiz safar yopiladi (`closeEmptyTrip`, ekran rejaga qaytadi) va
  sexga qaytayotganda ham ishlaydi — qaytish to'xtashdan keyin davom etadi. Cho'zilsa —
  «Uzaytirish» OYNASI (qancha qolgani, +10/15/30/60 va yangi
  taxminiy yo'lga chiqish vaqti; `pause/extend`, jami ≤ 360) — panelda
  tugmalar qatori emas, bitta tugma. Reja + 15 daqiqadan
  (`PAUSE_OVERRUN_GRACE_MINUTES`, `pauseStatus`) keyin ham turgan bo'lsa
  jimlik TUGAYDI: dispetcherga `pause_overrun` («Bekzod to'xtashdan
  qaytmadi — Yoqilg'i, 15 daqiqa edi, 40 daqiqa o'tdi», bildirishnoma
  `logistics_pause_overrun`) va oddiy «yetib bormadi» / «signal yo'q» qaytadi.
  Taxtada haydovchi ostida «To'xtashda: Yoqilg'i · 8 daqiqa qoldi / oshdi»
  (`openPausesForCompany`, `drivers[].pause`). Safar «Ishdan ketdim» va
  mashinani «Topshirish» bilan YOPILADI (`endTripForDay` →
  `closeOpenVehicleShift`) va o'sha kuni qayta TIKLANMAYDI — «bugun boshqa
  ishlamaydi» holati. Tungi smena yo'q, shuning uchun safar kun bo'yicha.
  **Sexga qaytish SABABI bilan** (`TRIP_RETURN_REASONS`: mashina to'ldi,
  ish vaqti tugadi, boshqa — «nosoz» ATAYLAB yo'q: buzilgan mashina
  sexga yura olmaydi, yo'lda tuzatiladigani to'xtash «Ta'mir»; `driver_trips.return_reason`) — oynada
  to'xtash kabi ikonkali kataklar; haydovchi panelida «Sexga qaytyapsiz:
  Mashina to'ldi», taxtada «Sexga qaytyapti: …» (`returningTripsForCompany`,
  `drivers[].returning`). Sabab ixtiyoriy — eski mobil ilova yubormaydi.
  Guard: `orders/trip-rules.spec.ts`.
- **Reysda kartalar YIG'ILADI** (foydalanuvchi tanlagan variant):
  «Keyingi» (birinchi) to'liq ochiq, qolganlari ixcham —
  `DriverStopCompact` (web `pages/tasks`, mobil `features/tasks`): o'rin,
  taxmin, kelishilgan vaqt + manzil, «Qo'ng'iroq» va «Navigatsiya», ↑/↓.
  Bosilsa ochiladi, ochiq kartada «Yig'ish». Ochiq kartada ham reysda:
  «Sizga biriktirilgan» banneri yo'q (hammasi haydovchiniki), buyumlar
  jadvali bitta «Buyumlar (N) · summa» qatoriga yig'ilgan (mijoz oldida —
  nuqson rasmi uchun — ochiq). Ilgari 8 manzil ~5700px edi, endi ~2100px.
  Faqat reys bosqichlarida (`isDriverRouteStage`), boshqa ro'yxatlar
  o'zgarmagan.
  **Karta yuzida faqat oddiy strelka** (`ExpandToggle` — odatda fonsiz,
  hoverda TO'RTBURCHAK tugma; ramka va dumaloq hover rad etilgan). Reysda surish (↑/↓) karta yuzida EMAS: kompyuterda
  chapdagi ⠿ bilan sudrash, ochiq kartaning amallar qatorida «Reysda
  yuqoriga / pastga». Ikki katta ↑↓ + «Ochish» so'zi, keyin ramkali
  vertikal ↑/↓ guruhi + dumaloq strelka — ikkalasi rad etilgan. Hoverda
  FAQAT soya: fon kulranglashsa karta sahifaga qo'shilib ketardi, hoshiya
  rangi o'zgarsa shoshilinch/tezkor kartaning qizil/sariq chizig'i
  yo'qolardi (shunday xato bo'lgan).
- **«Optimal tartib»** (`planTimedRoute`, `StopWindow {open, close,
  exact}`): manzillar chegarasi tartibida eng arzon joyga qo'yiladi —
  kechikadiganlar soni → jami kechikish → aniq vaqtdan surilish → reys
  tugashi. Oraliq boshidan oldin yetib borilsa KUTILADI (erta borilmaydi),
  «kun davomida» yo'l bo'yicha qulay joyga tushadi, aniq vaqtdagi 30
  daqiqalik muhlat rejada ataylab sarflanmaydi. Ilgari vaqt nuqta edi va
  oraliq boshi qat'iy muddat bo'lib, «kun davomida» doim «ulgurmaydi»
  chiqardi.
- **Matn mijoz aytganidek**: «Ertaga, kun davomida», «Bugun, 14:00–17:00»,
  «2-noyabr, 14:00 gacha» — Telegram (`formatOrderWindow`), push,
  bildirishnoma (`data.windowEnd/windowKind` → `when`), AI, kartalar.
  «Ertaga 00:00» hech qayerda chiqmasin.
- **Forma** — `TimeWindowField` (web `components/orders`, mobil
  `features/orders`): kun → mijoz nima dedi (ikonkali kartalar) → soat →
  «Mijozga aytiladi». Kechikish qoidasi formada ATAYLAB yozilmaydi —
  operator vaqt kelishadi, kechikish haydovchi/rahbar tushunchasi
  (foydalanuvchi «nega kechikish haqida ma'lumot berilyapti?» deb rad
  etgan). Ixtiyoriy maydonda «Vaqt kelishildi» O'CHIRGICHI: o'chiq —
  bitta «Vaqt hali kelishilmagan» qatori (navbatda turadi, kechikmaydi);
  qayta yoqilsa oxirgi tanlov qaytadi. Avvalgi «Vaqtni olib tashlash»
  havolasi + punktir quti rad etilgan. Tez oraliqlar (ertalab/tushdan
  keyin/kechqurun) — yorliq, qoida emas.
  **Soat — erkin kiritish EMAS, 15 daqiqa qadamli RO'YXAT**
  (`TIME_STEP_MINUTES`, `timeSlotOptions`; web `TimeSelect`, mobil `Select`):
  «18:12 – 20:12» mijozga aytiladigan vaqt emas (foydalanuvchi ko'rsatgan).
  **O'tib ketgan vaqt tanlanmaydi:** o'tgan kun (web `min`, mobil
  `minimumDate`), bugun o'tgan soatlar ro'yxatda yo'q (boshlanish — hozirgi
  qadamdan, 14:07 da 14:00; tugash — keyingisidan), tez oraliq bugun
  kesiladi yoki o'chadi (`presetForDay`). Qoida `timeWindowDraftError`
  (`errors.step`, `errors.pastTime`) — eski qadamsiz/o'tgan qiymat ro'yxatda
  ko'rinadi, lekin saqlash uchun qayta tanlanadi. Server ham: O'ZGARGAN
  oraliq oxiri o'tgan bo'lsa rad (`assertWindowNotPast`; o'zgarmagani jim —
  kechikkan buyurtmaning boshqa maydonini saqlash yiqilmasin). Qadamni server
  talab QILMAYDI — eski mobil ilova erkin soat yuboradi. Botdagi «Bugun/Ertaga» va ombordagi taxminiy sana
  formani «kun davomida» bilan ochadi — operator o'zgartiradi.
- **Vaqt qatori bosqichga qarab** (haydovchi kartasi, web va mobil): olib
  kelish vaqti (KELISHILGAN) faqat gilam hali olinmaguncha; «Mashinada» da
  o'rnida «Mijozdan olindi: Bugun 23:26 · 6 daqiqa oldin» (yetkazishda —
  «Sexdan olindi», yetkazish vaqti qoladi — u hali oldinda). Ilgari
  «Mashinada · Hozirgina» (tab nomining takrori) va o'tib ketgan «Olib
  kelish vaqti» yonma-yon turib chalkashtirardi.
- **Kartadagi belgi** — `TimeWindowBadge` / `timeWindowStateLabel`: hali
  erta → «… dan keyin», ichida → «Hozir borish mumkin», oxiriga bir soat →
  «… ichida ulgurish kerak», o'tdi → «… kechikdi».
- Sex buyurtmasida olib kelish vaqti haydovchi olmaguncha buyurtma
  sahifasidan o'zgartiriladi (admin tahriri, «pickup» bo'limi).

Guardlar: `common/utils/time-window.util.spec.ts`,
`frontend/src/modules/orders/utils/time-window.spec.ts` (muhlat bir xil,
vaqt kiritiladigan 8 ekran `TimeWindowField` ishlatadi).

### Buyurtmalarni haydovchilarga TAQSIMLASH

Foydalanuvchi bilan kelishilgan model (`common/settings/dispatch-rules.ts` —
sozlama va sof qoidalar, modul `modules/dispatch`, migratsiya
`1793020000000-OrderDispatch`). Ilgari navbat — «kim birinchi bossa»
poygasi edi, xabar BARCHA haydovchilarga ketardi, yetkazish navbati esa jim.

- **Usul — korxona sozlamasi** (`companies.dispatch_rules`, «Sozlamalar → Ish
  qoidalari», `DispatchSettingsCard`, `GET|PUT /dispatch/settings`, saqlash
  faqat rahbar): `manual` (STANDART — bugungi xatti-harakat), `suggest`
  (tayinlash oynasida tavsiya), `auto` (tizim beradi). `offersFrom` — «Buyurtma berish boshlanishi» (07:00):
  undan oldin TIZIM bermaydi. **Cheklovlar faqat tizim rejasiga, odamni TO'SMAYDI**
  (foydalanuvchi: «fors-major bo'ladi, ish to'silmasin»): haydovchi navbatdan istalgan
  payt o'zi oladi, dispetcher biriktiradi. `from`/`to` — «Mijozlarga
  borish vaqti», haydovchi ish vaqti EMAS: tik soat bilan to'xtamaydi, oraliq
  faqat vaqti kelishilmagan buyurtmaga (`visitWindow`), kelishilgan vaqt ustun
  (vaqtdan tashqari buyurtmani — 06:00 yoki 22:00 ga kelishilgan — tizim bermaydi,
  `isOffHoursOrder`: haydovchi navbatdan o'zi oladi; `to` = `00:00` — yarim tungacha;
  `off_hours_order_open`, hech kim olmasa dispetcherlarga
  `off_hours_order_unclaimed`, ertalabkisi oldingi ish kunida — `offHoursNoticeDue`;
  yo'ldagi buyurtmali mashinaga «ish vaqtidan tashqari» va «bazaga qaytmadi» signali
  chiqmaydi). **Gilam mashinada qolib ish tugasa** (`carpetsInVan`): to'silmaydi
  (sex yopiq bo'lishi mumkin), oyna ogohlantiradi, mashina navbati YOPILMAYDI
  (`closeOpenVehicleShift`, `closeStaleAssignments`), ertalab `driverFlowStep` → `return`
  («Avval sexga topshiring») va `stuck_in_van` + `overnight` — jiddiy, qayta xabar. **Biriktirilgan vaqtdan tashqari ishni ekran TO'SMAYDI** (`offHoursWork`, `isDutyActive`):
  ish kuni yopiq bo'lsa ham 4 soat qolganda tugmalar ochiq, «Ishga keldim» sexdan uzoqda
  rad etilishi mumkin; yo'lga chiqish ish kunini o'zi ochadi. Ish kuni sanasi va safar
  ham 04:00 da almashadi (`dutyDateOf`, `isTripOpenToday`). Reys kuni 04:00 da
  almashadi (`ROUTE_DAY_START_MINUTES`, faqat aniq vaqtli buyurtmaga; hisobot,
  kassa va maosh kuni o'zgarmaydi), oraliq yarim tundan o'tadi. Haydovchi vaqti maoshdan
  chiqadi (`hasFixedHours`, alohida belgi YO'Q): faqat buyurtmadan haq oladigan
  o'zi tanlaydi va «Oxirgi buyurtmalar» (`driver_duty_days.last_orders_at`) ni
  bosadi; oylik/kunlik — davomat jadvali, ish vaqtiga sig'maydigan berilmaydi
  (`windowWithinShift`), tugma ish tugashidan 1 soat oldin. Yo'l teng bo'lsa
  bugun kam bajargan oldin (`DONE_WEIGHT_MINUTES`). IKKI chegara (`capacitySkip`,
  faqat avtomatikda — tavsiyada dispetcher ataylab ko'proq beradi):
  `pickupAhead` (4) — haydovchida hali mashinaga olinmagan olib kelishlar
  («oldinda»), biri olinishi bilan keyingisi; `deliveryPerTrip` (5) — gilami
  sexda turgan yetkazishlar («bir safarga»). Eski `maxOpen` o'qishda
  `pickupAhead` bo'ladi (DTO uni qabul qiladi, e'tiborsiz). Mashina SIG'IMI
  tizimga noma'lum — `deliveryPerTrip` MAKSIMUM, kvota emas.
- **Sexda YUKLANMAGAN yetkazish navbatga qaytadi** (`releaseNotLoaded`,
  sof `leftAtWorkshop`): tizim bergan (`auto`), sexdan berish boshlanmagan
  buyurtma; haydovchi u berilgandan KEYIN sexdan boshqalarini olib ketgan
  (`workshop_released_at`) va 10 daqiqa (`DISPATCH_LOAD_GRACE_MINUTES`)
  o'tgan. Iz — `order_driver_returns.reason = 'not_loaded'`; `declinedBy`
  uni faqat haydovchining safari yopilguncha hisobga oladi (keyingi
  yuklashda sig'ishi mumkin). Navbat kartasida «… sexdan olmadi».
- **Yangi kelgan haydovchiga o'tkazish** (`rebalance`, sof
  `rebalanceWorth`): faqat YETKAZISH, faqat `auto`, gilam javonda va
  buyurtma oxirgi ish kuni boshlanishidan OLDIN berilgan; ball
  ≥ 15 daqiqa yaxshi va kechiktirmasa (har kichik farqda «sizdan olindi»
  xabari yog'ilmasin). Olib kelish KO'CHIRILMAYDI (haydovchi mijozga
  qo'ng'iroq qilgan bo'lishi mumkin) — taxtada `pickup_imbalance` tavsiyasi:
  ishdagi haydovchida ≥ 3 ta kutayotgan olib kelish va boshqa ishdagi
  haydovchi bo'sh (`PICKUP_IMBALANCE_MIN`), amal — haydovchi paneli.
  Sozlama kartasi: har qoida qator (belgi, nom, bir qator izoh, o'ngda
  − N +), ostida «Tizim kimga beradi» izohi.
- **KIM BERGAN — qoidaning markazi** (`orders.pickup_assign_source` /
  `delivery_assign_source`: `manual` | `auto` | `claim`). Bo'sh + haydovchi
  bor = eski yozuv, DISPETCHERNIKI deb o'qiladi (`effectiveAssignSource` —
  shubhada tegilmaydi). Yozuvchilar: dispetcher tayinlashi va qabuldagi
  tanlov — `manual` (faqat haydovchi O'ZGARGANDA, vaqtni tahrirlash pinlamaydi),
  o'zi olish / «Yetkazishni boshlash» / berish taklifi qabuli — `claim`,
  avtomatik — `auto` (`assignDriver` / `assignDeliveryDriver` ning `opts.source`).
  Taxtada (`assignSource`), haydovchi kartasida va panelda «Tizim berdi» /
  «Dispetcher biriktirgan» (`assignSourceKey`, o'zi olgani belgisiz).
- **Haydovchi QAYTARISHI** (`driver-return.ts`, `handBackBlock`): faqat gilam
  qo'lga olinmagan (olib kelishda `pending`, yetkazishda javonda va sexdan
  berish boshlanmagan). Dispetcher biriktirganini o'zi qaytarmaydi — 403 va
  «Qaytarish so'rovi» (`POST /dispatch/orders/:id/return-request`,
  dispetcherlarga `driver_return_request`). Sabab (`DRIVER_RETURN_REASONS`:
  mashina to'la, ulgurmayman, uzoq, mijoz boshqa vaqt aytdi, boshqa — izoh
  majburiy) eski `release-claim` endpointlariga BODY bo'lib keladi (eski
  ilova bo'sh yuboradi — qabul qilinadi). Iz `order_driver_returns`: tizim shu
  buyurtmani unga QAYTA BERMAYDI (`declined`), «mashina to'la» — safar
  yopilguncha olib kelish berilmaydi, rahbar sanaydi. Dispetcher xabarida
  sabab (`pickup_released` / yangi `delivery_released` — ilgari yetkazishdan
  voz kechgan haydovchining O'ZIGA «sizdan olindi» ketardi).
- **Haydovchidan haydovchiga BERISH** (`OrderTransferService`,
  `order_transfer_requests`, `/dispatch/transfers…`): faqat bugun ishdagi va
  qabul qila oladigan hamkasbga (tavsiya tartibida), 15 daqiqa, buyurtmaga
  bitta ochiq taklif. Qabul qilinmaguncha buyurtma BERUVCHIDA (pul topshirish
  naqshi); qabul — oddiy `assignDriver` (jurnal, «sizdan olindi — endi
  Sardor»). Qabulda holat qayta tekshiriladi; boshqa yo'l bilan o'tgan
  buyurtmaning taklifi ro'yxatda ko'rinmaydi. Dispetcher biriktirganini bera
  olmaydi; haydovchi boshqasidan SO'RAY OLMAYDI (ataylab — «tortib olish»
  bahsi). Ekranda vazifalar tepasida `TransferRequestsCard` (web va mobil).
- **«Bugun ishda»** — `driverPresence` (logistika taxtasi bilan BIR qoida)
  endi ish kuni TUGAGANINI ham biladi: safar `checkout` / `released` bilan
  yopilgan va undan keyin mashina ham, amal ham yo'q — `left` (`source:
  'trip'`). Yengil so'rov — `operations/driver-presence.query.ts`
  (`driverPresenceMap`, `poolNotifyDriverIds`). Navbat xabari
  (`new_order_open`, yangi `delivery_pool_open`) faqat ishdagilarga, hech kim
  ishda bo'lmasa — hammaga.
- **Tavsiya / tanlov** (`OrderDispatchService.evaluate`, sof `pickDriver`,
  `rankDriverOptions`): buyurtma har ishdagi haydovchining BUGUNGI reysiga
  qo'shib ko'riladi (`DriverRouteService.stopsFor` — sex to'xtashi va
  segmentlar bilan; `OrderStopRouteService.routeCost`). Ball = qo'shimcha
  HAYDASH vaqti (kutish emas — bo'sh haydovchi kechki buyurtmani «kutish»
  uchun olmasdi) + ish yuki (`LOAD_WEIGHT_MINUTES` × ochiq) + boshqalarning
  qo'shimcha kechikishi. Yangi kechikadigan bo'lsa avtomatik bermaydi.
  Muddati o'tgan buyurtmaning o'z kechikishi hisobga olinmaydi (kimga bersa
  ham kech), ertangisi bugungi reysga qo'shib hisoblanmaydi (`laterDay` —
  faqat ish yuki). Matn bitta sof funksiyada — `modules/dispatch/utils/
  dispatch-text.ts` (`suggestionLine`, web va mobil). Yo'l matritsasi bitta
  so'rovda isitiladi (`warm`), yo'l xizmati yiqilsa 1 daqiqa qayta
  urinilmaydi (`RoutingService.downUntil`) — aks holda oyna 10+ soniya kutardi.
- **Avtomatik tik** (`DispatchScheduler`, har daqiqa, faqat `auto`
  korxonalar, soatlar ichida): avval ishdan ketgan / ish boshlanib bir
  soatdan keyin ham ko'rinmagan haydovchidagi BUGUNGI `auto` / `claim`
  buyurtmalar navbatga qaytadi (dispetcher biriktirgani qoladi — taxtada
  `absent_holds`), so'ng navbat (shoshilinch → tezkor → chegara, ko'pi bilan
  15 ta) beriladi. Bera olmasa sababi `orders.dispatch_block` da va navbat
  kartasida («Tizim bermadi: …» — `no_driver`, `no_location`, `late`, `busy`,
  `near_deadline` — haydovchi qaytargan va vaqt bir soatdan kam qolgan:
  jim qayta berilmaydi). Berilganda dispetcherlik bildirishnomasi o'sha
  («Tayinlagan: Tizim (avtomatik taqsimlash)»).
  **Tik qoidalari (2026-11-12, sof — `dispatch-rules.ts`, int-test
  `dispatch/order-dispatch.int.spec.ts`):** navbat `sweepOrder` bilan —
  tekshirilmaganlar avval, bera olinmaganlar eng eski tekshiruvdan (15 talik
  chegara faqat yo'l hisobiga; ilgari berib bo'lmaydigan 15 ta buyurtma
  ortidagilarni abadiy to'sardi). Bloklangan buyurtma yo'l hisobi bilan
  `DISPATCH_RECHECK_MINUTES` (3) da bir marta qayta ko'riladi (`recheckDue`), yangisi
  darhol — ilgari xaritasiz/kechikadigan buyurtma har daqiqa bekorga hisoblanardi. Yoqilgan yo'l xizmati javob bermay masofa
  taxminiy chiqsa tizim BERMAYDI — `no_route` (`routeCost().approx`,
  `RoutingService.enabled`; `ROUTING_URL=off` da taxmin — kutilgan tartib),
  tavsiyada km oldida «≈». Qaytarib olish `reclaimDue`: «kelmadi» har
  haydovchining O'Z ish boshlanishidan (`driverWorkStartMinute`, taxta bilan
  bir xil), vaqtini o'zi tanlaydigan haydovchining O'ZI olgani (`claim`)
  faqat u ishni tugatganda qaytadi (foydalanuvchi bilan kelishilgan).
  Haydovchi ishidagi «bugun» (bajargani, «mashina to'la», reys navbati,
  yopilgan safar) 04:00 dan — `routeDayKey` / `dutyDayStart`.
- **Menyu: «Sex» — gilam SEX ichida, «Logistika» — gilam sex bilan mijoz orasida**
  (2026-11-12, foydalanuvchi bilan kelishilgan — 2026-11-02 dagi bo'linishni ALMASHTIRADI:
  qabul, qaytgan va sexdan berish «Logistika»da turib, sexdagi odam o'z ishini ikki menyudan
  izlardi). «Sex» (`workshopNavGroup`, `nav.operations`; huquq bo'yicha, bo'sh bo'lsa
  chizilmaydi): Sexga qabul → Qaytgan buyurtmalar → Yuvish → Qadoqlash → Ombor → Sexdan
  berish. «Logistika» (`logisticsNavGroup`): Tayyor buyurtmalar → Haydovchilar → Xarita →
  Mashinalar. Xarita BITTA — «Mashinalar» dagi «Xaritada» bo'limi olib tashlangan
  (`/vehicles?view=map` → `/operations/logistics/map`). «Bajarilmagan ishlar» sahifasi YO'Q —
  taxtadagi «Muammolar» ro'yxatining TEPASIDA (`FailedVisitTile`), son «Haydovchilar»
  bandida; `/failed-visits` taxtaga yo'naltiradi. Mashina muammolari (`vehicleStatus().attention`:
  signal yo'q, tracker jim) ham shu ro'yxatning oxirida — «Ochish» mashina sahifasiga.
  Bitta buyurtma — bitta qator (`deskAttention` → `onePerOrder`: qaytarish so'rovi, so'ng
  jiddiyrog'i) — ilgari bir buyurtma uch tekshiruvdan uch karta bo'lardi. Guard: `lib/logistics-menu.spec.ts`. Har sahifa
  alohida, «Haydovchilar»
  ichiga tiqilmaydi. **Qabul sahifalari gilam QAYERDAN kelgani bilan ajraladi, taqdiri bilan EMAS** (taqdirni qabul
  qiluvchi o'zgartira oladi, unda buyurtma sahifadan sahifaga sakrardi). «Sexga qabul» — birinchi
  marta kelgan (`intent=inbound`, `NEW_INTAKE_SQL`, tablar: Yangi olib kelindi, Mijoz kutilmoqda).
  «Qaytgan buyurtmalar» (`/returned-orders`, `ReturnedOrdersPage`, huquq `canAccessIntake`) —
  mijozga chiqib qaytgan hammasi (`intent=came_back`: `rework` + `not_accepted`, tablar: Qayta
  yuvish, Mijoz olmadi; `ops-counts` → `returned`, `intake/count` → `cameBack`), taqdir SHU yerda
  hal bo'ladi: yuvish navbati, ombor yoki «Tayyor buyurtmalar». `/intake?tab=returned|rework`
  yangi sahifaga yo'naltiradi. Ikki yangi sahifa `NavFlags.logisticsPages` ostida — faqat web.
- **Logistika tuzilmasi (2026-11-02, foydalanuvchi bilan kelishilgan, sahifalar shundan
  quriladi):** ISH (qozonda → biriktirilgan → yo'lda → mijoz oldida → bajarildi /
  bajarilmadi), GILAM joyi (mijozda → mashinada → sexda) ishdan ALOHIDA, HAYDOVCHI
  beshta holat (ishda emas, bo'sh, band, to'xtashda, sexda; «Oxirgi buyurtmalar» —
  belgi; «safar» faqat ichki), ish KIMDA (qozon — daqiqa va km YO'Q; reys — vaqt,
  xarita, tartib; hozirgi ish). Tizim taklif qiladi, odam qaror qiladi, hech narsa
  to'silmaydi.
- **«Bajarilmadi» — mijoz topilmadi** (`POST /orders/:id/visit-failed`,
  `failPickupVisit`, `VISIT_FAILED_REASONS`, `orders.visit_failed_at`): haydovchidan
  olinadi va «Logistika → Haydovchilar» taxtasidagi «Muammolar» ning tepasiga tushadi
  (`FailedVisitTile`, taxta javobida `failedVisits`, qizil son `ops-counts` → «Haydovchilar»
  bandi; natija: yangi vaqt, biriktirish yoki bekor). Qo'ng'iroqlar
  navbatiga YOZILMAYDI — oddiy qatorlar orasida yo'qolardi, buyurtmaga bog'lanmasdi
  (bot so'rovlaridagi rad etilgan xato). Navbatda TURMAYDI. Haq YOZILMAYDI (rahbar qarori: pullansa
  soxta «Bajarilmadi» ko'payadi), haydovchi tizimning «qaytargan» ro'yxatiga
  tushmaydi. Mijoz boshqa vaqt aytsa — bu emas, «Yangi vaqt».
- **Haydovchida BITTA tugma — «Ishni boshlash»** (`DriverDutyRow`, web). Davomat
  — RAHBARGA hisobot, ish boshlash — TIZIMGA signal; haydovchi uchun bitta harakat.
  Davomat yoqiq bo'lsa tugma yuz so'raydi (`AttendanceCheckScreen`), yuz yoki joy
  o'tmasa «Belgilamasdan boshlash» — ish TO'XTAMAYDI, rahbar «Belgilamasdan
  ishlagan» ni ko'radi. Uydan chiqadigan haydovchi uchun joy tekshiruvi sozlamadan
  o'chiriladi (`locationFreeRoles` yoki xodimga). Ishni boshlagan joy
  (`driver_duty_days.start_lat/lng`, yoki davomat joyi) reys hisobining boshi
  (`startPoint`), «sexdasiz» deb taxmin qilinmaydi.
- **ISH KUNI — tizim faqat shunga beradi** (`driver_duty_days`, migratsiya
  `1793040000000`, funksiyalar `driver-tracking/driver-duty.ts`,
  `GET /dispatch/duty/me`, `POST …/duty/start|end`; Tookan/Onfleet «On
  duty»). Avtomatik taqsimlash va tavsiya `isOnDuty` ni tekshiradi: ish
  kunini boshlagan, davomatda kelgan yoki qo'lida gilam bor. Mashina olgani
  yoki biror amal qilgani — taxmin: taxtada «ishda», lekin tizim bermaydi
  (`not_started` — «Ishni boshlamagan»). Davomat yoqilgan korxonada «Ishga
  keldim» ish kunini O'ZI ochadi, «Ishdan ketdim» — yopadi (ikki tugma
  bo'lmasin); web'da tugma davomatga olib boradi, mobilda (belgilash ekrani
  hali yo'q) oddiy tugma. «Ishni tugatish» = «Ishdan ketdim» oqibati: safar
  va mashina navbati yopiladi. Ekranda «Bugungi ishim» kartasining birinchi
  qatori (`DriverDutyRow`, web va mobil), boshlanmagan holat asosiy tugma.
  **Ishlayotgan odam «boshlanmagan» bo'lib TURMAYDI** (productionda safardagi
  haydovchi «Ish kuningiz hali boshlanmagan» va «Safarda · 20:38 dan beri»
  bilan yonma-yon ko'ringan). Haydovchining O'ZI qilgan ish amali ish kunini
  ochadi: yo'lga chiqish (`DriverTripService.ensureStarted` → `'trip'`),
  mashinani o'zi olish yoki uning so'rovi tasdiqlanishi (`'vehicle'`).
  Rahbar biriktirgan yoki kechadan qolgan mashina — OCHMAYDI (bu uning
  amali emas). Yozuvi yo'q, lekin safarda turgan haydovchida
  `myDuty` ish kunini safar boshidan TIKLAYDI (`loadOrInferTripState`).
  Ekranda kalit buyurtmalar ostida (`['orders','driver-duty']`) — ish
  amalidan keyin qator darrov yangilanadi.
- **«Hali kelmagan» ≠ «kelmadi»** (`isAwayFromWork`, `driverWorkStartMinute`,
  `DRIVER_ABSENT_AFTER_MINUTES` = 60 — taxta va avtomatik qaytarish BIR qoida).
  Ish boshlanishi davomat jadvalidan (shaxsiy jadval ustun), davomatsiz —
  taqsimlash soatidan. Undan bir soat o'tmaguncha «ishda yo'q odamda
  buyurtma» muammosi chiqmaydi, qatorda kulrang «Hali kelmagan · ish 09:00
  da» (`deskStateLabel`, web va mobil). Ilgari ertalab 07:30 da butun jamoa
  qizil muammo edi.
- **Qaytarish so'rovi SAQLANADI** (`order_return_requests`, migratsiya
  `1793030000000`; buyurtmaga bitta ochiq). Taxtadagi «Muammolar» da
  `return_request` — «Rad etish» (`POST /dispatch/return-requests/:id/reject`,
  izoh bilan, haydovchiga `driver_return_rejected`) yoki «Boshqaga berish»
  (oddiy tayinlash — buyurtma boshqasiga o'tgach so'rov o'zi tushadi: faqat
  hali o'sha haydovchida va qo'lga olinmagani ko'rinadi). Ilgari so'rov
  faqat bildirishnoma edi va yo'qolib ketardi.
- Taxtada: sarlavhada taqsimlash usuli («Taqsimlash: Tavsiya», rahbarga
  sozlamaga havola), navbat kartasida bugun kim qaytargani va nega
  (`returned`), ishda emaslar — yig'ilgan «Ishda emas: N kishi» qatori.
- **«Nechta haydovchi kerak»** (sof `driverDemand`, `isPendingStop`,
  `stopCycleMinutes` — `operations/logistics-rules.ts`; taxta javobida
  `demand`, web `DemandStrip`, mobil `DemandCard`, matn BITTA —
  `logistics-board.ts` → `demandText`). Foydalanuvchi: ehtiyoj ISTALGAN
  paytda ma'lum bo'lsin (buyurtma kun davomida ko'payadi), ish haqi asosan
  buyurtma soniga — ortiqcha haydovchi xavotir EMAS (sokin ohang). Hisob:
  bugungi (kechikkan, vaqtsiz) hali borilishi kerak bo'lgan manzillar ×
  bitta manzil vaqti ÷ taqsimlash `to` gacha qolgan vaqt. Manzil vaqti
  korxona TARIXIDAN — haydovchining bir kundagi ketma-ket ikki tashrifi
  orasi (yo'l + turish), 30 kun, median, ≥ 10 namuna, aks holda 30 va
  ekran «taxminan» deydi. Holat: `short` / `enough` / `surplus` / `idle` /
  `closed` (qolgani < 30 daqiqa). Reja emas, SIGNAL — sig'im va tirbandlik
  yo'q. Yetmasa dispetcherlarga `logistics_driver_shortage` (QAROR —
  darajasiz; kalit kun + yetishmagan son: oshgandagina qayta;
  chaqiradigan odam yo'q bo'lsa `_none` matni).
  **«Haydovchilarni chaqirish»** (`POST /dispatch/call-drivers`,
  `callDrivers`): ish kunini boshlamagan va KETMAGAN faol haydovchilarga
  `logistics_drivers_called`; kimni chaqirishni tizim tanlamaydi — kim
  chiqishini haydovchi hal qiladi. Korxonaga 15 daqiqada bir marta
  (`notification_reminders` kaliti). «Haydovchi yetmayapti» gapi faqat
  hisob `short` bo'lsa yoziladi.
- **Mashina sig'imi** — bilinmaydi; hozircha `deliveryPerTrip` va «mashina
  to'la» signali. Gilam sonini mijoz tarixidan taxmin qilish — keyingi bosqich.

**Modul tuzilishi** (`modules/dispatch`): `order-dispatch.service.ts` — FAQAT tizim
taqsimlashi (tik, baholash, tavsiya, qaytarib olish); `driver-duty.service.ts` — haydovchining
ish kuni (`/dispatch/duty/*`); `dispatch-requests.service.ts` — odamlar orasidagi so'rovlar
(chaqirish, qaytarish so'rovi va rad etish); `dispatch-day.queries.ts` — «bugun» so'rovlari
(bajargani, jadval tugashi, `dutyDayStart`), ikkala servis BIR manbadan o'qisin.
Guardlar: `common/settings/dispatch-rules.spec.ts` (qoidalar + manba yozuvi),
`operations/logistics-rules.spec.ts` (ish kuni tugashi), frontend
`modules/dispatch/utils/dispatch-text.spec.ts`.
