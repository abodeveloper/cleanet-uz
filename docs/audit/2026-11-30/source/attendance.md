# Davomat

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Davomat — yuz bilan «keldim / ketdim»

Korxona sozlamasi `companies.attendance_enabled` (default **`false`**).
Yoqilsa xodim ishga kelgani va ketganini YUZI bilan belgilaydi. Yuz
kuniga ikki marta so'raladi (kelish, ketish) — har kirishda emas. Yuz
orqali KIRISH sozlamasidan mustaqil, lekin kiritilgan yuz bitta
(`user_face_profiles`) va model ham bitta (`FaceAuthService`).

**Ikki usul, korxona birini yoki ikkalasini yoqadi** (`rules.methods`):

| | O'z telefoni (`phone`) | Korxonadagi qurilma (`kiosk`) |
|---|---|---|
| Kim ekani | xodim o'z hisobida | yuzidan taniydi (1:N, `identifyFace`) |
| Tiriklik | boshni burish buyrug'i (`judgeChallenge`) | faqat avtomatik (`judgePresence`) |
| Joy | sex doirasi bilan solishtiriladi | so'ralmaydi — qurilma sexda turadi |

Qurilma (`/kiosk`, menyuda YO'Q) — eshik oldidagi planshet. U xodim
sessiyasi EMAS: kaliti (`x-kiosk-token`, bazada xeshi) faqat
`attendance/kiosk/*` ni chaqira oladi. **ULASH KODI bilan ulanadi:** rahbar
o'z kompyuterida «Qurilma qo'shish» → nom → kod (8 belgi, 10 daqiqa, bir
martalik, bazada xesh) va QR; planshetda `/kiosk` ochilib kod kiritiladi
(`POST /attendance/kiosk/pair`, alohida qattiq cheklangan). Ilgari rahbar
planshetning O'ZIDA o'z paroli bilan tizimga kirishi kerak edi —
foydalanuvchi «yangi xodim profili yarataymi?» deb chalkashgan, sexdagi
ekranga rahbar parolini yozish esa xavfli. Oyna planshet ulanishini o'zi
kutadi (ro'yxat har 3 soniyada). Oynada havolani NUSXALASH va OCHISH
tugmalari bor (kodli havola — planshetda ochilsa kod o'zi to'ldiriladi).
Kod bazada xesh, qayta ko'rsatib bo'lmaydi: oyna yopilgach «Ulanmoqda»
qatoridagi «Ulash kodi» tugmasi YANGI kod beradi
(`POST /attendance/kiosks/:id/pairing`, `renewPairing` — eskisi ishlamay
qoladi; faqat ULANMAGAN qurilmaga, aks holda ikkinchi planshet ishlab
turgan qurilma nomi ostida ulanardi). Muddati o'tgan kod ham O'SHA qatorga
yangilanadi — avval har safar yangi qurilma qatori ochilardi. Berilgan kod
sahifa XOTIRASIDA eslab qolinadi (`issued`, diskka yozilmaydi): oyna qayta
ochilsa O'SHA kod qolgan vaqti bilan chiqadi, yangi kod faqat u yo'q yoki
muddati o'tgan bo'lsa (sahifa yangilangach) — avval har ochilishda sanoq
10 daqiqadan boshlanib, planshetga yozilayotgan kod o'lardi. Tanimasa
(`unknown` / `ambiguous`) tizim TAXMIN QILMAYDI — odam qayta qaraydi
(«Tanilmadi — kameraga to'g'ri qarang»); 2 daqiqa ichida 3 marta
tanimasa: «yuzingiz kiritilmagan bo'lishi mumkin — rahbarga ayting».
**Ismni ro'yxatdan TANLASH YO'Q va qaytarilmasin:** avval bor edi, lekin
ism tanlanganda yuz YUMSHOQROQ chegara (1:1, 0.4; tanishda 0.5) bilan
solishtirilardi — hamkasbiga o'xshagan odam uning nomidan belgilay olardi,
eshik oldida esa butun xodimlar ro'yxati ko'rinib turardi (foydalanuvchi
rad etgan). `kiosk/staff` va `kiosk/verify` olib tashlangan; guard
`attendance-flow.spec.ts` va frontend `attendance.spec.ts`. Qurilma umumiy `api` mijozini
ishlatmaydi (`modules/attendance/api/kiosk.api.ts`): uning 401 i
«qurilma o'chirilgan», «sessiya tugadi» emas.

**Qurilmada «keldim / ketdim» TANLOVI YO'Q.** Yo'nalishni SERVER bazadan
aniqlaydi (`nextDirection` → `openRecord` → `isOpenCheckIn`):
`/kiosk/confirm` mijoz yuborgan `direction` ni e'tiborga OLMAYDI (maydon
eski sahifalar uchun DTO'da qoldi). Ilgari ekranda ikkala tugma turardi va
foydalanuvchi «bazadan o'zi bilmaydimi?» deb ko'rsatgan — xato bosilgan
«ketdim» kelgan odamni ishdan ketgan qilib yozardi. Ochiq kelish — faqat
BUGUNGI yoki tungi smenaning (kecha boshlangan, oxiri + 6 soat ichida)
yopilmagan kelishi; oddiy «oxirgi 20 soat» oynasi ertasi kungi kelishni
«ketdi» deb yozardi.

Qadam BITTA sof funksiyada — `kioskStep` (chipta ham, `/kiosk/confirm` ham
shuni chaqiradi, ekran bilan server zid bo'lmasin):
- **kelish** — 5 soniyadan keyin O'ZI yoziladi;
- **ketish — HECH QACHON o'zi yozilmaydi**, faqat tugma bilan; ish tugashidan
  oldin bo'lsa «Ish tugashiga … bor — erta ketish yoziladi». Avval ketish ham
  o'zi yozilardi va kelganidan keyin kameraga yana qaragan xodim darrov
  «ketdi» bo'lib qolardi (foydalanuvchi topgan);
- **qayta qarash** — kelish yoki ketishdan `rules.repeatMinutes` ichida
  (SOZLANADI: default 30, 1–240 daqiqa, «Sozlamalar → Davomat →
  Qurilmalar → Takror belgilashdan himoya» — avval «Qayta qarash oralig'i»
  edi va foydalanuvchi uni tushunmagan; faqat qurilma yoqilganda ko'rinadi) yuz yana tanilsa
  HECH NARSA yozilmaydi: «Kelganingiz 09:00 da
  belgilangan», ekran o'zi yopiladi (8 soniya); server tasdiqni ham rad
  etadi. Kelganidan keyin haqiqatan ketayotgan odam uchun o'sha ekranda
  «Ishdan ketyapman» bor — u oddiy ketish qadamini ochadi (erta ketish
  ogohlantirishi bilan), ya'ni ketish IKKI ATAYLAB bosishda yoziladi.
  Server buni faqat shu holatda qabul qiladi (`kioskConfirmDirection`:
  so'ralgan `direction` boshqa hech qachon qadamni o'zgartirmaydi).
Tasdiq ekrani (`KioskConfirm`): tepada odamning tizimga KIRITILGAN yuz
rasmi (o'zini ko'rib tekshiradi), ism va shu qadam; xato bo'lsa «Bu men
emas». Guard: `attendance-rules.spec.ts` (`kioskStep`) va frontend
`attendance.spec.ts`. Rasm faqat
amaldagi chipta bilan (`GET /attendance/kiosk/ticket/:ticket/photo`,
`no-store`, blob) — chipta yuz mos kelgandagina beriladi, ya'ni ism tanlab
birovning rasmini ochib bo'lmaydi.

**Xodim ekranlarida saqlash muddati haqida izoh YO'Q** (foydalanuvchi:
«izoh ko'payib ketgan»). Suratning 90 kun saqlanishi faqat rahbarning
sozlamalarida aytiladi — belgilash ekranida ham, rozilikda ham emas.

**Hukmlar sof funksiyalarda:** jadval, kechikish, joy, kun holati —
`common/settings/attendance-rules.ts`; yuz — `face-auth/face-rules.ts`.
Yozuv BITTA joyda yoziladi: `AttendanceService.mark` (telefon ham,
qurilma ham) — aks holda «kechikdi» ikki usulda ikki xil hisoblanardi.

**Qarorlar (o'zgartirishdan oldin so'ra):**
- **Davomat ishni TO'SMAYDI va pulni KESMAYDI.** Belgilamagan xodim ham
  ishlay oladi (`AttendanceReminder` faqat eslatadi). Kechikish va kelmaganlik
  jarimasi avtomatik yozilmaydi — rahbar qarori. Korxona yoqsa
  (`rules.paysWorkDay`, default o'chiq) davomat «faqat ishlagan kuni»
  maoshda tasdiqlangan kelish kunini ish kuni qiladi
  (`collectDailyActivityDays`, batafsil `docs/agents/payroll.md`): sex va
  maydonda faqat QO'SHADI, OFISDA (operator, menejer, kassir) YAGONA manba —
  tizimdagi amal kun bermaydi (`attendancePaysOfficeFrom`, 2026-11-09).
  Belgilamay ishlagan kun — rahbar «Belgilamasdan ishlagan» dan kiritadi.
- **Belgilamaslik OQIBATSIZ QOLMAYDI — to'siq emas, ikki SIGNAL**
  (foydalanuvchi bilan kelishilgan). Qattiq to'siq ATAYLAB yo'q: telefon
  o'chgan, yuz tanilmagan, GPS adashgan yoki planshet internetsiz qolgan
  kuni butun sex to'xtardi, haydovchi esa kun bo'yi yo'lda. Lekin oqibatsiz
  qoida bir-ikki haftada o'ladi, shuning uchun:
  1. **Ish boshlanganda so'raladi** (`AttendanceWorkNudge`): yuvish,
     qadoqlash, buyurtmani olish, joyida ish MUVAFFAQIYATLI boshlangach,
     kelgani yozilmagan bo'lsa — «Kelganingiz hali belgilanmagan» oynasi
     («Ishga keldim» / «Keyinroq», bir soat qayta so'ralmaydi —
     `shouldNudgeWorkStart`). Signal umumiy api qatlamidan
     (`orders.api.ts` → `workStarted` → `announceWorkStarted`), ya'ni har
     ekranga alohida ulanmaydi. Yangi «ish boshlash» chaqiruvi yozsang uni
     ham `.then(workStarted)` bilan yoz. Ish oldin bajariladi, so'rov keyin
     — u ishni kechiktirmaydi.
  2. **Rahbarga FAKT** — «Bugun» da «Belgilamasdan ishlagan» bo'limi
     (`workedUnmarked`, `isWorkedUnmarked`): o'sha biznes kunida buyurtma
     jurnalida (`order_activity_logs.performed_by_id`) amali bor, lekin
     kelgani yozilmagan. Ular «kelmadi» ham, «hali kelmagan» ham
     SANALMAYDI va rahbarga «kelmadi» xabari ketmaydi — odam ishda edi.
     Qatorda «Kelgan vaqtini kiritish»: oyna «Keldi» bilan ochiladi,
     birinchi amal vaqti tez tanlov (majburlanmaydi). Ko'rsatkichlarda
     katak faqat bor bo'lsa (to'r 3 × 2 bo'ladi).
  `created_at` — mintaqasiz ustun: so'rovda chegaralar va natija
  `AT TIME ZONE current_setting('TimeZone')` bilan o'giriladi, ilova
  jarayonining soat mintaqasi natijani surmasin.
  Pay-readiness (`assertCanWork`) davomatga QARAMAYDI — guard tekshiradi.
  3. **«Kelmasdan ish boshlab bo'lmaydi» — korxona O'ZI yoqadi**
     (`rules.requireCheckIn`, default o'chiq; `rules.checkInRoles`, default
     yuvuvchi + qadoqlovchi; tanlov faqat `ATTENDANCE_GATE_ROLES` —
     jismoniy ish qiladiganlar). Hukm BITTA sof funksiyada — `checkInGate`;
     servisda `AttendanceService.assertCanStartWork`. Ta'sir doirasi
     ATAYLAB tor (foydalanuvchi bilan kelishilgan, «qayerga ta'sir qilishini
     yaxshilab o'ylash kerak»):
     - TO'SILADI faqat ishni O'ZI boshlash: `measureAndWash`, `joinWash`,
       `startPackaging`, `joinPackaging`, `claimOnSite`, `startOnSiteWork`,
       `joinOnSite`, `claimPickup` (guard: aynan shu sakkiz joy, boshqa
       hech qayerda). Bular `assertCanWork` bilan bir nuqtada.
     - TO'SILMAYDI: boshlangan ishni TUGATISH (buyum oqimda qotardi),
       boshqani tayinlash, buyurtma ochish, to'lov va kassa (mijoz oldida
       to'xtab qolmasin), operator/kassir/menejer (ro'yxatda yo'q).
     - Odam o'zi yecha olmaydigan holatda TO'SILMAYDI: yuzi kiritilmagan
       yoki model yo'q, dam olish/bayram, sanoq boshlanmagan kun, shaxsan
       ozod. Ketishni belgilagan odam ham to'siladi («qayta keldim» deydi).
     - Chiqish yo'li — alohida «ruxsat» EMAS: rahbar kelgan vaqtini qo'lda
       kiritadi (iz bilan), ochiq kelish paydo bo'ladi va ish ochiladi.
     - Server `code: ATTENDANCE_CHECK_IN_REQUIRED` + `reason` bilan rad
       etadi; web interceptor (`axios-instance.ts`) uni ushlab
       `AttendanceWorkNudge` ni «to'siq» holatida ochadi, toast chiqmaydi
       (`isHandledByDialog`). Mobil server matnini ko'rsatadi.
     - **Mobil ilovada belgilash ekrani hali YO'Q** — sozlama kartasida
       ochiq aytiladi: telefondan ishlaydigan xodim qurilmada yoki
       brauzerda belgilaydi. Mobil davomat ekrani qilinsa bu izohni olib tashla.
- **Eslatma kartasi faqat ISH VAQTI atrofida** (`isReminderTime`): ish
  boshlanishidan `rules.reminderLeadMinutes` oldindan (SOZLANADI: standart
  60, 0–240; «Sozlamalar → Davomat → Ish vaqti»; `me.schedule` orqali
  keladi, eski serverda `REMINDER_LEAD_MINUTES`) ish tugaguncha,
  va rahbar «sababsiz kelmadi» qo'ygan kunda umuman yo'q. Avval yarim tundan
  belgilanmaguncha turardi — 02:00 da ham, ish tugagach 22:00 da ham.
  «Davomat» sahifasidagi tugma vaqtga QARAMAYDI (erta kelgan yoki kech
  belgilayotgan odam belgilay olsin).
- **Joy mos kelmasa — RAD ETILADI (default)** (`rules.locationMode`:
  `strict` | `review`, `locationRejection`). Avval yozuv har doim qabul
  qilinib, `review_status = pending` ga tushardi; foydalanuvchi telefonda
  sinab «joyni noto'g'ri olyapti, tekshirmayapti — to'g'ri kelmasa olishi
  kerak emas» degan. Topilgan uch kamchilik va tuzatish:
  1. noaniq nuqta (Wi-Fi/antenna, yuzlab metr xato) ham «Joy aniqlandi»
     edi — endi 200 m dan yomoni «Joy aniq emas · ±850 m» va server uni
     masofasidan QAT'I NAZAR `low_accuracy` deydi. Aniq nuqtada belgi
     telefon ANIQLIGINI EMAS, sexga nisbatan holatni aytadi: «Sex
     hududidasiz» / «Sexdan 3,1 km uzoqda» (`workshopPosition`, sex nuqtasi
     `me.workshop` dan). Oraliq variantda «Joy aniqlandi · ±47 m» yozilar
     va yonida «3,1 km uzoqdasiz» xatosi chiqib, foydalanuvchi «±47 nima?»
     deb chalkashgan — aniqlik raqamini yashil belgiga QAYTARMA;
  2. telefon aytgan butun xatolik xodim foydasiga hisoblanardi («±180 m»
     bilan 250 m uzoqdagi odam o'tardi) — endi ko'pi bilan
     `ATTENDANCE_ACCURACY_CREDIT_M` (50 m);
  3. qat'iy rejimda joy yo'q / noaniq / uzoq bo'lsa yozuv YOZILMAYDI va
     sababi aytiladi («350 m uzoqdasiz»). Joysiz ham rad etiladi — aks holda
     ruxsatni o'chirib aylanib o'tish mumkin bo'lardi.
  Tekshiruv ikki joyda (`assertLocation`): sinov ochilishida (joy
  `me/challenge` ga ham yuboriladi — odam yuz qadamlarini bekorga o'tmasin)
  va `checkByPhone` da urinish sanalishidan OLDIN (hukm shu yerda). Mijoz
  qat'iy rejimda (`me.locationRequired`) joy aniqlanguncha «Boshlash» ni
  ochmaydi. `review` — GPS yomon ishlaydigan bino uchun: eski yo'l,
  rahbar/menejer tasdiqlaydi yoki rad etadi («Sozlamalar → Davomat → Sex
  joyi» dagi o'chirgich). Qurilmada joy so'ralmaydi.
- **Belgilash JOYI ekranda ko'rinadi** (`AttendanceRecordView.checkInPlace`
  / `checkOutPlace`, `placeText`, `AttendancePlaceDialog`). Joy bazaga doim
  yozilardi, lekin faqat «rahbar ko'rib chiqadi» holatida bitta raqam bo'lib
  chiqardi; foydalanuvchi: «haydovchida joy saqlanadi deyilgan, lekin
  qayerdan belgilagani hech qayerda ko'rinmaydi». Endi kalendar oynasida har
  vaqt yonida «Telefonda · sexdan 932 m uzoqda» (sexdan tashqarida — sariq),
  rahbar va menejerda «Xarita» tugmasi: nuqta, telefon xatoligi va sex
  doirasi (`GET /attendance/workshop`). «Bugun» jadvalida sexdan tashqarida
  belgilagan xodimda neytral «Belgilangan joy: …» qatori — hukm emas,
  ma'lumot. Sexga nisbatan holat belgilash PAYTIDA muzlatiladi
  (`check_in_meta.zone`, `isInsideWorkshop`) — sex nuqtasi keyin o'zgarsa
  o'tgan kunlar qayta hukm qilinmaydi; eski yozuvda faqat masofa.
  Xaritada nima nima ekani YORLIQ bilan yoziladi (pastdagi rangli legenda
  emas): sexdan tashqarida — sex belgisi, belgilangan nuqta, orasida
  nuqtali chiziq va ustida masofa («3,1 km»); ichkarida — faqat doira va
  nuqta (sex belgisi nuqta ustiga tushardi). Avval uzoqdan belgilanganda
  sex doirasi bir necha pikselga kichrayib ko'rinmas, xaritada yolg'iz
  nuqta qolardi. Tepada xulosa bitta qatorda (sariq — tashqarida). Leaflet:
  oyna portalda kech chiziladi (konteyner `useState` ref), chegaralar
  `toBounds` bilan — `circle.getBounds()` joylashmagan xaritada yiqiladi.
- **Joy HAMMA lavozimda tekshiriladi — istisno faqat SOZLAMADAN**
  (`rules.locationFreeRoles`, default bo'sh; `isLocationBound(role,
  freeRoles)`). Ilgari haydovchi va joyida yuvuvchi kodda qotirib ozod
  qilingan edi (`LOCATION_FREE_ROLES`); foydalanuvchi: «kodda hal qilma —
  ularda ham tekshirsin, kerak bo'lmasa sozlamadan». Ozod lavozimda joy
  YOZILADI, lekin hukm qilinmaydi. Tanlov — «Sex joyi» ostidagi «Joyi
  tekshirilmaydigan lavozimlar» (`ATTENDANCE_LOCATION_ROLES`; rahbar yo'q —
  undan davomat so'ralmaydi). Kodga rol istisnosini QAYTARMA.
  Ozod xodimga «sizda joy tekshirilmaydi» deb AYTILMAYDI (ichki sozlama,
  ekranga ortiqcha izoh), lekin joyi yozilayotgani yashirilmaydi: belgi
  «Joy yozib olinadi» deydi (avval noaniq «Joy aniqlandi» edi).
  **Xodim bo'yicha ham** (`users.attendance_schedule.location`:
  `checked` | `free`, yo'q = lavozimi bo'yicha) — shaxsiy qoida lavozim
  sozlamasidan USTUN, ikkala tomonga: bitta lavozim ichida ham ish
  turlicha (bir haydovchi sexdan chiqadi, boshqasi uyidan). Qaror BITTA
  joyda: `isLocationBound(role, freeRoles, override)`; servisda
  `locationBound(ctx, user)`. Tanlov xodim jadvali oynasida («Joy
  tekshiruvi» — UCH QATORLI tanlov, har birida nomi va nima bo'lishi;
  yonma-yon segment qilma: tanlangani bilinmas, uzun nom kesilardi),
  «Xodimlar jadvali»da har xodimda amaldagi holat «Joy»
  ustunida («shaxsiy» belgisi bilan); ustun faqat telefon usuli yoniq va
  sex nuqtasi belgilangan korxonada. Joy qoidasi JADVAL EMAS
  (`hasOwnHours`): faqat shu saqlansa xodim «korxona jadvali»da qoladi —
  oyna ish vaqtini faqat TEGILGANDA yozadi, aks holda joyni o'zgartirish
  jadvalni korxonanikidan uzib muzlatardi.
- **Ketishni unutgan kun YO'QOLMAYDI** (`missingCheckout`); rahbar vaqtni
  sabab bilan qo'lda kiritadi. Qayta «keldim»: 15 daqiqa ichida
  (`CHECKOUT_UNDO_MINUTES`, kodda) — xato bosilgan ketish, bekor qilinadi;
  keyinroq — haqiqiy qaytish, oradagi vaqt `attendance_records.breaks` ga
  tushadi va ishlangan vaqtdan ayiriladi (`workedMinutes`). Ilgari ketish
  o'chib, yo'q bo'lgan vaqt ish vaqtiga qo'shilardi (foydalanuvchi topgan).
  Kechikish birinchi kelishdan, erta ketish oxirgi ketishdan.
  «Kelgandan keyin N soniya ichida ketib bo'lmaydi» cheklovi YO'Q (60
  soniyalik to'siq olib tashlangan): telefonda ketish — alohida tugma va
  yuz tekshiruvi, qurilmada `kioskStep`; to'siq yuz qadamlaridan KEYIN
  ishlab, odamni izohsiz «Qayta urinish» ga qaytarardi.
- **Erta ketish kechikish bilan BIR XIL qoida** (`earlyLeaveMinutesFor`):
  ruxsat ichida (masalan 10 daqiqa oldin) — erta emas, undan ko'p bo'lsa
  ish oxirigacha qolgan vaqt to'liq yoziladi. Dastlab u bazaga yozilardi-yu,
  HECH QAYERDA ko'rsatilmasdi (foydalanuvchi topgan). Endi: xodimga tugmani
  bosishdan OLDIN ogohlantirish (`minutesUntilWorkEnd`), natija ekranida,
  taxtaning «Izoh» ustunida, kalendar oynasida va tabelda alohida ustun.
  Yozilgan har hukmni ko'rsatadigan joy bo'lsin — guard buni tekshiradi.
- **Kelmagan kun uchun qator YO'Q** — «kelmadi» hisoblanadi
  (`resolveDayState`). Qator faqat rahbar sabab qo'yganda (`absence_kind`).
- **Rahbardan davomat so'ralmaydi** (`isAttendanceTracked`); alohida
  xodimni ozod qilish yoki smena berish — `users.attendance_schedule`.
- **Sanoq yoqilgan kundan** (`attendance_enabled_at`, `trackingStartDate`):
  ish boshlangach yoqilgan bo'lsa o'sha kun ham sanalmaydi — aks holda
  butun jamoa darhol «kelmagan» bo'lib chiqardi.
- **Jadval kelgan paytda MUZLATILADI** (`scheduled_*`, `grace_minutes`):
  sozlama o'zgarsa o'tgan kunlarning hukmi o'zgarmasin.
- **Belgilash SURATI saqlanadi — muddati SOZLANADI**
  (`companies.attendance_photo_retention_days`, 7–365, standart 90;
  `photoRetentionDays`). Avval kodda 90 kun qotirilgan edi; foydalanuvchi:
  «jurnal muddatida sozlansin». Sozlama «Sozlamalar → Jurnal muddati» da
  (boshqa saqlash muddatlari yonida), davomat sahifasi faqat amaldagi
  kunni aytib o'sha tabga havola beradi. Cheksiz (0) YO'Q — bu yuz surati.
  Tozalash har korxona O'Z muddati bo'yicha, bitta so'rovda
  (`purgeExpired`); `toView` uchun qiymat `loadCompany` da eslab qolinadi
  (`attendance_photos`). Dastlab kadrlar umuman saqlanmasdi;
  foydalanuvchi «telefon yoki qurilma orqali belgilangan bo'lsa o'sha
  paytdagi surat saqlansin» degan — rahbar «haqiqatan kim belgiladi?» ni
  ko'rib tekshirishi uchun. Yuz rasmlari bilan BIR XIL qoidalar:
  kichraytirilgan (`shrinkPhoto` → 480 px, EXIF'siz), BAZADA (`/uploads`
  ga hech qachon), faqat `GET /attendance/records/:id/photo/:side` orqali
  (rahbar va menejer, token bilan, `no-store`), mijozda keshlanmaydi
  (`AttendancePhotoLightbox`). Har belgilashdan BITTA kadr: telefonda
  to'g'ri qaragani, qurilmada tanilgan kadr (u tasdiqlanguncha chiptada
  turadi — `attendance_challenges.photo`, tasdiqlangach tozalanadi).
  Yuz O'TMAGAN urinish kadrlari saqlanmaydi. Vaqt qo'lda tuzatilsa o'sha
  tomonning surati o'chadi (u endi o'sha vaqtga tegishli emas). Xodimga
  belgilash ekranlarida aytilMAYDI (foydalanuvchi: «izoh ko'payib
  ketgan») — rozilik matni suratga olinishini qisqa aytadi, muddat
  rahbarning sozlamalarida.
- **Sinov jadvali kirishnikidan ALOHIDA** (`attendance_challenges`):
  `auth_face_challenges` dagi sinov o'tsa TOKEN beriladi, bitta jadval
  parolsiz token olish yo'lini ochardi. Yuz xatosi 401 EMAS, 400 —
  mijoz 401 da xodimni tizimdan chiqarib yuboradi.

**Ruxsat:** `me/*` — hamma; taxta, tabel, qo'lda tuzatish, qaror, xodim
jadvali — rahbar va menejer (`canManageAttendance`); sozlama va
qurilmalar — faqat rahbar. Hozircha qat'iy rollar, sozlanadigan amal
emas. Qo'lda tuzatishda sabab MAJBURIY, iz qatorning o'zida
(`edited_by_id`, `note`); manba `manual` bo'ladi.

**Sex joyi XARITADA belgilanadi** (`WorkshopLocationPicker`, Leaflet +
OpenStreetMap — mijoz joylashuvi bilan bir xil kutubxona): nuqta bosiladi
yoki suriladi, doira jonli chiziladi. Kenglik/uzunlik maydonlari ATAYLAB
yo'q — avval shunday edi va foydalanuvchi «judayam sodda» deb rad etgan:
rahbar koordinatani bilmaydi, binosini esa xaritadan taniydi.

**Kechikish soat va daqiqa bilan** (`durationText`): «111 daqiqa
kechikdingiz» emas, «1 soat 51 daqiqa». Natija ekranining yo'nalishi oyna
OCHILGANDA muzlatiladi — belgilangach `next` almashadi va sarlavha
«Ishdan ketdim» bo'lib qolardi (foydalanuvchi sinovda ko'rgan).

**Qo'lda tuzatish sababi HAR VAQTNING o'zida** (`check_in_meta.note` /
`check_out_meta.note` + kim va qachon; `AttendanceEditInfo`). Kelish va
ketish — ikki alohida hodisa: ertalab «belgilashni unutgan», kechqurun
«telefoni o'chgan». Dastlab yozuvda BITTA umumiy izoh edi va ikkinchi
tuzatish birinchisining sababini o'chirib yuborardi (foydalanuvchi topgan).
Sabab faqat O'ZGARGAN vaqtga yoziladi, shuning uchun telefonda belgilangan
kelish, ketish qo'lda kiritilganda «qo'lda» bo'lib qolmaydi. Tuzatish
oynasi qaysi vaqt o'zgarganini biladi va savolni shunga beradi; hech narsa
o'zgarmagan bo'lsa saqlanmaydi. Umumiy `note` endi faqat kelmagan kunniki
(eski yozuvlardagi izoh zaxira bo'lib o'qiladi).

**TARIX — faqat qo'shiladi** (`attendance_events`, `logEvent`). Yozuv
(`attendance_records`) faqat JORIY holatni saqlaydi: rahbar vaqtni qo'lda
tuzatsa, xodim o'zi belgilagan vaqt izsiz almashardi (foydalanuvchi
topgan). Endi davomatni o'zgartiradigan HAR yo'l hodisa yozadi — KIM,
NIMANI, NIMADAN NIMAGA (`before` / `after`), sabab va surat:
`check_in`, `check_out`, `check_out_undone` (xodimning o'zi), `manual`,
`absence`, `removed` (qo'lda), `review_approved` / `review_rejected`.
- Yozuvga FK YO'Q: yozuv o'chirilsa ham tarix qoladi (xodim + kun bo'yicha).
- **Surat HODISAGA tegishli** (`photo_id`), yozuvning tomoniga emas: vaqt
  qo'lda tuzatilsa joriy vaqt yonidagi «Surat» yo'qoladi (u endi o'sha
  vaqtniki emas), lekin asl belgilashning surati TARIXDA qoladi. Suratlar
  faqat muddat (90 kun) bo'yicha o'chiriladi.
- Ekranda: kalendar oynasida tanlangan kun ostidagi «O'zgarishlar tarixi»
  (yopiq turadi, ochilganda so'raladi) — vaqt, kim, «Keldi: 11:02 → 09:03».
- Yangi yozish yo'li qo'shsang `logEvent` ni chaqir — guard hodisalar
  sonini va tarix o'zgartirilmasligini tekshiradi.

**O'z davomatini o'zi tuzatmaydi** (`assertNotOwnRecord`): menejer ham
davomat belgilaydi, tuzatish huquqi bilan u o'z kechikishini o'zi o'chira
olardi. Uniki — rahbar orqali (tuzatish, joy bo'yicha qaror, jadval).
Xodim jadvali o'zgarishi nazorat jurnaliga tushadi
(`note: 'attendance_schedule'`).

**Manba maydoni** (`check_in_source`): `phone | kiosk | device | manual`.
`device` — tashqi apparat (Hikvision va h.k.) uchun band qilingan, hali
ulanmagan: yangi kirish eshigi qo'shilganda tabel, kechikish va boshqa
hamma narsa o'zgarmaydi.

**UI:** `/attendance` — xodimga «Mening davomatim» (karta + oy), rahbar
va menejerga «Bugun» va «Tabel». «Sozlamalar → Davomat»
(`?tab=attendance`). Menyu bandi faqat `NavFlags.attendance === true` da —
bayroqni uzatmaydigan mijozda (mobil: ekrani hali yo'q) chiqmaydi. Umumiy
sof qatlam: `frontend/src/modules/attendance` (vaqt Toshkent bo'yicha,
brauzer mintaqasiga qaramaydi).

**«Sozlamalar → Davomat» — MAVZU-KARTALAR, qisqa matn** (`Section`).
Avval bitta «Qoidalar» kartasi edi: chapda uzun izoh, o'ngda boshqaruv, tepada
esa pastdagini takrorlaydigan chiplar; foydalanuvchi: «ortiqcha so'zlar,
to'liq qayta ko'rib chiq». Endi har mavzu alohida karta — belgi, nom, BITTA
qator izoh, ostida boshqaruv: holat → belgilash usuli → ish vaqti (+ bayram
kunlari) → sex joyi → ish haqi → qurilmalar → xodimlar. Qoidalar:
- kerak bo'lmagan karta CHIZILMAYDI: «Sex joyi» faqat telefon usuli yoniq
  bo'lsa, «Qurilmalar» (ichida qayta qarash oralig'i) faqat qurilma usulida;
- ikki holatli tanlov — o'chirgich + o'zgaruvchan matn EMAS, ikki qatorli
  tanlov (`ChoiceRow`: «Joy mos kelmasa» → rad etiladi / rahbar ko'rib
  chiqadi);
- lavozim chiplari: tanlangani to'q va belgili, tanlanmagani hoshiyali
  (avval kulrang fonda kulrang edi — farqi bilinmasdi);
- sarlavha kartasida faqat HARAKAT talab qiladigan ogohlantirish;
  «Yuzlarni kiritish» pastdagi xodimlar jadvaliga olib boradi (yuz o'sha
  yerda kiritiladi).
Yangi sozlama qo'shsang o'z kartasiga, bitta qator izoh bilan.

**«Xodimlar jadvali» kartasida raqamlar — BOSILADIGAN CHIP, jumla emas.**
Avval sarlavha ostida «12 xodimdan davomat so'raladi · 1 tasida shaxsiy
jadval · 1 tasi ozod» turardi: raqamni ko'rib, kimligini qatorlardan ko'z
bilan izlash kerak edi, eng kerakli raqam — yuzi kiritilmaganlar — esa
umuman yo'q edi. Endi: «Hammasi · Yuzi kiritilmagan (sariq) · Shaxsiy
jadval · Joyi tekshirilmaydi · Davomatdan ozod» — bosilsa jadval faqat
o'shalarni qoldiradi, 0 bo'lgan chip chizilmaydi. Tepadagi «Yuzlarni
kiritish» havolasi shu filtrni yoqib jadvalga olib boradi. Ism qidiruvi
va lavozim tanlovi BITTA qatorda va faqat xodim 8 tadan ko'p bo'lsa
(`STAFF_SEARCH_MIN`) — kichik sexda ular bo'sh joy egallaydi, xolos.

**Ikkinchi tab nomi — «Oy bo'yicha», «Tabel» EMAS.** «Tabel» —
buxgalteriya/kadrlar atamasi (табель учёта рабочего времени); sahifadan sex
rahbari foydalanadi, va «Bugun | Tabel» juftligi bir xil o'qilmasdi (biri
vaqt, biri hujjat nomi). Foydalanuvchi so'ragan, kelishilgan. Kodda kalit
avvalgidek `timesheet` (`?view=timesheet`) — faqat ko'rinadigan nom
o'zgargan. Quyidagi matnda «Tabel» deb yozilgan joylar shu tabni anglatadi.

**«Bugun» va «Tabel» — XULOSA va SO'Z, diagramma EMAS (MUHIM).** Uch marta
qayta chizilgan, har safar foydalanuvchi rad etgan:
1. besh ustunli jadval («—» to'la kataklar) + 31 ustunli nuqtalar to'ri —
   «judayam xunuk va tushunarsiz»;
2. rangli kun chizig'i, ulush chizig'i, filtr tugmalari + har xodim
   qatorida alohida kunlar tasmasi — «sariq-yashil narsalarni
   tushunmayapman, har birida alohida kunlar chalkashtiryapti, elementlar
   ko'payib ketgan».
Qaytarma. Hozirgi shakl:
- **Xulosa kartasi ikkala tabda BITTA** (`AttendanceVerdictCard` +
  `PeriodSwitcher`): tepada davr tanlovi (ramkali `‹ | nom | ›`), ostida
  holat ikonkasi bilan xulosa — ODDIY sarlavha o'lchamida. Avval xulosa
  `3xl` harfda edi, strelkalar esa matnga yopishib turardi; foydalanuvchi
  «yozuvlar juda katta, tartib yo'q» degan.
- **Raqamlar xulosa OSTIDA, `MetricCard` kataklarida** — matnga `·` bilan
  tizilmaydi (foydalanuvchi so'ragan). «Bugun»: Keldi / Kechikdi / Erta
  ketdi / Kelmadi + bugun «Hali kelmagan», o'tgan kunda «Ketish
  belgilanmagan» (`todayMetrics`). «Tabel»: to'rt kamchilik turi, har
  birida «N xodimda» (`monthMetrics`). Nol ham chiziladi (kulrang) —
  kataklar joyi sakramasin. Kataklar xulosa sanagan AYNAN o'sha turlarni
  sanaydi: ilgari «6 tasida kamchilik bor» ostida faqat kelmagan +
  kechikish (3 + 2) turar, erta ketgan va ketishni belgilamagan odam
  hech qayerda ko'rinmasdi. Bu — xulosaning ISBOTI, diagramma emas;
  xulosa jumlasi tepada qoladi.
- **«Bugun»:** tepada xulosa bitta jumla. Pastda BITTA jadval (Xodim /
  Keldi / Ketdi / Ishladi / Izoh), ichida HOLAT bo'yicha bo'lim
  sarlavhalari (`ATTENDANCE_GROUPS`, `attendanceGroup`): rahbardan amal
  kutayotganlar birinchi va amal QATORNING O'ZIDA («Tasdiqlash», «Sabab
  qo'yish», «Vaqtni kiritish»). Vaqti yo'q qatorda (kelmagan, sababli, dam
  olish) uchta bo'sh katak o'rniga BITTA jumla (`colSpan`) — birinchi
  jadval aynan «—» ga to'lgani uchun rad etilgan. Bo'limlar alohida karta
  bo'lgan oraliq variantda matn ekran o'rtasida suzib qolardi; ustunlar
  bir chiziqda bo'lgani ma'qul topildi. Alohida filtr, chiziq va holat
  belgisi YO'Q.
- **Ketishi belgilanmagan kun — oyna FAQAT ketish vaqtini so'raydi**
  (`AttendanceEditTarget.focus = 'checkout'`): sarlavha «Ketish vaqtini
  kiritish», tepada BITTA kun kartasi (ism · sana, ostida ikki katak:
  «Keldi 09:25 · Telefonda» fakt va «Ketdi — : — · belgilanmagan» —
  kiritilgach shu katak to'ladi),
  bitta maydon (kursor shu yerda), tez tanlov «Ish tugashi — 18:00»
  (xodim jadvalidan; majburlanmaydi) va sabab maydoni darrov ko'rinadi.
  Umumiy oyna «Boshqa narsani tuzatish» ortida. Avval «Vaqtni kiritish»
  umumiy oynani ochardi: «Keldi/Kelmadi» tanlovi va kelish maydoni
  birinchi turar, kerakli bo'sh maydon ikkinchi o'rinda, sabab esa
  yashirin edi. Barchaga birdan «18:00» qo'yish ATAYLAB YO'Q — ish soatini
  tizim o'zi to'qib chiqargan bo'lardi (ish haqi shunga bog'liq).
- **Oy kamchiliklari — CHIP, rangli matn emas** (`MonthNoteChips`:
  yumshoq fon + rangli nuqta). Avval «2 kun kelmadi  1 kun ketishi
  belgilanmagan  1 kun sababli» bo'shliq bilan tizilgan rangli matn edi —
  qayerda biri tugashi bilinmasdi (foydalanuvchi: «dizayn jihatidan
  yoqmayapti»). «Oy bo'yicha» JADVALIDA ustuni bor sonlar (kelmagan,
  kechikish, erta ketish) chipda TAKRORLANMAYDI (`IN_COLUMNS`) — faqat
  ustunsiz kamchiliklar; xodim oynasi va «Mening davomatim» da hammasi.
- **«Bugun» dan kun TO'LIQ ochiladi** (`PersonDayDialog`): xodim ismi,
  qator menyusidagi «Kunni to'liq ko'rish» va «Yuz mos kelmagan urinish»
  belgisi — «Oy bo'yicha» dagi AYNAN o'sha oynani shu kun tanlangan holda
  ochadi (vaqt, usul, joy va xarita, surat, sabab, tarix). Ilgari jadvalda
  faqat qisqa ma'lumot bor edi va to'liq ko'rish uchun boshqa tabga o'tib,
  xodimni qayta izlash kerak edi (foydalanuvchi: «to'liq imkoniyat yo'q»).
  Ikkinchi nusxa YOZILMAGAN — oy ma'lumoti olinib, o'sha komponent ochiladi.
- **«Tabel»:** tepada oy xulosasi (`monthVerdict`), keyin har xodimga
  BITTA qator: oyi so'z bilan (`personMonthNotes`) va to'rt raqam (kelgan
  kun, kechikish, kelmagan, ishlangan vaqt). Kamchiligi borlar tepada.
  Kunlar ro'yxatda YO'Q: qator bosilsa xodimning oyi ODDIY KALENDAR bo'lib
  ochiladi (`AttendanceMonthDialog`). Shakli xodim sahifasidagi «Ishlagan
  kunlari» kalendari (`WorkerActivityDaysCard`) bilan BIR XIL — ixcham
  to'ldirilgan kataklar, bugun burchakdagi nuqta bilan; kun tanlanadi,
  ostida nima bo'lgani so'z bilan chiqadi va «Tuzatish» tugmasi turadi.
- **Dam olish kunini TUZATISH mumkin, lekin faqat «keldi»** (oyna:
  `offDay` → «Keldi/Kelmadi» tanlovi o'rnida «Dam olish kuni — xodim
  kutilmagan. Kelib ishlagan bo'lsa, vaqtini kiriting»; server:
  `upsertManual` dam olish/bayram kunida `absenceKind` ni rad etadi).
  Kelganini yozish kerak — dam olish kuni ham ishlanadi va u kun tabelda
  va «faqat ishlagan kuni» maoshda ko'rinsin. «Kelmadi» esa ma'nosiz edi
  va oy hisobida soxta kelmagan kun hosil qilardi. Holatdan ALOHIDA
  `workDay` maydoni bor: dam olish kuni kelgan odamning holati «keldi»,
  lekin kun baribir dam olish kuni.
- **Dam olish kuni kalendarda CHIZIQLI fon bilan** (`OFF_CLASS`), bayram —
  ostida ko'k nuqta; ikkalasi legendada. Ilgari dam olish kuni kelajak
  kunlar bilan bir xil so'nik raqam edi va «ishlanmaydigan kunmi yoki hali
  kelmadimi?» degan savolga javob yo'q edi (foydalanuvchi ko'rsatgan).
  To'liq rang EMAS: rangli katak — hukm, dam olish esa jadval. Dam olish
  kuni ishlagan bo'lsa, oddiy «keldi» katagi chiziladi.
- **Kalendar va tarix BITTA komponent** (`AttendanceMonthCalendar`,
  `AttendanceHistoryList`): rahbarning tabel oynasi ham, xodimning «Mening
  davomatim» sahifasi ham shuni ishlatadi — farqi faqat `viewer`
  (`manager`: tuzatish va suratlar; `self`: faqat o'qish). Xodim sahifasi
  avval sanalar ro'yxati edi («judayam yomon» deb rad etilgan).
- **Tanlangan kun ikki blok:** «hozir qanday» (Keldi / Ketdi / Ishladi,
  har vaqt yonida o'z usuli va sababi) va ALOHIDA «O'zgarishlar tarixi».
  Tarix kun kartasining ichida turganda «tartibsiz» ko'ringan. Tarix —
  vaqt chizig'i: soat, nuqta (yashil — o'zi, sariq — qo'lda, qizil —
  o'chirish/rad), KIM nima qilgani bitta jumla; takror yo'q (xodim o'zi
  belgilaganda vaqt qayta yozilmaydi, o'chirishda bitta chizilgan qator).
  Qo'lda o'zgartirilgan kunda tarix darrov ochiq.
- **Kun kartasidagi vaqt qatori — tartibi bir xil** (`DayDetail` → `line`):
  yorliq | vaqt chapda va amallar («Xarita», «Surat» — bir xil neytral
  chip) O'NGDA; ostida to'liq kenglikda usul · joy, qo'lda tuzatish sababi
  va oxirida hukm belgisi (kechikdi — «Keldi» qatorida, erta ketdi —
  «Ketdi» qatorida). Avval hammasi bitta satrga tizilib, sig'maganda
  tartibsiz o'ralardi («har xil joylashtirilgan, juda xunuk»). Amallarni
  alohida ustunga qo'yma — matnni siqib, ikki qatorga bo'ladi.
- **Xodimning bugungi kartasi** (`AttendanceMyCard`): holat bitta jumla,
  yagona katta amal va uch ko'rsatkich (Keldi / Ketdi / Ishladi).
- **Rol — rangli belgi** (`PersonCell` / `roleToneClass`), ism ostidagi
  kulrang matn emas: loyihadagi boshqa ro'yxatlar bilan bir xil.
- **Sanoq boshlanmagan kun** (`trackedFrom` dan oldin) «hech kim
  kutilmaydi» EMAS: «Davomat bugun yoqildi — sanoq ertadan boshlanadi».
  Yoqilgan kundan oldinga varaqlanmaydi, o'sha kuni «kechikdi» hukmi ham
  yozilmaydi (`mark` → `counted`).
Ekranni o'zgartirganda KO'RIB tekshir (xotiradagi headless usul).

**Bildirishnomalar** (`AttendanceNotifier`, mavzu `attendance`). Ikki
auditoriya, odatdagi qoida bo'yicha:
- KUZATUVCHI (rahbar va menejer, `watch: true`, «muammo» darajasi —
  o'chirish mumkin): `attendance_late`, `attendance_early_leave`,
  `attendance_absent`. Kelmaganlar BITTA ro'yxat bilan (har kishiga alohida
  xabar shovqin bo'lardi); har xodim kuniga bir marta sanaladi
  (`attAbsent:<user>:<kun>`), keyingi tekshiruvda faqat yangilar ketadi.
- QAROR kerak (darajasiz — doim keladi): `attendance_review_pending` (joy
  shubhali), `attendance_face_rejected` (yuz mos kelmadi, soatiga bitta).
- Xodimning O'ZIGA: `attendance_reminder` (ish boshlandi, belgilamagan —
  kuniga bir marta, ish boshidan 3 soat ichida),
  `attendance_checkout_reminder` (kelgan, lekin ish tugaganidan 30 daqiqa
  o'tib ham ketishi belgilanmagan — kuniga bir marta, `checkoutReminderDue`;
  tungi smenada yo'q; matn buyruq emas: «Ishni tugatgan bo'lsangiz…» —
  odam ortiqcha ishlayotgan bo'lishi mumkin) va `attendance_changed`
  (davomati qo'lda o'zgartirildi: kim va nega).
- Eslatma va «kelmadi» VAQTDAN kelib chiqadi (`scanAbsences`, har 5
  daqiqa) — navbatdan emas, o'z `claim` kaliti bilan. «Kelmadi» xabari
  ruxsatdan 30 daqiqa keyin: odam yo'lda bo'lishi mumkin.
- Xabar yuborilmasa AMAL YIQILMAYDI (`send` xatoni yutadi) — davomat
  allaqachon yozilgan. Xodim o'zi haqidagi kuzatuvchi xabarini olmaydi.
- **Xodim — LAVOZIM + ISM** (`employeeRole` + `employee`, renderer
  `actorText` bilan; Telegram/push `actorLabelUz`). Kechikish/erta
  ketishda JADVAL ham aytiladi: «Keldi: 09:25 · Ish boshlanishi: 09:00».
- **Kelmaganlar — RO'YXAT, vergul emas** (`data.people: [{name, role}]` →
  `peopleLines`, ko'pi bilan `NOTIFICATION_PEOPLE_MAX`, qolgani «… va
  yana N kishi»). Avval ismlar vergul bilan bitta xatboshiga tizilardi
  (foydalanuvchi ko'rsatgan). `data.people` umumiy: odamlar ro'yxati
  bo'lgan yangi xabar ham shu maydonni ishlatsin. Belgilamasdan
  ishlayotgan odam ro'yxatga KIRMAYDI (`workedUnmarked`).

**Yuz MOS KELMAGAN urinish yoziladi** (`recordRejectedAttempt`, tarixda
`face_rejected`): kimdir xodimning hisobidan (telefonda) belgilashga
uringan. Faqat XAVFSIZLIK sababida
(`isSecurityReject`) — sifat xatosi («yuz topilmadi») yozilmaydi.
Hozir faqat TELEFONDA: qurilmada ism tanlash yo'q, ya'ni tanilmagan yuz
kimning nomidan urinayotgani noma'lum. Kadr
dalil bo'lib saqlanadi (bir akkauntga kuniga 5 tagacha), «Bugun» jadvalida
qizil belgi chiqadi va u o'sha kunning tarixiga olib boradi
(`?view=timesheet&user=&date=`).

**Xodim O'Z tarixini ko'radi** (`GET /attendance/me/day-history`,
«Mening davomatim»da kun bosilganda): kim, qachon, nimani o'zgartirgan va
nega. Suratlar berilmaydi — ular rahbar va menejer huquqi.

**Bayram kunlari** (`rules.holidays`, «Sozlamalar → Davomat»): sana va nom,
butun korxonaga. Bu kuni hech kim «kelmadi» deb sanalmaydi, kelgan odam
kechikkan hisoblanmaydi (`isWorkDay` bayramni ham tekshiradi). O'zbekistonning
sanasi qat'iy bayramlari bitta tugma bilan qo'shiladi (`UZ_FIXED_HOLIDAYS`,
backend va frontendda bir xil — guard solishtiradi); Ramazon va Qurbon hayiti
har yili ko'chgani uchun AVTOMATIK EMAS, qo'lda kiritiladi.

**Qurilma obuna holatiga bo'ysunadi.** `kiosk/*` ochiq (`@Public`)
marshrut, ya'ni `CompanySubscriptionGuard` uni o'tkazib yuboradi — shuning
uchun `AttendanceKioskService.context` o'zi `companyAccess.getSnapshot`
ni tekshiradi: obuna to'liq bo'lmasa (`FULL` emas) tanish va yozish 402
bilan to'xtaydi, telefondagi belgilash bilan BIR XIL qoida. Avval faqat
korxona faolligi tekshirilardi va obunasi tugagan korxona qurilmasi
yozishda davom etardi.

**Jadval ustuni — HAMMA qatorda bir xil shakl** (sozlamalardagi xodimlar
jadvali, xodim sahifasi): amaldagi vaqt va kunlar (`weekdaysText` —
«Du–Sha», uzilganda «Du, Chor, Ju»). Korxona jadvalidagilar so'nik;
shaxsiy jadvalda «shaxsiy» belgisi va faqat FARQ qilgan qism to'q
(`scheduleDiff`). «Shaxsiy jadval» filtri ham shu qoida bilan sanaydi.
Ilgari bir qatorda vaqt+kunlar, boshqasida faqat vaqt, qolganida
«Korxona jadvali» so'zi turardi (foydalanuvchi ko'rsatgan).

**Xodim sahifasida ham** (`/users/:id`): «Davomat» tabi
(`UserAttendancePanel` — rahbar va menejer; davomat yoqilganda) — xodimning
qoidalari (ish vaqti, joy tekshiruvi, yuzi) «Tahrirlash» bilan
(`AttendanceScheduleDialog`) va oyi (`AttendanceMyMonth person=` — «Oy
bo'yicha» dagi o'sha kalendar, tuzatish bilan). Ma'lumot
`GET /attendance/staff/:userId` dan: korxona sozlamalari faqat rahbarga
ochiq, menejer esa jadvalni tahrirlaydi. Profil tabida `UserFaceCard`
(faqat rahbar, `useStaffFace` oynalari). Ilgari xodim haqida savol
tug'ilganda davomat va yuzni boshqa bo'limlardan izlash kerak edi.
«Ishlagan kunlari» (Natijalar) bilan davomat kalendari BIRLASHTIRILMAYDI:
biri «qaysi kun ish haqiga sanaldi», ikkinchisi «qachon keldi-ketdi».

**Hali qilinmagan:** mobil ilova ekrani (menyu bandi mobilda chiqmaydi —
`NavFlags.attendance` uzatilmaydi), tabelni Excel'ga chiqarish, tushlik
tanaffusi (ishlangan vaqtdan ayirilmaydi), tashqi apparat (`device`).

Guardlar: `common/settings/attendance-rules.spec.ts`,
`modules/attendance/attendance-flow.spec.ts` (backend),
`modules/attendance/attendance.spec.ts` (frontend).
