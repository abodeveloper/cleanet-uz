# Haydovchi va mashina kuzatuvi

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## «Yo'l» tugmasi — Yandex yoki Google (korxona sozlamasi)

`companies.navigation_app` (`yandex` | `google`, default **`yandex`** —
«defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB istisno,
foydalanuvchi bilan kelishilgan: O'zbekistonda haydovchilar asosan Yandex
ishlatadi; ilgari Google ochilardi). «Sozlamalar → Ish qoidalari», hamma
rolga `/companies/branding` orqali, mijozda `useNavigationApp()`.

Bu Cleanet ICHIDAGI xarita EMAS — u OpenStreetMap'da qoladi. Faqat tashqi
ilovaga HAVOLA, shuning uchun kalit, limit va litsenziya yo'q. Ichki xaritani
Yandex'ga o'tkazish ATAYLAB qilinmagan: tekin Yandex API tijoriy va login
bilan kiriladigan tizimda taqiqlangan, pullik litsenziya ~195 000 ₽/yil,
va har xarita komponenti ikki nusxa bo'lardi.

Havolalar BITTA joyda — `frontend/src/lib/geocode.ts` (`buildRouteLink`,
`buildPlaceLink`, `buildAddressSearchLink`, `buildNavigatorAppLink`; mobil
`~/lib/geocode` orqali o'sha fayl). Mobil ilovada Yandex'da avval
`yandexnavi://` (Navigator), rad etilsa veb havola — `canOpenURL` ATAYLAB
yo'q (iOS'da ro'yxatsiz doim `false`). Guard: `lib/navigation-links.spec.ts`
xodim ekranlarida (web + mobil) qotirilgan Google/Yandex xarita manzilini
rad etadi; mijoz Mini App'i bundan mustasno.

## Haydovchi joyini kuzatish — telefondan, FAQAT yo'lda

Haydovchining joyi uning telefonidagi Cleanet ilovasidan keladi. Mashinaga
o'rnatilgan GPS tracker — alohida manba (pastdagi «Mashinalar»), xarita
ikkalasini birga chizadi. Rahbar/menejer/operator «Operatsiyalar → Logistika → Xaritada»
(`/operations/logistics?view=map`, `DriversMap`) da ko'radi.

**QACHON — «A variant», foydalanuvchi bilan kelishilgan:** faqat haydovchi
YO'LDA bo'lganda — `OrderQueryService.driverRoadOrders` (olib kelish:
`en_route` + `in_van`; yetkazish: `in_van` + `en_route`). Bosqichlar
haydovchi vazifalari bilan AYNAN bir filtrdan (`applyDriverTasksPhaseFilter`)
— ikkinchi qoida yozilsa «Yo'lda» turgan buyurtma xaritada ko'rinmasdi.
«Tayinlangan» kirmaydi. Butun smena («B variant») kerak bo'lsa faqat shu
qaror o'zgaradi. **Sexga TOPSHIRILGAN** (`pending_intake` + `pickup`) va
**«qaytardim»** (`return_handed_at`) buyurtma vazifalar ro'yxatida qoladi
(haydovchi bekor qila oladi), lekin yo'lda EMAS — kuzatuv to'xtaydi va
haydovchi dispetcherga bo'sh ko'rinadi. Ilgari sex qabulni tasdiqlamasa u
abadiy «yo'lda» qolardi (telefon uyda ham kuzatardi). Uzoq kutish —
`stuck_handover`; «signal yo'q» shu qadamlarda chiqmaydi (`isTracked`).

**Haydovchi trackerli mashinada bo'lsa telefon JIM** — joyni tracker beradi
(pastdagi «Bitta haydovchi — bitta joy manbai»).

**Qaror SERVERDA, telefon faqat bajaradi.** Telefon `GET /driver-tracking/me`
so'raydi (45 s, ilovaga qaytganda va har muvaffaqiyatli amaldan keyin);
`POST /driver-tracking/points` yo'lda bo'lmasa YOZMAYDI va `track: false`
qaytaradi — fon vazifasi o'zini to'xtatadi. Yagona istisno: safarning
kechikib kelgan oxiri (oxirgi nuqtadan 20 daqiqa ichida, internet uzilgan
payt) — `acceptTrackBatch`. Qoidalar sof funksiyalarda:
`modules/driver-tracking/driver-tracking-rules.ts` (tozalash, qabul,
masofa — noaniq nuqta va mumkin bo'lmagan sakrash km'ga qo'shilmaydi).
Jadval `driver_location_points` (faqat qo'shiladi), 30 kun saqlanadi
(`purgeExpired`, har kecha).

**Web — brauzerdan, sahifa OCHIQ paytda** (`useWebDriverTracking`, `DashboardLayout`
da; qoidalar sof — `modules/driver-tracking/utils/web-track.ts`). Tracker yo'q va mobil
ilova o'rnatilmagan korxonada ham dispetcher haydovchini xaritada ko'rsin: o'sha
`GET /driver-tracking/me` (45 s), `track` bo'lsa `watchPosition`, nuqta 30 s yoki 50 m
da, navbat 30 s da `POST /driver-tracking/points` ga `source: 'web'` bilan (navbat
≤ 200, internet yo'q bo'lsa qoladi). Ruxsat berilmasa jim. Fon kuzatuvi EMAS — sahifa
yopilsa yoki ekran o'chsa to'xtaydi, shuning uchun nuqta manbasi yoziladi
(`driver_location_points.source`, migratsiya `1793210000000`) va BRAUZER jimligi «signal
yo'q» bermaydi (`lastSeenSource !== 'web'`, `logistics-rules.ts`) — u nosozlik emas.
Guard: `utils/web-track.spec.ts`, `operations/logistics-rules.spec.ts`.

**Mobil** (`features/tracking`): `expo-task-manager` fon vazifasi
(`defineTask` modul darajasida, `_layout.tsx` import qiladi), navbat
AsyncStorage'da (internetsiz yig'iladi), fondagi ruxsatdan OLDIN izoh oynasi.
**Expo Go'da fon vazifasi ishlamaydi** — u yerda faqat ilova ochiq paytda
(`watchPositionAsync`). Haqiqiy ish uchun alohida o'rnatilgan ilova kerak
(Android `.apk`; iOS — Apple Developer hisobi bilan TestFlight/Ad Hoc).
Identifikator `uz.cleanet.app` (o'zgartirilsa o'rnatilgan ilova yangilanmaydi).

**Xaritada holat** — `driverMapState` (web va mobil): `live` (yo'lda, joy
3 daqiqadan yangi), `stale` (joy kelmay qoldi — «N daqiqadan beri»),
`noSignal` (yo'lda, bugun nuqta yo'q), `idle` (yo'lda emas — normal).
Taxmin qilinmaydi. Ro'yxatda e'tibor talab qiladigani tepada. Xarita
yangilanishda SILJIMAYDI (faqat birinchi yuklashda sig'diriladi).
Korxona belgisi mijozlar xaritasi bilan bitta (`components/maps/map-markers.ts`).
**Logistika xaritasi — DISPETCHER ish joyi, xaritasi «Mashinalar» bilan BITTA**
(`DriversMap` → `FleetMap` + `dispatch` qatlami: `MapPerson` — telefondagi
haydovchi, `MapTarget` — buyurtma belgisi, `MapLink` — punktir va masofa).
Avval alohida eski xarita edi va «Mashinalar»dagi yaxshilanishlarning
birortasi (silliq siljish, kartalar, joy nomi, «● Jonli») yo'q edi —
foydalanuvchi rad etgan. Logistikaga xos narsani `dispatch` ga qo'sh,
ikkinchi xarita yozma. Ekranda:
- tepada sonlar (Yo'lda · Bo'sh · Navbatda · Signal yo'q);
- o'ngda ikki tab — «Haydovchilar» (karta: holat, joy nomi, buyurtmalar va
  mijozgacha «3,9 km · 7 daqiqa») va «Navbat» (haydovchiga BERILMAGAN
  buyurtmalar, `pool`; tanlansa eng yaqin bo'sh haydovchilar, yashil
  punktir bilan);
- xaritada tayinlangan buyurtma ko'k «#151», navbatdagisi sariq, shoshilinch
  qizil; yo'ldagi haydovchi → mijoz ko'k punktir.
**Masofa YO'L BO'YLAB** (`RoutingService`, OSRM `table`, BITTA so'rovda butun
matritsa, 3 daqiqa kesh, ~55 m katak; `ROUTING_URL`, bo'sh — OpenStreetMap
ochiq serveri, `off` — o'chiq). Xizmat javob bermasa to'g'ri chiziq ×1,3
taxmini `approx: true` → ekranda «≈». Qoidalar sof — `routing-rules.ts`.
Navbat `OrderQueryService.dispatchPoolOrders` — haydovchi vazifalaridagi
«Navbat» bilan AYNAN bir filtr (`applyDriverTasksPhaseFilter`, `pool`).
Eng yaqinlar — `GET /driver-tracking/pool/:orderId/nearest` (yo'lda
buyurtmasi yo'q, joyi ma'lum haydovchilar; mashinada bo'lsa mashina joyi).
Xarita belgilardan OLDIN yaratiladi (aks holda birinchi chizishda belgilar
tashlanib, 30 s keyin paydo bo'lardi); boshlang'ich sig'dirish sexsiz.
Guardlar: `routing-rules.spec.ts`, frontend `utils/eta.spec.ts`.
**«Hammasini boshqasiga berish»** (haydovchi paneli, `AssignDriverDialog
bulk`, `useHandOffAll`) — mashina buzildi yoki haydovchi ishni davom
ettira olmaydi: berib bo'ladigan HAMMA buyurtma bitta amal bilan tanlangan
haydovchiga (har biri oddiy tayinlash yo'lidan — qoida va jurnal bir xil,
biri yiqilsa qolgani to'xtamaydi, sababi aytiladi). Nima o'tadi —
`canHandOff`: tayinlangan/navbatdagi va olib kelishda «Yo'lda» (gilam hali
mijozda). MASHINADAGI gilam o'tmaydi — u jismonan shu mashinada; oynada
«Mashinada qoladi: #…» deb aytiladi. «Yo'lda» buyurtma boshqasiga
berilsa holat `pending` ga qaytadi va `pickup_en_route_at` tozalanadi —
yangi haydovchi o'zi «Yo'ldaman» bosadi (aks holda u bosmagan safar va
«bir vaqtda bitta mijoz» to'sig'i uning nomiga tushardi).
Logistika xabari kalitlari HODISANI aniqlaydi (`logisticsAttentionClaimKey`,
kalit bazada tozalanmaydi): haydovchi holati — kuniga bitta, buyurtma —
bosqichi bilan, «to'xtashdan qaytmadi» — to'xtash boshlangan vaqt bilan.
Ilgari kalit faqat `driverId` edi va «joy kelmayapti» har haydovchiga
umrida bir marta ketardi.
Guardlar: `driver-tracking/driver-tracking-rules.spec.ts`,
frontend `modules/driver-tracking/utils/driver-freshness.spec.ts`.

### Mashinalar — GPS tracker, 24 soat

Zanjir: tracker (SIM, 4G) → **Traccar** (`deploy/docker-compose.yml`,
`deploy/traccar.xml`; port 5013 — H02, SinoTrack ST-901) → ichki tarmoqdan
`POST /vehicle-tracking/traccar` (JSON forwarding, sir `X-Tracker-Secret` =
`TRACKER_SECRET`) → `vehicles` (`last_*` — oxirgi joy) +
`vehicle_location_points`. Protokolni o'zimiz yozmaymiz: Traccar 200+
qurilmani tushunadi, boshqa marka olinsa kod o'zgarmaydi. Traccar'da
qurilmani qo'lda ro'yxatga olish shart emas (`registerUnknown`) — mashina
Cleanet'da `tracker_id` (yorliqdagi «ID») bo'yicha topiladi, notanish
tracker jim tashlanadi. `TRACKER_SECRET` bo'sh bo'lsa nuqta qabul
qilinmaydi va oyna «serverda yoqilmagan» deydi.

- **«Faqat yo'lda» qoidasi bu yerga TAALLUQLI EMAS** — tracker odamni emas,
  korxona mulkini kuzatadi va 24 soat ishlaydi (foydalanuvchiga tavsiya
  qilingan; boshqacha so'ralsa qaror `liveRows` da).
- **Tracker IXTIYORIY va mashinaning maydoni EMAS** — o'rnatish yozuvi
  (`vehicle_trackers`, `VehicleTracker`: qurilma ID, SIM raqami,
  `installed_at` / `removed_at`). Ochiq qator — hozir o'rnatilgani; tracker
  almashtirilsa yoki yechilsa eski qator yopiladi (tarix qoladi), oxirgi
  joy tozalanadi. Bitta qurilma platformada bitta ochiq qator (unikal
  indeks). Traccar nuqtasi OCHIQ o'rnatish orqali mashinaga yoziladi —
  yechilgan qurilmaniki qabul qilinmaydi. **Trackersiz mashina — oddiy
  holat** (`noTracker`): xaritada yo'q, ro'yxatda «Trackersiz», haydovchi
  navbati ishlaydi, «Diqqat kerak» ga KIRMAYDI. «Ulanmoqda» (tracker bor,
  signal yo'q) birinchi sutkada ham oddiy (`TRACKER_CONNECT_GRACE_MS`),
  undan keyin diqqat. Avval trackersiz mashina «diqqat» sanalardi —
  foydalanuvchi buni tartibsizlik deb ko'rsatgan. Holat qoidasi va filtr
  sanog'i bitta joyda (`vehicle-status.ts`).
- **Tracker beradigan ma'lumot — ikki yo'nalish.** (1) Joy
  (`POST /vehicle-tracking/traccar`): joy, tezlik (uzel → m/s), yo'nalish,
  ACC, zaxira batareya %. (2) HODISA (`POST /vehicle-tracking/traccar/event`,
  Traccar `event.forward`, o'sha sir): `vehicle_events` jurnaliga —
  `powerCut` (kimdir trackerni o'chirgan bo'lishi mumkin), `sos`,
  `overspeed`, `vibration`, `lowBattery`, `offline` / `online`
  (`parseTraccarEvent`, `VEHICLE_EVENT_KINDS`). O't oldirish va harakat
  hodisalari ATAYLAB yozilmaydi — ular nuqtalardan hisoblanadi.
  Qurilma holati tracker yozuvida (`last_message_at`, `offline_since`,
  `power_cut_at`, `battery_level`) va panelning «Qurilma» bo'limida
  ko'rinadi. Hodisalar dalil sifatida 365 kun saqlanadi, nuqtalar 30 kun.
  Kunlik hisob nuqtalardan (`drivingStats`: yurgan / SALT turgan / dvigatel
  daqiqalari, ACC ulanmagan trackerda `null` — «0» yolg'on bo'lardi;
  `findStops`: ≥5 daqiqalik to'xtashlar, kam yuborilgan bo'shliq ham
  to'xtash ichida) — `history` javobida `stats`, `stops`, `events`.
  Xabarlar — pastdagi «Mashina xabarlari va qoidalari».
- **Mashina panelida KUN** (`VehicleDaySection`): ‹ Bugun › bilan 30 kungacha
  orqaga (`VEHICLE_HISTORY_DAYS` — nuqtalar shuncha saqlanadi), to'rt raqam
  (yurgani, yo'lda, SALT turish — 30 daqiqadan oshsa sariq, dvigatel) va
  XRONOLOGIYA: safar («08:05–08:42 · 11,8 km · eng yuqori 72 km/soat»,
  `findTrips` — to'xtashlar orasi, 0,3 km dan qisqasi emas), to'xtash
  (dvigatel yoniq bo'lsa sariq) va hodisa bitta vaqt chizig'ida
  (`buildTimeline`, umumiy qatlam; «onlayn» qatori ATAYLAB yo'q — u faqat
  oflaynning yopilishi). Xaritada o'sha kunning yo'li, to'xtash («P») va
  hodisa («!») belgilari; kun almashsa xarita yangi yo'lga sig'adi
  (`routeKey`). «Kim haydadi» ham tanlangan kun bo'yicha. Mashina
  almashsa kun bugunga qaytadi.
- **Zaxira telefon XARITADA ham** (`phoneFallback`, `liveRows` →
  `phoneFallbacks`): tracker 15 daqiqa jim qolgan trackerli mashinada
  haydovchi telefonining bugungi oxirgi nuqtasi (tracker nuqtasidan yangi
  bo'lsa) — mashina belgisi o'sha joyda «telefon orqali» yozuvi bilan,
  ro'yxatda «Tracker jim — telefon orqali» (diqqat). Joy qaroridagi BITTA
  funksiya — `vehiclePosition` (ikkala xarita va panel); `v.last` ni
  to'g'ridan-to'g'ri chizma.
- **O'chirish YO'Q — arxiv** (`vehicles.archived_at`, `POST
  /vehicles/:id/archive|restore`): haydovchi navbati yopiladi, tracker
  yechiladi, yo'l va haydovchilar tarixi qoladi. Arxiv — ro'yxat oxiridagi
  «Arxivdagi mashinalar» (`/vehicles/archive`).
- **Huquq — sozlanadigan amal `VEHICLE_MANAGE`** («Mashinalarni boshqarish
  huquqi», default rahbar + menejer, sozlamada operator): qo'shish,
  tahrir, arxiv, haydovchiga berish, qoidalar va mashina xabarlari
  qabul qiluvchilari. Ko'rish — logistikani ko'radiganlar; haydovchi o'z
  mashinasini doim o'zi tanlaydi. To'rt ulash: endpoint
  (`@RequiresAction`), menyu/sahifa (`canManageVehicles`), bildirishnoma
  (`NotificationRecipientsService.vehicleManagers`), AI bilim bazasi.
- **Haydovchi mashinaga DOIMIY bog'lanmaydi — VAQT jurnali**
  (`vehicle_assignments`, `VehicleAssignment`). Bu biznesda bir mashinani
  kun ichida bir necha odam haydaydi, haydovchi kasal bo'lsa boshqasi oladi
  (foydalanuvchi ko'rsatgan); `vehicles.driver_id` maydoni shuning uchun
  olib tashlangan. Ochiq qator (`ended_at IS NULL`) — hozir haydayotgan
  odam; bir mashinada bitta, bir haydovchida bitta ochiq qator (qisman
  unikal indekslar). Almashtirish — `POST /vehicles/:id/driver`
  (`assignDriver`, mashina qulfi ostida): eski qator yopiladi, haydovchi
  boshqa mashinada bo'lsa o'sha qator ham; o'chirilmaydi. Mashina
  panelida «Hozir haydayapti · 10:30 dan beri» + «Almashtirish»
  (`VehicleDriverSection`, mashinani ko'radigan hamma — operator ham) va
  «Bugun kim haydadi»: oraliq, haydovchi, km — kunlik yo'l jurnal bo'yicha
  bo'linadi (`splitRouteByDrivers`); hech kim belgilanmagan paytdagi km
  ALOHIDA sariq qator (ruxsatsiz yurish yashirilmasin). Mashina formasida
  haydovchi maydoni YO'Q.
- **Haydovchi o'zi tanlaydi — «Bugun qaysi mashinadasiz?»** (web VA mobil,
  qoida bitta: `GET|POST /vehicles/mine`, `POST /vehicles/mine/release`).
  Kunning birinchi ISH amalidan keyin (umumiy api qatlamidagi
  `announceWorkStarted` — davomat bilan bir signal) bir marta so'raladi;
  ishni TO'SMAYDI. So'rash qarori serverda (`shouldAskVehicle`): mashina
  bor, ochiq navbat yo'q va bugun javob bermagan (`users.vehicle_answered_on`
  — «Mashinasiz» ham javob, aks holda web va telefonda qayta-qayta chiqardi).
  Oxirgi haydagan mashina oldindan tanlangan (`suggestVehicleId`), band
  mashina ham tanlanadi — kim haydayotgani yoziladi va unga o'tadi;
  «Mashinasiz» (shaxsiy mashina / piyoda) varianti bor — aks holda odam
  yolg'on mashina tanlardi. Tartib umumiy (`orderPickOptions`).
  **Oynalar NAVBAT bilan** (`holdWorkNudge` / `whenWorkNudgeIdle`,
  `work-start-nudge.ts`): davomat oynasi ochiq bo'lsa mashina savoli u
  yopilgach chiqadi — ikkalasi ustma-ust chiqqan bo'lardi. Vazifalar
  ekrani tepasida «Bugungi ishim» — mashina va SAFAR BITTA kartada
  (`MyVehicleStrip` + ichida `DriverTripBar embedded`, web va mobil;
  ilgari ikki alohida panel tepani to'ldirardi). Mashina qatori ixcham
  (nomi, raqami, «08:10 dan beri»), bosilsa VARAQ: «Boshqa mashinaga
  o'tish», «Mashinani topshirish» (tasdiq bilan). Alohida sahifa ATAYLAB
  yo'q — mashina ish boshlanganda so'raladi, sahifaga haydovchi kirmaydi;
  so'rovlar (yuborgan / menga kelgan) kartada doim ochiq. Topshirilmagan navbat
  o'sha kunning OXIRIDA o'zi yopiladi (`closeStaleAssignments`, har 10
  daqiqa) — aks holda ertangi «kim haydadi» yolg'on bo'lardi.
- **Mashina xabarlari va qoidalari** (`VehicleNotifier`, mavzu `vehicles`).
  Auditoriya — `VEHICLE_MANAGE` egalari, OPERATOR EMAS (u mashina haqida
  qaror qilmaydi; foydalanuvchi «nega operatorga?» deb ko'rsatgan).
  - Doim keladi (darajasiz — o'g'irlik/suiiste'mol belgisi):
    `vehicle_power_cut` (Traccar `powerCut` hodisasi, 1 soatdan eski
    hodisa xabar bermaydi) va `vehicle_after_hours`.
  - «Muammo» darajasi (`watch`): `vehicle_offline` (`offline_since`
    1 soatdan oshdi — scheduler har 5 daqiqa, bitta jimlikka bitta),
    `vehicle_overspeed` (+ haydovchining O'ZIGA bajaruvchi nusxasi),
    `vehicle_driver_conflict`.
  - Mashinani boshqa odam olsa (`assignInTx` → `AssignChange`) ajratilgan
    haydovchiga `vehicle_taken`; rahbarlarga FAQAT u yo'lda bo'lsa
    (`driverRoadOrders` > 0) — oddiy almashinuv shovqin bo'lardi. Xabar
    commitdan KEYIN, yiqilsa navbat orqaga qaytmaydi.
  **Qoidalar — korxona sozlamasi, ikkalasi ham standartda O'CHIQ**
  (`companies.vehicle_rules`, `common/settings/vehicle-rules.ts`,
  `GET|PUT /vehicles/settings`, sahifada «Qoidalar» → `/vehicles/settings`,
  `VehicleRulesDialog`): «Ish vaqtidan tashqari harakat» (o'z soati —
  davomatnikidan ATAYLAB alohida: haydovchi ertaroq chiqadi, davomatsiz
  korxonada esa umuman yo'q) va «Tezlik chegarasi» (20–200 km/soat). Hukm
  sof funksiyada (`judgeVehicleFix`, faqat ≥5 km/soat yurganda), tracker
  nuqtasi kelganda (`checkFixAlerts`): 10 daqiqadan eski nuqta xabar
  bermaydi; tezlik — mashinaga 15 daqiqada bitta, ish vaqti — kuniga
  bitta (claim kaliti). Buzilish xronologiyaga HODISA bo'lib ham tushadi
  (`overspeed`, `afterHours` — ikkinchisini tracker emas, Cleanet yozadi).
  **Tezlik oshdi — CHEGARA hodisaga muzlatiladi** (`vehicle_events.detail` =
  o'sha paytdagi `speedLimit.kmh`); ekranda «43 km/soat · chegara 40
  km/soat» (`overspeedText`, web va mobil). Hozirgi sozlamadan olinsa
  chegara keyin o'zgarganda «43 · chegara 70» kabi zid yozuv chiqardi.
  Chegarasi yozilmagan (eski / trackerning o'zi aytgan) hodisada faqat tezlik.
  Mobilda xabar bosilsa o'sha mashina ekrani ochiladi.
  Guard: `common/settings/vehicle-rules.spec.ts`.
- **Oylik HISOBOT — kunlik YIG'INDIDAN** (`VehicleReportService`,
  `GET /vehicles/report?month=`, sahifada «Xaritada | Hisobot» bo'limi →
  `/vehicles/report`, `VehicleReportView`). Joy nuqtalari 30 kun saqlanadi,
  oyning raqami esa undan uzoq kerak — shuning uchun tugagan kun
  `vehicle_day_stats` ga HAYDOVCHI bo'yicha yig'iladi (`driver_id` bo'sh =
  hech kim belgilanmagan): har kecha 01:30 da (tozalashdan OLDIN,
  `materializePending`, oxirgi 2 kun kechikkan nuqtalar uchun qayta) va
  hisobot ochilganda yetishmagan kunlar. Bugun jonli hisoblanadi,
  saqlanmaydi. Bo'lish sof funksiyada (`summarizeDayByDriver`): nuqta o'sha
  paytda haydagan odamga, km va vaqt bo'lak ICHIDA — ikki haydovchi
  orasidagi sakrash hech kimga qo'shilmaydi; jami = qatorlar yig'indisi.
  Hisobot avval XULOSA («3 ta mashina 1 240 km yurdi» + buzilishlar,
  `vehicleReportVerdict`), keyin to'rt raqam va ikki jadval (mashinalar,
  haydovchilar; belgilanmagan km — alohida sariq qator). Salt turish ACC
  bo'lmasa «—». Hisob boshlangan kundan oldingi kunlar taxmin qilinmaydi —
  `dataFrom` aytiladi. Buzilishlar `vehicle_events` dan (365 kun).
  Guardlar: `vehicle-tracking-rules.spec.ts` (`summarizeDayByDriver`),
  frontend `utils/vehicle-report.spec.ts`.
- **Bitta haydovchi — BITTA joy manbai** (`vehicleCoversDriver`,
  foydalanuvchi bilan kelishilgan). Haydovchi ISHLAYOTGAN trackerli
  mashinada bo'lsa (ochiq navbat + oxirgi signal 15 daqiqadan yangi)
  telefon kuzatuvi to'xtaydi: `GET /driver-tracking/me` → `track: false`,
  `POST /driver-tracking/points` yozmaydi. Ikkalasi birga ishlasa xaritada
  bitta odam ikki nuqta, ikki xil km va bekorga o'tirgan telefon bo'lardi;
  tracker ishonchliroq. Telefon — ZAXIRA: mashinasiz haydovchi, trackersiz
  mashina yoki tracker 15 daqiqa jim qolsa (`TRACKER_SILENCE_FALLBACK_MS`)
  o'zi yoqiladi, signal qaytsa o'zi to'xtaydi. Mobil ilova o'zgarmagan —
  qaror serverda. «Telefon va tracker birga yurganini ko'rib taklif
  qilish» ATAYLAB rejadan olib tashlangan: haydovchi mashinasini o'zi
  tanlaydi, taklif esa ikkala manbani doim yoqiq ushlashni talab qilardi.
  Hozir haydayotgan haydovchi xaritada MASHINA orqali ko'rinadi (telefon
  nuqtasi chizilmaydi — bitta odam ikki joyda turardi), buyurtmalari
  mashina qatorida.
- Takror nuqta yozilmaydi (`(vehicle_id, recorded_at)` unikal, `orIgnore`),
  xotiradan kechikib kelgan eski nuqta `last_*` ni orqaga qaytarmaydi
  (`isNewerFix` + bazadagi shart). `valid: false` (GPS joy topmagan)
  yozilmaydi. Tezlik Traccar'da UZEL — m/s ga o'giriladi.
- Holat (`vehicleMapState`): to'xtab turgan mashina kam yuborishi NORMAL,
  shuning uchun «signal uzildi» faqat YURIB turgan mashinada (10 daqiqa),
  «signal yo'q» — bir sutkadan keyin. Taxmin qilinmaydi.
- **Alohida bo'lim — «Operatsiyalar → Mashinalar»** (`/vehicles/:id?`,
  `VehiclesPage`; ko'rish — logistika xaritasini ko'radiganlar, qo'shish va
  tahrir — rahbar va menejer: `canManageVehicles`). Shakl tizimning boshqa
  sahifalari kabi: `PageHeader` + «Mashina qo'shish» tugmasi, to'rtta
  `MetricCard` (Jami / Yuryapti / Turibdi / Diqqat kerak — bosilsa FILTR,
  xarita ham, ro'yxat ham; son va filtr bitta qoidadan —
  `matchesVehicleFilter`), ostida ikki bo'lim — «Ro'yxat | Hisobot» (xarita — «Logistika → Xarita»,
  tizimda bitta). **Ro'yxat — JADVAL** (`VehicleTable`: mashina, holat, kim
  haydayapti, tracker; qator oxirida «⋯» — tahrirlash, tracker biriktirish,
  haydovchini almashtirish, arxivga). Holat va tracker — rangli NUQTA
  (`StatusDot`): jonli holat (harakatda, onlayn, signal kutilmoqda)
  miltillaydi (`animate-ping`, `motion-reduce` da yo'q), muammo sariq va
  qotib turadi; tracker — «● Onlayn / Oflayn» belgisi (`TrackerPill`),
  mashina ikonkasi doira (holat rangida; o'q faqat xaritada), diqqat qatori och
  sariq fonda. Qator bosilsa mashinaning **ALOHIDA
  SAHIFASI** (`/vehicles/:id`, `VehicleDetailPage`: chapda kun yo'li
  xaritada, o'ngda holat, kun hisobi, kim haydayapti, qurilma). Amal
  oynalari BITTA joyda (`VehicleActionDialogs`) — jadval ham, sahifa ham
  shuni ochadi; qo'shish/tahrir, tracker, haydovchi, qoidalar, arxiv —
  DIALOG. **Tahrirlash va tracker — ALOHIDA oynalar:** «Tahrirlash» faqat
  nomi va raqami (`VehicleFormDialog`), «Tracker biriktirish /
  almashtirish» o'z oynasi (`VehicleTrackerDialog`: hozirgi tracker, yangi
  ID va SIM, «Trackerni yechish»). Ilgari ikkalasi bitta oynani ochardi
  (faqat kursor joyi boshqa) — foydalanuvchi «o'z vazifasiga to'g'ri
  yondashmagan» deb rad etgan. Tracker faqat «Mashina qo'shish» da
  ixtiyoriy qadam bo'lib qoladi. Tarixi (uch marta rad etilgan): xarita ichidagi modal; ro'yxat +
  alohida sahifa; xarita + o'ng panel (ro'yxat, mashina va forma bitta tor
  panelda) — «chalkash, hammasini bitta joyga tiqib qo'yibsan, jadval
  bo'lishi kerak». Xaritani asosiy ko'rinishga QAYTARMA — u «Logistika → Xarita» da.
  ikkalasi ham rad etilgan. Holat matni BITTA joyda (`modules/driver-tracking/utils/vehicle-status.ts`:
  `text` — to'liq, `short` — ro'yxat), logistika xaritasi ham shuni
  ishlatadi. Menyu bandi faqat `NavFlags.vehicles === true` — web va mobil
  (`MOBILE_NAV_FLAGS`, `mobile/src/lib/nav.ts`) uzatadi.
- Nuqtalar telefon nuqtalari bilan bir xil 30 kun saqlanadi.
- **Mobil** (`mobile/app/vehicles/`): ro'yxat (xarita + filtr + holat),
  mashina (kun: yo'l xaritada, to'rt raqam, xronologiya; haydovchi va
  «Almashtirish»; qurilma) va oylik hisobot — KO'RISH va haydovchini
  almashtirish. Qo'shish, tahrir, arxiv, qoidalar va tracker ulash
  qadamlari web'da (mobil buni ochiq aytadi). Xarita — WebView ichidagi
  Leaflet (`FleetMapView`, mijoz joyi tanlash bilan bir xil yo'l). Holat
  matni, vaqt va km BITTA umumiy joydan (`modules/driver-tracking/utils/
  vehicle-status.ts` → `vehicleStatus`, `vehicleDurationText`, `kmText`) —
  web va mobil bir mashinani bir xil gapiradi.
- **Traccar bazasi — Postgres**, o'sha serverdagi ALOHIDA `traccar` bazasi
  (`deploy/traccar.xml`, login/parol muhitdan `DATABASE_USER/PASSWORD`).
  Mavjud serverda ikkinchi bazani bir martalik `traccar-db` servisi ochadi
  (bor bo'lsa tegmaydi). Traccar'ning nuqtalari faqat bufer —
  `database.historyDays` = 7, backup'ga kirmaydi; asl nusxa Cleanet
  bazasida. H2 fayli ATAYLAB ishlatilmaydi: o'sib borardi va zaxiralanmasdi.
- **Relay IKKI TOMONLAMA** (`deploy/tracker-relay.mjs`, foydalanuvchi bilan
  kelishilgan): tracker paketi Traccar'ga va `TRACKER_MIRROR` (SinoTrack)
  ga ketadi, IKKALASINING buyrug'i trackerga o'tadi — SinoTrack ilovasidan
  dvigatel, tezlik signali, parol boshqarilaveradi. SinoTrack'dan qilingan
  amal Cleanet jurnaliga yozilmaydi (`onCommandResult` kutilayotgan
  buyruqsiz javobni e'tiborsiz qoldiradi). Manzil trackerning `RCONF`
  javobidan (ST-901M: `45.112.204.246:8090`); `.env` o'zgarsa `up -d`.
- **«Ishdan ketdim» mashina navbatini ham yopadi** — davomatda o'zi
  belgilagan ketish (`AttendanceService.mark`, `direction === 'out'`).
  «Topshirish» bilan BITTA funksiya (`driver-tracking/vehicle-shift.ts` →
  `closeOpenVehicleShift`), u bugungi «qaysi mashinadasiz?» javobini ham
  tozalaydi — odam qaytib kelib ish boshlasa savol yana chiqadi. Oddiy
  funksiya, Nest servisi emas: davomat `DriverTrackingModule` ni import
  qila olmaydi (Orders → Attendance → … aylana). Rahbar o'tgan kunga
  qo'lda kiritgan ketish bugungi navbatga TEGMAYDI. Guard:
  `driver-tracking/vehicle-shift.spec.ts`.
Guardlar: `driver-tracking/vehicle-tracking-rules.spec.ts`, frontend
`modules/driver-tracking/utils/vehicle-state.spec.ts`.

### Dvigatelni masofadan bloklash / yoqish

Tracker relesi (ST-901: sariq sim → 12/24V rele → yoqilg'i nasosi) mashinani
o't oldirmaydigan qiladi. XAVFLI amal, shuning uchun:

- **Alohida huquq** `VEHICLE_ENGINE_CONTROL` («Dvigatelni bloklash huquqi»),
  `VEHICLE_MANAGE` dan ATAYLAB ajratilgan: default faqat rahbar, sozlamada
  faqat menejerga (operatorga emas — dispetcherlik mashinani to'xtatishni
  talab qilmaydi). To'rt ulash: `@RequiresAction` (`POST /vehicles/:id/engine`),
  `canControlVehicleEngine`, `vehicleEngineControllers`, AI bilim bazasi.
  Holatni mashinani ko'radigan HAMMA ko'radi (operator «nega o't olmayapti?»).
- **Qaror sof funksiyada** — `driver-tracking/vehicle-engine-rules.ts`
  (`engineCommandBlock`, `engineState`; frontend oynasi
  `modules/driver-tracking/utils/vehicle-engine.ts`, raqamlar bir xil — guard).
  Bloklash: sabab majburiy; tracker ulangan (5 daqiqada xabar, oflayn emas);
  oxirgi joy 5 daqiqadan yangi; < 5 km/soat — turibdi; 5–20 — faqat ATAYLAB
  tasdiq bilan (`confirmMoving`, o'g'irlik: svetoforda sekinlaganda); > 20 —
  RAD (tracker o'zi ham bajarmaydi, buyruq «yuborildi» bo'lib yolg'on
  turardi). Takror bloklash faqat javob kelmaganida. YOQISH har doim mumkin.
- **Buyruq navbatga QO'YILMAYDI** (`noQueue`, `TraccarCommandClient`):
  ulanganda kechikib bajarilgan bloklash mashinani noma'lum paytda, noma'lum
  joyda to'xtatardi. Ulanmagan bo'lsa — SMS yo'li.
- **Holat ustunda SAQLANMAYDI** — `vehicle_engine_commands` (faqat qo'shiladi,
  yiqilgani ham `failed` bo'lib iz) ning oxirgi yiqilmagan qatoridan:
  `stopPending` → tracker javobi (`commandResult`, `event.forward`) kelsa
  `blocked`, 3 daqiqada kelmasa `stopNoReply` («javob bermadi», SMS bilan
  takrorlash taklif qilinadi). Yoqish tasdiqsiz «yoqildi» DEMAYDI.
  **«Javob» = buyruq TRACKERGA yetdi, nasos uzilgani EMAS:** ekranda
  «Tracker bloklash buyrug'ini qabul qildi» (avval «Dvigatel bloklangan» —
  foydalanuvchi bloklangan deb ko'rsatilgan mashinani o't oldirib ko'rgan),
  trackerning o'z javob matni («Tracker javobi: …», `last.result`) va
  «o't olmasligini tekshiring — o't olsa rele ulanmagan bo'lishi mumkin»
  izohi (web va mobil).
- **SMS — teng huquqli zaxira:** oyna `940`+parol / `941`+parol buyrug'ini,
  SIM raqamini va `sms:` havolani ko'rsatadi; «SMS yubordim» jurnalga
  `manual` bo'lib yoziladi (`blockedSms`). Parol tizimda saqlanmaydi.
  ST-901 GPRS orqali `S20` ni QABUL QILADI — haqiqiy qurilmada sinalgan
  (2026-10-25): javob `S20,OK,<vaqt>`. «OK» faqat trackerning rele chiqishi
  yoqilganini bildiradi; mashina baribir o't olsa — rele (sariq sim) yoqilg'i
  nasosiga ulanmagan, bu o'rnatish masalasi, dastur emas (sinovda aynan
  shunday bo'lgan).
- Serverda `TRACCAR_API_TOKEN` (= Traccar `web.serviceAccountToken`) bo'sh
  bo'lsa GPRS yopiq (`setup.engineGprs`), faqat SMS.
  Qurilma `GET /api/devices?all=true` (FILTRSIZ) ro'yxatidan ID bo'yicha
  topiladi. Trackerlar o'zi ro'yxatdan o'tadi (`registerUnknown`) va hech
  kimga biriktirilmagan: parametrsiz so'rov ham, `uniqueId` filtri bilan
  so'rov ham (Traccar u holda `all` ni e'tiborsiz qoldiradi) bo'sh qaytib,
  onlayn tracker «serverda hali ko'rinmagan» (409) deb rad etilardi — ikki
  marta tuzatilgan. Topilmasa logda qaytgan qurilmalar soni (0 — token admin
  emas). Guard: `traccar-command.client.spec.ts`.
- Xabar `vehicle_engine_stopped` / `_resumed` (+ `_sms` matni) — darajasiz,
  huquq egalariga va mashinani haydayotgan haydovchiga, amal qilganga emas.
  Kun xronologiyasida har urinish (kim, nega, natija). Mobilda ham TO'LIQ
  (`features/vehicles/VehicleEngineCard.tsx`, web oynasi qoidalari bilan):
  o'g'irlik paytida rahbar aynan telefon bilan bo'ladi.
- **«Bloklash» — «⋯» menyusida**, katta tugma EMAS: kamdan-kam kerak xavfli
  amal har kuni ko'zga tashlanib turmasin. Bloklangan / javob kutilayotgan
  holatda esa aksincha — rangli karta va katta «Dvigatelni yoqish».
Guardlar: `driver-tracking/vehicle-engine-rules.spec.ts`, frontend
`modules/driver-tracking/utils/vehicle-engine.spec.ts`.

### Mashina sahifasi — HOZIR va KUN TARIXI, aralashmaydi

Foydalanuvchi bilan kelishilgan tuzilma (web `VehicleDetailBody`, mobil
`app/vehicles/[id].tsx` — bir xil tartib). Ilgari kun tanlovi ustun
o'rtasida turar, undan keyingi bloklarning bir qismi tanlangan kunni,
qolgani hozirni ko'rsatardi; kecha tanlansa «Hozir haydayapti» kechagi
ro'yxat bilan yonma-yon turardi, xaritada esa kechagi yo'l va bugungi belgi.

- **HOZIR** (kun tanlovidan mustaqil): holat jumlasi → muammo bo'lsa
  «Nima qilish kerak» → kim haydayapti → dvigatel.
- **«Nima qilish kerak» — faktdan, taxminsiz** (`vehicleAttention`, web va
  mobil): jimlikdan oldin quvvat uzilgan → «kimdir o'chirgan bo'lishi
  mumkin»; yurib turganida uzildi; batareya past edi; boshqa sabab ko'rinmaydi
  → «SIM'da internet/balans» + SIM raqamini nusxalash. Muammo yo'q —
  hech narsa chizilmaydi. Haydovchiga qo'ng'iroq kartada TAKRORLANMAYDI —
  pastdagi haydovchi qatorida bor. Hali signal kelmagan tracker bu yerda
  yo'q (ulash qadamlari tushuntiradi).
- **KUN TARIXI** — kun tanlovi SARLAVHADA va faqat shu bo'lim hamda xaritaga
  ta'sir qiladi: raqamlar (harakatsiz kunda bitta jumla — `isIdleDay`), kim
  haydagani, xronologiya (5 tadan ko'p bo'lsa «Hammasini ko'rsatish»).
- **O'tgan kunda xaritada jonli belgi YO'Q** — faqat o'sha kunning yo'li va
  tepada «Kecha · 23,4 km» yorlig'i.
- **Qurilma yopiq**, faqat muammo bo'lsa ochiq (`deviceNeedsAttention`:
  oflayn, oxirgi sutkada quvvat uzilgan, batareya < 20%). `power_cut_at`
  tozalanmaydi — eski uzilish bo'limni abadiy ochiq ushlamasin.
- Bir sutkadan eski jimlik har doim «signal yo'q» (`vehicleMapState`):
  41 soat oldingi «yurib turgan edi — signal uzildi» chalg'itardi.
- **Tugma o'z ishini AYTADI:** «Haydovchi belgilash» (yo'q bo'lsa) /
  «Haydovchini almashtirish» (bor bo'lsa), `vehicles.driverAction.*`.
  Yolg'iz «Almashtirish» sarlavha menyusida «Trackerni almashtirish» bilan
  yonma-yon turib, nima almashishini aytmasdi (foydalanuvchi ko'rsatgan).
  Haydovchisiz holatda NEGA muhimligi yoziladi (km shu odamga yoziladi).
- **«Kim haydadi»da egasiz km — «Haydovchisiz» qatori** (sariq, izohi bilan:
  «Bu vaqtda tizimda haydovchi belgilanmagan edi»). Nazorat signali —
  yashirilmaydi; yolg'iz «Haydovchi belgilanmagan paytda» tushunarsiz edi.
- **Xronologiya — matn emas, ikonka + BELGI:** rangli doira (safar —
  asosiy rang, to'xtash — kulrang, dvigatel yoniq to'xtash — sariq,
  bloklash — qizil), sarlavha, o'ngda vaqt, ostida chiplar (davomiylik,
  «maks. 55 km/soat», «Dvigatel yoniq turdi»). Ilgari bitta «To'xtash ·
  30 daqiqa · dvigatel yoniq» satri edi va «km/soat» qatorga uzilardi.
- **Yig'ilgan voqealar ro'yxati ketma-ket** (`collapseTimeline`, web va
  mobil): eng yangi 5 tasi; yashirin diqqat qatorlari soni tugmada
  (`hiddenNotableCount`) — oradan sakrab qo'shish vaqtni uzib yuborardi.
- **Xarita izohi — «Belgilar», DOIM to'liq** (`MAP_LEGEND_VEHICLE` +
  `MAP_LEGEND_MARKS`, web paneli xaritada chap pastda — yig'iladi va shu
  brauzerda eslab qolinadi; mobilda xarita OSTIDA). Xaritaga qarab
  o'zgaradigan izoh sinab ko'rilgan va rad etilgan: ma'lumotnoma har kuni
  boshqacha ko'rinardi, «!» ma'nosi u birinchi chiqqanda bilinardi. Har
  belgi ustiga borilsa (mobilda bosilsa) — tafsilot: to'xtash vaqti va
  davomiyligi, hodisa nomi va vaqti, A/B vaqti, sex.
- **Mobil ranglari web bilan BIR XIL** (`vehicle-colors.ts`): turibdi
  kulrang, signal yo'q sariq, ulanmoqda ko'k; yo'l yashil, «P» oq doira.
  Ilgari mobilda boshqa sxema edi — bitta izoh ikki xil ma'no berardi.
- **Yo'l boshi A va oxiri B** — yo'nalish ko'rinsin; B faqat o'tgan kunda
  (bugun oxirgi nuqta — mashinaning o'zi).
- **«Butun yo'lni ko'rsatish»** — mashina sahifasida kun yo'lini (bugun —
  hozirgi joy bilan) sig'diradi. Ilgari u ham butun parkni va sexni
  sig'dirib, xarita boshqa joyga sakrardi. «Hammasini ko'rsatish» faqat
  park xaritasida. Ochiq «Belgilar» paneli uchun chapda qo'shimcha joy.
- **To'liq ekran** (web — o'ng tepadagi tugma, Esc; `body` ga portal, aks
  holda kartaning `sticky` qatlami yon menyu ustidan chiqarmasdi; mobil —
  xarita burchagidagi tugma, katta varaq). Kun yorlig'i (`caption`) va
  «Belgilar» to'liq ekranda ham turadi.
- **Jonli kuzatish (bugun):** kun yo'li 10 s da yangilanadi (o'tgan kun
  so'ralmaydi), oxiri mashinaning hozirgi joyiga ulanadi (`liveRoute`) —
  aks holda belgi chiziqdan uzilib «oldinda» turardi. Yurayotgan mashina
  belgisida yo'nalish o'qi (`course`), «Kuzatib borish» tugmasi xaritani
  mashina ortidan suradi.
- **Yo'lni qayta o'ynatish** (`route-playback.ts`, web `RoutePlaybackBar`
  xarita ichida — to'liq ekranda ham; mobil `RoutePlaybackControls` xarita
  ostida): ▶/⏸, tezlik (sekin/o'rta/tez), joriy vaqt va km/soat, bosib
  o'tilgan qism to'q chiziq. Xronologiya qatori bosilsa o'ynatish AYNAN o'sha
  paytga o'tadi (`nearestPointIndex`) — «14:20 da qayerda edi?» bir bosishda.
  Mobilda surgich yo'q (yangi native modul qo'shilmagan): jarayon chizig'i va
  ±1 daqiqa tugmalari.
Guardlar: `modules/driver-tracking/utils/vehicle-attention.spec.ts`,
`vehicle-state.spec.ts`, `vehicle-timeline.spec.ts`, `route-playback.spec.ts`.

### Mashina matnlari — faqat NOANIQ so'z almashtiriladi

Foydalanuvchi «Salt turish degani nima — tushunarsiz» degan. Ekranda:
«Salt turish» → **«Dvigatel yoniq turdi»** (izohi: mashina joyida —
yoqilg'i bekorga ketgan). Kun kartalaridagi «Dvigatel ishladi» OLIB
TASHLANDI — u yurgan + yoniq turgan vaqt yig'indisi edi va foydalanuvchi
«ikkovining farqi nima?» deb so'radi; o'rnida «Harakat oralig'i» (birinchi
safar boshi – oxirgi safar oxiri, `dayWorkSpan`; nuqta emas — tracker
kechasi ham yuboradi). Avval u «Ish vaqti» deb atalgan edi — foydalanuvchi:
«qat'iy jadvaldek tuyuladi»; bu fakt, belgilangan soat emas. Xuddi shu
sababdan holat «Yuryapti» emas, **«Harakatda»**, «Turibdi» emas
**«To'xtab turibdi»** (bir juft: harakatda ↔ to'xtab turibdi), «Quvvat uzildi» → «Tracker quvvatdan
uzildi» (kimning quvvati — aytilmasdi), «Zaxira batareya» → «Tracker
batareyasi». Kodda nomi eskicha (`idle`). «Onlayn / Oflayn», «Yurgani»,
«Yo'lda», «Xronologiya», «Tebranish» — TUSHUNARLI, foydalanuvchi ularni
o'zgartirmaslikni so'ragan: atamani faqat haqiqatan noaniq bo'lsa almashtir,
hammasini birdan emas.

### Xarita — yo'l TEZLIK bo'yicha, joy SO'Z bilan (SinoTrack naqshi)

Foydalanuvchi: «strelkadan keyin xunuk», «Qayta ko'rish yaxshi qurilmagan»,
«yo'l yaxshi chizilmayapti — SinoTrack'da zo'r», «qayerdaligini aytib turadi
— qishloq, mahalla», «hover'da tezlik, batareya». Tuzatilgan:
- **Yo'l** — oq ramka (`ROUTE_CASING_COLOR`) ustida TEZLIK rangidagi
  bo'laklar: sekin (< 15 km/soat) sariq, oddiy yashil, tezlik chegarasidan
  (`history.speedLimitKmh`; o'chiq bo'lsa 90) tez qizil. Har ~1 km da oq
  yo'nalish strelkasi; chiziq ustiga borilsa «12:04 · 52 km/soat» (eng yaqin
  nuqta). Qoida BITTA sof faylda — `utils/route-style.ts` (`routeSegments`,
  `routeArrows`, `nearestRoutePoint`); web `FleetMap` ham, mobil
  `FleetMapView` ham shu bilan chizadi. Izohda «Yurgan yo'li» guruhi
  (`MAP_LEGEND_ROUTE`).
- **Mashina belgisi — DOIRA**, yurayotganda ichida navigatsiya o'qi aylanadi
  (belgining o'zi — o'q), turganda mashina ikonkasi; ostida raqam lavhasi
  (`formatPlate`). Kvadrat ustiga yopishtirilgan uchburchak QAYTARILMASIN.
  Ustiga borilsa karta (`vehicleTooltipHtml`, pastda «Hover»).
- **Xarita «qotib turibdi» bo'lib ko'rinmasin** (foydalanuvchi ko'rsatgan):
  mashina belgilari BIR MARTA yaratiladi va har yangilanishda (10 s) yangi
  joyga 1,2 s da SILLIQ siljiydi (`glideMarker`; 3 km dan uzoq sakrash —
  darhol). Ilgari hammasi o'chirib qayta chizilar va belgi sakrar edi.
  Ikonka faqat holat/tanlov/yo'nalish o'zgarganda almashtiriladi
  (`iconKey`). Park xaritasida chap tepada «● Jonli · 4 soniya oldin»
  (`LiveBadge`, `liveUpdatedAt` = `dataUpdatedAt`; 1 daqiqadan eski —
  sariq «Yangilanmayapti»; eni eng uzun matn bo'yicha QOTIRILGAN — soniya
  o'zgarganda belgi qimirlamasin). Boshlang'ich sig'dirish faqat MASHINALARGA —
  sex boshqa shaharda bo'lsa xarita butun mamlakatga sig'ib, mashinalar
  nuqtaga aylanardi. 11-masshtabdan kichikda raqam yozilmaydi (yonma-yon
  mashinalar ustma-ust tushardi), tanlangan mashinada doim. Mobil
  `FleetMapView` ham AYNAN shunday (WebView ichida doimiy `markers`,
  `glide`, `lowzoom` sinfi).
- **Hover — o'zimizning KARTA** (`vehicle-tip` sinfi, `index.css`): nom va
  raqam lavhasi, holat rangli nuqtali belgida (jadval ohangi), ikonkali
  qatorlar — joy (ko'cha qalin, mahalla kulrang), haydovchi, batareya
  (foizga qarab rang). Ranglar mavzu tokenlaridan: qorong'i rejimda
  Leaflet tooltip'i karta rangida. Qolgan belgilar (to'xtash, hodisa, A/B,
  yo'l chizig'i, sex, hudud) ham SHU uslubda — `mapTipHtml` + `MAP_TIP`
  (`map-tip` sinfi): rangli doira, sarlavha, kulrang qatorlar (vaqt, joy
  nomi), ixtiyoriy rangli belgi. Oddiy kulrang «A · B · C» satriga qaytarma.
- **Voqealar ro'yxati** (avval «Xronologiya» — foydalanuvchiga yoqmagan):
  ENG YANGISI TEPADA (`buildTimeline`). Yig'ilganda eng yangi 5 tasi
  KETMA-KET (`collapseTimeline`) — avval pastdagi «muhim» qatorlar oradan
  sakrab qo'shilar va vaqt uzilib, ro'yxat aralash ko'rinardi; endi
  yashirin diqqat qatorlari soni tugmada («Hammasini ko'rsatish (24) · 3
  tasi diqqat talab qiladi», `hiddenNotableCount`, sariq).
- **Qayta o'ynatish paneli** (`RoutePlaybackBar`) — video pleyer naqshi:
  dumaloq ▶, vaqt va tezlik yo'l rangida (`speedBand`), o'zimizning surgich
  (`playback-range`, ostida kun boshi/oxiri), ko'rish tezligi BITTA tugma
  «1× → 4× → 12×». «Sekin / O'rta / Tez» ATAYLAB yo'q — xaritadagi «Sekin
  (tirbandlik)» bilan to'qnashib, mashina tezligi deb o'qilardi.
- **Xarita kartaning ICHIDA, hoshiya bilan** (`Card p-1.5` + `ring-1`):
  chegarasiz xarita sahifa foniga qo'shilib ketardi. Yo'nalish
  strelkalari oralig'i masshtabga qarab (400 m … 6 km) — uzoqda yo'l
  «tikanli sim»ga aylanardi. Joy bloki — hoshiyali, ikonka och yashil
  kvadratda (fonga qo'shilib ketmasin).
- **Boshqaruv** — o'ng tepada BITTA ustun (to'liq ekran, butun yo'l,
  kuzatib borish), «▶ Qayta ko'rish» — chap tepada alohida tugma.
- **Joy nomi** — SinoTrack'dagidek «Ko'cha, mahalla, shahar» («Orzu
  ko'chasi, Xoncharbog' mahallasi, Navoiy shahri»; `POST /vehicles/places`,
  `usePlaceNames`): holat kartasida (web va mobil) va xronologiyadagi
  to'xtash qatorida. Manba — OpenStreetMap Nominatim, ~55 m katakda
  (0,0005°) BAZADA keshlanadi (`geo_places`, `GeoPlaceService`): so'ralmagan
  katak fonda navbatga tushadi (soniyasiga ko'pi bilan bitta so'rov,
  `User-Agent` bilan), javob `pending` bo'lsa mijoz 3 s da qayta so'raydi.
  **Ko'cha IKKI aniqlikda** (`mergeAddresses`): Nominatim ko'chani eng
  yaqin OBYEKTdan oladi va u ko'pincha nomsiz — `zoom=17` mahalla ichida
  nomsiz tor ko'chaga, `zoom=18` Chilonzorda ko'chasiz uyga tushardi;
  avval 18, ko'cha chiqmasa 17. Kirill nomlar lotinga o'giriladi
  (`toLatin`: «Навоий Тумани» aralash chiqqan). Nom sof funksiyada
  (`shortPlaceName`): ko'cha, mahalla (`residential` → `neighbourhood` → …
  qishloq), shahar (yo'q bo'lsa tuman); ko'pi bilan uch qism. Overpass
  (eng yaqin NOMLI ko'cha) ko'rib chiqilgan, lekin ishlatilmagan:
  ishlab chiqish muhitidan ulanib bo'lmadi va Nominatim ikki aniqlikda
  sinov nuqtalarining hammasida ko'chani topdi. Google/Yandex geokoderi
  pullik va litsenziyasi cheklangan («Yo'l» tugmasi bo'limiga qarang).
  Nom kelmasa joy aytilmaydi. **Ekranda IKKI qator** (`splitPlaceName`,
  web va mobil): ko'cha qalin, ostida «mahalla · shahar» kulrang, har biri
  bitta qatorda kesiladi (to'liq nom `title` da). Holat kartasida joy —
  ALOHIDA blok (holat jumlasi yonida uzun nom ikonka ostiga o'ralib
  ketardi), xronologiyada to'xtash sarlavhasi ostidagi qator (chip ichida
  sig'may chegaradan chiqardi), xarita kartasi ko'pi bilan 260 px va
  o'raladi. Manzil uzunligi har xil — yangi joyda ham shu qoida.
  Qoida o'zgarsa keshni migratsiya bilan
  tozalang (`GeoPlacesStreet`, `GeoPlacesRefresh`). Mijoz katak qoidasi
  (`snap`) backenddagi `placeKey` bilan BIR XIL bo'lishi shart.
Guardlar: `utils/route-style.spec.ts`, backend `geo-place-rules.spec.ts`.

### Davlat raqami — raqam LAVHASIDEK

Bazada bo'shliqsiz (`85A141AA`), ekranda hamma joyda `PlateNumber` (web
`components/vehicles/PlateNumber.tsx`, mobil `features/vehicles/PlateNumber.tsx`):
oq fon, qora ramka, chapda viloyat kodi, o'ngda bayroq va «UZ» — har mavzuda
oq (haqiqiy raqam shunday). Bo'linish BITTA qoida —
`modules/driver-tracking/utils/plate-number.ts` → `formatPlate`
(jismoniy `85 A 141 AA`, yuridik `01 123 ABC`, boshqasi o'zgarmaydi), matn
ichida `vehicleTitle` («Damas · 85 A 141 AA»), xabar matnida backend
`plateText` (bir xil qoida, test bilan). Xom `plateNumber` ni ekranga
yozma — foydalanuvchi uni «xunuk» deb ko'rsatgan.

### Mashina ↔ haydovchi — o'zi olish, SO'ROV, rahbar SABAB bilan

Foydalanuvchi: «ixtiyoriy joydan haydovchini o'zgartirib qo'yish imkoni
bor, hech narsaga ahamiyat berilmayapti». Ilgari haydovchi band mashinani
egasini so'ramasdan tortib olardi (yo'lda, gilam bilan ketayotganini ham),
uydan turib istalgan mashinani «meniki» qilardi, rahbar esa sababsiz
almashtirardi. Endi (Samsara / Wialon / Fleetio naqshi, kelishilgan):

- **Qoidalar sof** — `driver-tracking/vehicle-assignment-rules.ts`
  (`presenceCheck`, `pickDecision`, `requestApprovers`, `canDecideRequest`,
  `managerAssignBlock`, `closesAtDayEnd`); servis — `VehicleAssignmentService`
  (`VehicleTrackingService` dan ajratilgan: barcha navbat o'zgarishi BITTA
  `assignInTx` dan, mashina qulfi ostida — guard tekshiradi).
- **O'zi oladi** faqat: mashina bo'sh yoki o'zida, doimiy haydovchisi
  boshqa odam EMAS, va u MASHINA YONIDA (telefon joyi tracker nuqtasidan
  `vehicle_rules.assignment.presenceRadiusM` ichida, standart 300 m —
  «defaultlar bugungi xatti-harakat» dan ATAYLAB istisno; 0 = tekshirilmaydi;
  telefon xatoligining ko'pi bilan 100 m i hisobga olinadi). Trackersiz
  yoki joy yubormagan mashinada tekshirilmaydi (solishtiradigan nuqta yo'q).
- **Aks holda SO'ROV** (`vehicle_handover_requests`): band (`occupied`),
  begona (`foreign`), uzoqda (`far`) yoki joy aniqlanmadi (`noLocation`) —
  oxirgi ikkisida ish TO'XTAMAYDI, qarorni odam beradi. Tasdiqlovchi:
  hozirgi haydovchi, doimiy haydovchi yoki `VEHICLE_MANAGE` egasi; huquq
  QAROR paytida qayta tekshiriladi. Muddat `requestTtlMin` (standart 30),
  o'tsa `expired` (har daqiqa) va so'raganga xabar. Haydovchida bitta ochiq
  so'rov; tasdiqlansa mashinaga boshqa so'rovlar `superseded`.
- `POST /vehicles/mine` to'silsa XATO EMAS — `outcome.status = 'blocked'`
  va sababi (oyna «So'rov yuborish» ni taklif qiladi): xato javobining
  maydonlari frontendga yetib bormaydi (axios faqat matnni o'tkazadi).
- **Rahbar almashtirishi** — sabab majburiy (`reason` / `end_reason` navbat
  qatorida), yo'ldagi buyurtmasi bor haydovchidan olish — `confirmRoadOrders`
  (oyna sonni `useDriversLive` dan oldindan ko'rsatadi, server 409 bilan
  qayta tekshiradi). Ikkala haydovchiga xabar (`vehicle_assigned`,
  `vehicle_taken` + sabab). Navbatda `source`: `self` | `request` | `manager`.
- **Doimiy haydovchi** (`vehicles.default_driver_id`) — bir haydovchida
  bitta doimiy mashina; ertalab o'z mashinasi birinchi va so'rovsiz.
- **«Kechasi haydovchida qoladi»** (`vehicles.keeps_overnight`) — uyiga
  olib ketadigan haydovchi: navbat kun oxirida (`closeStaleAssignments`) va
  «Ishdan ketdim» da (`closeOpenVehicleShift(..., 'dayEnd')`) YOPILMAYDI,
  «bazaga qaytmadi» ro'yxatiga kirmaydi; kechki yurish shu haydovchiga
  yoziladi. «Topshirish» (`explicit`) — har doim yopadi. Belgilanmagan
  mashina uyga olib ketilsa — kechqurun «bazaga qaytmadi» signali (to'g'ri).
- **Jim trackerning eski nuqtasi isbot EMAS** (`trackerIsStale`: 30 daqiqadan
  ortiq oflayn yoki 3 soat xabarsiz) — `presence = 'stale'`, blok
  `trackerStale`, so'rov bilan. Mezon nuqta yoshi emas, tracker ALOQASI:
  onlayn tracker turgan mashinada kam yuboradi va bu normal.
- **Yo'ldagi buyurtma bilan mashinani qoldirib bo'lmaydi** (`leaveBlock`):
  «Topshirish», «Mashinasiz» va boshqa mashinaga o'tish/so'rov — gilam shu
  mashinada. Blok `roadOrders` so'rov bilan yechilmaydi (`blockAllowsRequest`);
  chiqish — buyurtmani yakunlash yoki rahbar almashtirishi. Davomatdagi
  «Ishdan ketdim» bunga bo'ysunmaydi.
- **Navbat IZI** (`vehicle_assignments`: `start_check`, `start_distance_m`,
  `end_source`, `end_lat/lng`, `end_away_m`, migratsiya `1792890000000`):
  olishdagi joy tekshiruvi (`skipped` — trackersiz, tekshirilmagan) va
  topshirish joyi (tracker, bo'lmasa telefon; bazadan masofa —
  `VehicleZoneService.awayFromBase`). Bazadan tashqarida topshirish —
  `vehicle_released_away` («muammo», `VEHICLE_MANAGE`; «kechasi uyda»
  mashinada yo'q). «Kim haydadi» qatorida iz chip bo'lib (`shiftTrace`, web
  va mobil): shubhali — sariq, qolgani so'nik.
- Ekranda: haydovchi — `VehiclePickDialog` / `VehiclePickSheet` (o'zi
  oladigan → «Olish», band/begona → «So'rov yuborish» + izoh, to'silsa
  sababi) va «Mashinam» da yuborgan so'rovi va unga kelganlar («Berdim» /
  «Rad etish»); rahbar — mashina sahifasida doimiy haydovchi, ochiq
  so'rovlar («Tasdiqlash»), almashtirish oynasi sabab bilan. Holat matni
  BITTA joyda (`modules/driver-tracking/utils/vehicle-handover.ts`, web va
  mobil). Sozlama — «Qoidalar → Mashina olish».
Guardlar: `driver-tracking/vehicle-assignment-rules.spec.ts`,
`vehicle-tracking-rules.spec.ts` («haydovchini almashtirish»),
`vehicle-shift.spec.ts`, frontend `utils/vehicle-pick.spec.ts`.

### Hududlar (geozona) — doira, kirdi/chiqdi va «bazaga qaytmadi»

Foydalanuvchi bilan kelishilgan: shakl — DOIRA (ko'pburchak emas), xabar —
faqat kechqurungi «bazaga qaytmadi», «Sex» hududi sex nuqtasidan O'ZI.

- **Jadval** `vehicle_zones` (`VehicleZoneService`, qoidalar sof —
  `driver-tracking/vehicle-zone-rules.ts`), radius 30–1000 m, korxonada
  ko'pi bilan 30 ta. «Baza» (`is_base`) — mashina kechqurun turishi kerak
  bo'lgan joy.
- **«Sex» hududi (`kind = 'workshop'`) — korxonada BITTA, o'zi yaratiladi**
  (sex nuqtasi bor bo'lsa, ro'yxat o'qilganda; unikal indeks), doim baza,
  o'chirilmaydi. Markazi SAQLANMAYDI — har safar `attendance_rules.location`
  dan o'qiladi (sex nuqtasi YAGONA joy); ekranda faqat radius va nom
  (`WorkshopLocationPicker pointLocked`). Nuqta ko'chirilsa eski holat
  (`vehicle_zone_states`) tozalanadi — soxta «chiqdi» yozilmasin.
- **Kirdi / chiqdi** har tracker nuqtasida (`onFix`, `ingestTraccar` dan),
  `vehicle_events` ga `zoneEnter` / `zoneExit`, `detail` = hudud NOMI
  (o'sha paytdagi — keyin nomi o'zgarsa ham tarix to'g'ri). GPS chegarada
  tebranadi, shuning uchun `zoneStep`: kirish — radius ichida ketma-ket 2
  nuqta, chiqish — radiusdan 30 m TASHQARIDA ketma-ket 2 nuqta; birinchi
  kuzatuv hodisa bermaydi; kechikib kelgan eski nuqta holatni qaytarmaydi
  (`fix_at`). Hodisa XABAR BERMAYDI (kun bo'yi shovqin bo'lardi) — faqat
  xronologiyada oddiy qator («Sex hududiga kirdi»), xaritada «!» emas.
- **«Kechqurun bazaga qaytmadi»** — `vehicle_rules.returnToBase`
  (standartda o'chiq, soat default 21:00), «Qoidalar» oynasida. Har 10
  daqiqa, soatdan keyingi 3 soat ichida (`isReturnCheckTime`, yarim tundan
  o'tsa o'sha kechga — `returnCheckDay`): trackerli mashinaning OXIRGI joyi
  hech bir baza ichida emas (30 m zaxira bilan) → korxonaga BITTA xabar
  `vehicle_not_returned` (darajasiz, `VEHICLE_MANAGE` egalariga; ro'yxat
  `data.people` da, har qatorda bazadan masofa va eskirgan signal vaqti).
  Hamma bazada bo'lsa xabar yo'q va oyna davomida qayta tekshiriladi
  (kechroq chiqib ketgan ham ko'rinsin); yuborilsa kuniga bitta (claim).
  Bazasi yo'q korxonada hukm yo'q — oyna buni ogohlantiradi.
- Eski mijoz `returnToBase` ni yubormaydi: `saveSettings` yuborilmagan
  qoidani saqlanganidan oladi (DTO'da ixtiyoriy).
- Ekranda: «Mashinalar» sarlavhasida «Hududlar» (`VehicleZonesDialog`,
  faqat huquq egalari), xaritalarda punktir binafsha doira (web
  `FleetMap`, mobil `FleetMapView`), izohda `zone`. Mobilda faqat KO'RISH.
Guardlar: `driver-tracking/vehicle-zone-rules.spec.ts`,
`common/settings/vehicle-rules.spec.ts`.

### Haydovchi mijozga YETIB KELDI — joydan, tugmadan emas

«Yo'lda» va «Mashinaga oldim / Yetkazildi» orasida tizim haydovchi mijozga
haqiqatan borganini bilmasdi. Endi tashrif JOYDAN aniqlanadi
(`order_visits`, bitta qator = buyurtma × `leg` (`pickup` | `delivery`),
`OrderVisitService`, qoidalar sof — `driver-tracking/order-visit-rules.ts`):
mijoz nuqtasidan 150 m ichida kamida 2 daqiqa (svetofor va qo'shni ko'cha
tashrif emas). Joy manbai — haydovchining ochiq navbatidagi mashina trackeri,
bo'lmasa telefoni (aniqlik ≤ 100 m). Taxmin qilinmaydi: joy yoki mijoz
nuqtasi bo'lmasa natija ham yo'q.

- **Ikki yo'l:** jonli (`scanLive`, har daqiqa — `liveVisitStep`) hodisani
  darhol yozadi; yakunlovchi (`finalizeDue`, amaldan 30 daqiqa keyin) butun
  yo'ldan `detectVisit` qiladi, amal paytidagi masofani yozadi va jonli
  yo'l ko'rmagan tashrifni `late: true` bilan yozadi.
- **Hodisa `DRIVER_ARRIVED`** (jurnal, `metadata.leg/distanceM/source/late`).
  Mijozga Telegram «Haydovchi yetib keldi» FAQAT yetkazishda va faqat jonli
  (`!late`) — olib ketishda mijoz uyda kutib turibdi, kechikkan xabar esa
  yolg'on bo'lardi (foydalanuvchi bilan kelishilgan).
- **Haydovchi QADAMLARI — Tookan/Onfleet naqshi** (foydalanuvchi «hamma narsa
  birdan chiqadi» deb rad etgan karta o'rniga). Qoida BITTA sof funksiyada —
  `frontend/src/modules/orders/utils/driver-stop.ts` → `driverStopState`
  (web va mobil): «Yo'lda» → (Yetib keldim) → «Mijoz oldida». «Yo'lda» da
  YAGONA asosiy tugma «Yetib keldim»; buyum formasi, to'lov, «Tezkorga
  o'tkazish» faqat yetib kelgach. «Yetib keldi» = tugma YOKI joydan
  tasdiqlangan tashrif (`visitArrivedAt` — taxta, «Diqqat», vazifalar BIR
  qoida). Server eshikdagi amalni yetib kelmaganlikka rad ETMAYDI — eski
  mobil ilova to'xtab qolmasin; qadam ekranda. Olib ketishda buyum yozilgan
  bo'lsa ham «yetib kelgan» (yarim yo'ldagi ish to'xtamasin).
- **Bir vaqtda BITTA faol manzil** (Onfleet: boshlangan vazifa tugamaguncha
  boshqasi boshlanmaydi) — `OrderSupportService.assertNoOtherActiveStop`
  (`confirmEnRoute` va `startDelivery`, haydovchi bo'yicha qulf). Faol =
  olib ketishda «Yo'lda» (mashinaga olinmagan), yetkazishda yo'lga
  chiqilgan (qaytarilgani emas). Keyingisini haydovchi O'ZI tanlaydi.
  Shundan dispetcher xaritasida «Hozir: #7 · 7 daqiqa / Mijoz oldida»,
  «Keyin: #4, #3» (`driverStopPlan`), chiziq faqat hozirgi manzilga;
  qoidadan oldingi bir nechta «Yo'lda» bo'lsa tizim tanlamaydi.
- **«Mijozga yetib bormadi»** (`stuck_en_route`, `logistics_en_route_minutes`,
  standart 120, sozlanadi — Tookan kechikish ogohlantirishi kabi): yo'lga
  chiqqanidan beri yetib kelmagan. Ilgari «Yo'lda» faqat kelishilgan vaqt
  o'tganda signal berardi — vaqtsiz buyurtma 17 soat «yo'lda» turgan.
- **«Yetib keldim» tugmasi — Yandex/kuryer naqshi** (`OrderVisitService.markArrived`,
  `POST /driver-tracking/orders/:id/arrived`, web va mobil haydovchi kartasi,
  umumiy hook `useMarkArrived`). Haydovchi bosadi — hodisa (`source: 'button'`)
  va mijoz xabari DARHOL; joydan aniqlash (2 daqiqa) ZAXIRA bo'lib qoladi va
  tugmadan keyin ikkinchi xabar yubormaydi. Joy TO'SIQ EMAS, DALIL: bosilgan
  paytdagi joydan (tracker/telefon, bo'lmasa so'rovdagi) TASDIQLANGAN nuqtagacha
  masofa `order_visits.button_at / button_distance_m` ga (GPS tashrifidan
  alohida — yakuniy hisob qayta yozmaydi); 500 m dan uzoq — buyurtma sahifasida
  ogohlantirish. Faqat o'z yo'ldagi buyurtmasida, bir marta (`button_at IS NULL`).
- **«Joy mos emas» — HUKM EMAS, DALIL** (`isVisitMismatch`: yakunlangan,
  tashrif yo'q, amal paytida 500 m dan uzoq). Bildirishnoma YO'Q — GPS
  adashadi; faqat buyurtma sahifasida va dispetcher taxtasida belgi.
- **Mijoz joyi yo'q bo'lsa — TAKLIF** (`suggestStop`: amal paytida turgan
  joy), operator «Mijoz joyi qilib saqlash» bilan TASDIQLAYDI — avtomatik
  yozilmaydi (haydovchi do'konga ham to'xtagan bo'lishi mumkin).
- **ANIQ joyni HAYDOVCHI belgilaydi** (foydalanuvchi bilan kelishilgan,
  2026-11-11: «operator faqat boshida, zakaz olishda ishtirok etadi —
  buyumni olishga haydovchi boradi, aniq manzilni u biladi»). Haydovchi
  (joyida yuvuvchi) o'ziga tayinlangan ochiq buyurtmada HAR QANDAY nuqtani
  (operator taxminini ham) tuzata oladi; nuqtasi `field` — ANIQ, kim
  belgilagani `*_unverified_by_id` da (tarixiy nom). Faqat SHU buyurtmaning
  tashrif isboti emas (`ORDER_PIN_SELF`, `CARD_PIN_SELF` — kartadagi nuqta
  buyurtma ochilgandan keyin o'sha haydovchi tomonidan qo'yilgan):
  aks holda turgan joyini qo'yib «yetib keldi»ni o'zi isbotlardi; keyingi
  buyurtmalarda oddiy aniq nuqta. Operatorning «Nuqtani tasdiqlash»i va
  «allaqachon bor — operatorga ayting» to'sig'i OLIB TASHLANGAN. Eski
  nuqta jurnalda qoladi. Saqlash joyi: buyurtmaning o'z manzili bo'lsa
  buyurtmaga (`pinTarget`), aks holda mijoz kartasiga.
  Haydovchi kartasida taxminiy nuqtada amal bloki «Nuqta taxminiy … Aniq
  joyni belgilash» (`markExactPin`), oynada «Shu yerda turibman — joyni
  belgilash» (telefon GPS'i) va xarita (`fieldMode` — «taxminiy» va xizmat
  hududi izohlari chiqmaydi).
- Ekranda: buyurtma tafsilotida haydovchi qatori ostida `OrderVisitLine`
  («Yetib keldi 14:20 · 12 daqiqa turdi» + «Xaritada ko'rish» →
  `/vehicles/:id?date=&at=` — o'sha paytdan qayta o'ynatish); taxtada
  `boardVisitLabel` (web va mobil bitta funksiya; server `boardVisit`).
- `GET /vehicles/visits/order/:orderId` — mashinalarni ko'radiganlar.
Guardlar: `driver-tracking/order-visit-rules.spec.ts`, frontend
`modules/driver-tracking/utils/order-visit.spec.ts`.
