# Buyurtma jurnali va bildirishnomalar

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Buyurtma tarixi (jurnal) — yozish qoidalari

`order_activity_logs` — nizoda dalil bo'ladigan yozuv. Har bir yozuv uch savolga
javob bersin: **KIM, NIMANI, NIMADAN NIMAGA.**

- **Status o'zgarishi qo'lda yozilmaydi.** Buyum darajasida `moveOrderItems`,
  buyurtma darajasida `syncOrderStatus` avtomatik yozadi (`ORDER_STATUS_CHANGED`,
  `fromStatus`/`toStatus` bilan). `syncOrderStatus(orderId, user)` — aktyorni
  uzatishni unutma, aks holda «kim» noma'lum qoladi.
- **O'zgarishlar yagona shaklda:** `metadata.changes = { maydon: { from, to } }`,
  `common/utils/field-diff.util.ts` dagi `diffFields` orqali. Faqat yangi
  qiymatni yozma — tarixdan foyda qolmaydi. Frontend uni bitta umumiy renderer
  bilan chizadi (`utils/order-changes.ts`), maydon nomlari
  `orderDetail.changeFields.*` dan.
- **Hodisa turi aniq bo'lsin.** Mijoz qabul qilmagani `RETURNED_FROM_DELIVERY`,
  qayta yuvishga qaytgani `RETURNED_FOR_REWASH` — ularni `INTAKE_PENDING` deb
  yozma (shu xato tufayli bildirishnoma shoxlari o'lik qolgan edi).
- **Tranzaksiya:** biznes o'zgarishi tranzaksiyada bo'lsa `log(input, manager)`
  bilan yoz — aks holda rollback'da soxta yozuv qoladi.
- **Saqlash:** buyurtma tarixi `order_history_retention_days` bilan boshqariladi,
  standart **0 = cheksiz**. Nazorat jurnallarining `audit_retention_days` idan
  ataylab alohida.

- **IP/qurilma qo'lda uzatilmaydi.** `TenantInterceptor` uni so'rov boshida
  `TenantContext` ga qo'yadi, `log()` o'zi o'qiydi. Ular **faqat** admin
  «Nazorat jurnali → Buyurtmalar» sahifasida ko'rinadi — `findByOrderId`
  ularni javobdan olib tashlaydi, chunki buyurtma tafsiloti hamma rolga ochiq.

**Guard:** `notification-activity-coverage.spec.ts` — bildirishnoma routeri
kutayotgan hodisa haqiqatan yozilishini tekshiradi (o'lik shox bo'lmasin).

**Yangi hodisa turi MIGRATSIYAGA ham yozilsin (MUHIM).** `activity_type` —
Postgres enum'i. Lokal bazada `DB_SYNCHRONIZE=true` va TypeORM tipni kodga
qarab o'zi to'g'rilaydi, shuning uchun migratsiyani unutish ishlab
chiqishda BUTUNLAY sezilmaydi; migratsiya bilan ko'tarilgan bazada esa
qiymat yo'q va hodisa yozilishi INSERT bosqichida yiqiladi, ya'ni AMAL
bajarilmaydi (log yozilmasligi bilan cheklanmaydi — tranzaksiya orqaga
qaytadi). Aynan shu sababdan `order_item_lost`, `order_item_found`,
`order_item_not_arrived`, `order_item_extra_arrived`,
`order_item_cancelled`, `payment_refunded`, `priority_changed`,
`on_site_rewash_requested` va `domain_audit` dagi `subscription`
production'da ishlamas edi — ular `1790900000000-EnumValueBackfill` bilan
qo'shildi. Shakl: `ALTER TYPE ... ADD VALUE IF NOT EXISTS '<kod>'`,
`down()` da O'CHIRILMAYDI (Postgres'da enum qiymatini olib tashlash mavjud
qatorlarni o'qilmas qilib qo'yadi).

**Guard:** `migrations/migration-enum-sync.spec.ts` — entity'da `enum:`
bo'lib ishlatilgan HAR BIR enum qiymatini migratsiyalar matnidan qidiradi
va topilmasa qizil bo'ladi (faqat `OrderActivityType` emas — hamma bazadagi
enum).

### Tarixni EKRANDA ko'rsatish

Jurnalga yozilgan hodisa avtomatik o'qiladigan bo'lib qolmaydi — matn
frontendda yoziladi. `OrderActivityType` ga yangi qiymat qo'shsang **uch
joyni** ham yangila, aks holda ekranda xom kalit (`order_item_lost`)
chiqadi:

1. `frontend/src/modules/orders/utils/order-activity.ts` →
   `describeOrderActivity` da `case` (tafsilotli matn: KIM, NIMANI,
   NIMADAN NIMAGA). Zaxira sifatida `default` shoxi
   `auditHub.orders.activity.<type>` nomiga tushadi — ya'ni qisqa nom
   BARCHA turlar uchun **majburiy**, tafsilotli matn esa ixtiyoriy.
2. `frontend/src/i18n/locales/*` — **to'rtala tilda**:
   `orderDetail.activity.*` (tafsilot) va `auditHub.orders.activity.*`
   (jurnal ustunidagi qisqa nom).
3. `frontend/src/components/orders/activity-type-icon.ts` — ikonka
   (mobil shu faylni re-eksport qiladi).

**Qoidalar:**
- **Summa `formatMoney` bilan.** `metadata.amount` bazadan «150000.00»
  bo'lib keladi; xom holda «To'lov qabul qilindi: 150000.00» chiqadi.
  Shu uchun `moneyLabel()` ishlat.
- **Ixtiyoriy qism — `segment()` bilan** (` · sabab: …`). Ma'lumot
  bo'lmasa qism butunlay tushib qoladi, ya'ni har kombinatsiya uchun
  alohida kalit yozish shart emas.
- **Yo'q ma'lumot haqida gapirma.** Buyurtma yaratilganda buyum hali
  kiritilmagan bo'lishi ODATIY (haydovchi olib keladi), shuning uchun
  «0 ta buyum» yozilmaydi — `orderCreatedEmpty` ishlatiladi.
- **Sana `order-changes.ts` dagi `DATE_FIELDS` ga qo'shilsin**, aks holda
  `metadata.changes` da xom ISO satri ko'rinadi.

**Guard:** `frontend/src/modules/orders/utils/order-activity-coverage.spec.ts`
— backenddagi enum'ni o'qiydi, har bir turni haqiqatan CHIZIB ko'radi va
xom kalit, bo'sh matn yoki to'ldirilmagan `{{parametr}}` qolsa qizil
bo'ladi; qisqa nom to'rtala tilda borligini ham tekshiradi.
`npm test` va `npm run build` da ishlaydi.

## Bildirishnoma mavzulari — to'liqlik qoidasi

Har bir yuboriladigan bildirishnoma «Sozlamalar → Bildirishnomalar» sahifasidagi
biror **mavzuga** tegishli bo'lishi SHART (`notification-topics.ts`).

Mavzuga bog'lanmagan tur ikki joyda o'lik qoladi: korxona uni o'chira olmaydi va
`maybeSendStaffTelegram` uni Telegramga **umuman yubormaydi**
(`topicForType` null qaytarsa darhol chiqib ketadi).

**Yangi bildirishnoma qo'shsang, uchalasini ham qil:**
1. `TOPIC_BY_TYPE` ga `type → mavzu` qo'sh (mos mavzu bo'lmasa yangisini yarat).
2. Mavzuning `examples` ro'yxatiga tavsif qo'sh. **`id` majburiy** — tarjima shu
   kalitga bog'lanadi (`notificationSettings.examples.<id>`).
3. **To'rtala tilda** yoz (`i18n/locales/*`): yangi mavzu uchun
   `notificationSettings.topics.<key>`, har bir misol uchun
   `notificationSettings.examples.<id>.{text,who,when}`.
   Ikonka: `NotificationBell.tsx` `TYPE_ICON`, emoji: `notification-emoji.ts`.

**`t()` da `defaultValue` YO'Q.** Loyihaning i18n'i o'z implementatsiyasi
(`i18n/useTranslation.ts`) — tarjima topilmasa **kalitning o'zini** qaytaradi.
`t(key, { defaultValue })` yozish zaxira bermaydi, ekranda xom kalit chiqadi
(«notificationSettings.topics.quality» shu sababli ko'rinib qolgan edi).
Zaxira kerak bo'lsa qiymatni kalit bilan solishtir.

**Guard:** `notification-topics-coverage.spec.ts` — (a) routerdagi har bir
`type: event.activityType` shoxi, aniq yozilgan `type: '...'` va mijozga
yuboriladigan `customer_*` mavzular xaritada borligini, (b) har bir misolda `id`
borligini, (c) **to'rtala lokal faylda** mavzu nomi va misol tarjimasi borligini
tekshiradi.

## Shaxsiy bildirishnoma sozlamasi — KUZATUVCHI nusxasi

Rahbarga «haydovchi buyurtmani oldi» kabi oddiy jarayon xabarlari kun bo'yi
yog'ilib, muhimlari ko'milardi; korxona sozlamasi esa yordam bermasdi —
mavzuni o'chirish uni BAJARUVCHIDA ham o'chiradi. Shuning uchun ikkinchi
qatlam bor: har xodimning o'z sozlamasi, lekin faqat KUZATUVCHI nusxasiga.

**Yagona manba:** `notifications/notification-levels.ts`
(`WATCH_LEVEL_BY_TYPE`, rol defaultlari `ROLE_DEFAULTS`). Saqlash:
`users.notification_prefs` (JSONB, `select: false`) — faqat defaultdan FARQ
qiladigan darajalar; bo'sh = rol defaulti (default yaxshilansa tegilmagan
odamlarda o'zi yangilanadi).

| Daraja | Misol | Rahbar | Menejer | Operator / kassir |
|---|---|---|---|---|
| (ro'yxatda YO'Q) — qaror kerak | kechish so'rovi, pul topshirildi, kassa farqi, shikoyat, xavfsizlik | doim | doim | doim |
| `problem` | buyum kelmadi/yo'qoldi, qaytdi, tezkor qotdi, va'da o'tdi | yoniq | yoniq | yoniq |
| `workshop` | sexga keldi, yuvildi, qadoqlandi, omborga qo'yildi | o'chiq | yoniq | yoniq |
| `routine` | haydovchi oldi, yetkazdi, to'lov, buyurtma yopildi, eslatmalar | o'chiq | o'chiq | yoniq |

- **`RoutedNotification.watch`** — «bu nusxa kuzatuvchiga». Routerda
  `addWatchers(result, ids, base, doers?)`, schedulerda `watch: true`.
  Filtr BITTA joyda: `NotificationsService.deliver` → `personalChannels`.
  Belgisiz nusxa (bajaruvchi) va darajasiz tur HECH QACHON filtrlanmaydi —
  o'z vazifasi haqidagi xabarni o'chirish ishni to'xtatardi.
- **Bir odam ham kuzatuvchi, ham bajaruvchi bo'lishi mumkin** (menejer sexga
  qabulni o'zi qiladi; rahbar yo'qotishni hal qiladi). `addWatchers` ning
  `doers` parametri shuning uchun: ro'yxatdagi bajaruvchiga belgi QO'YILMAYDI.
- **Ekranda ikki o'chirgich emas, bitta tanlov:** «O'chiq / Faqat ilovada /
  Telefonga ham» (telefon = push + Telegram). «Ilovada o'chiq, telefonga
  yoniq» ma'nosiz holat — server ham uni o'chiradi (`sanitizeWatchPreferences`).
- Korxona sozlamasi ustidan CHEGARA bo'lib qoladi: korxona o'chirgan mavzu
  shaxsiy sozlama bilan yoqilmaydi.
- Sozlama faqat kuzatuvchi rollarga ko'rsatiladi (`canTuneWatchNotifications`:
  rahbar, menejer, operator, kassir). UI: «Sozlamalar → Bildirishnomalarim»
  (`?tab=my-notifications`, `MyNotificationsTab`; menyuda nom QISQA — to'liq
  «Mening bildirishnomalarim» tor ustunda kesilib qolardi, u faqat sarlavhada), mobil
  `app/settings/my-notifications.tsx` — mobilda ham TAHRIR (telefon aynan
  o'sha yerda jiringlaydi). Umumiy sof mantiq: `modules/notifications/watch-levels.ts`.

**Yangi bildirishnoma qo'shsang:** operator/rahbar ro'yxatiga ketadigan
nusxani `addWatchers` bilan yoz va turni `WATCH_LEVEL_BY_TYPE` ga qo'sh.
Rahbarning QARORI kerak bo'lsa — ro'yxatga QO'SHMA (u doim keladi).
Guardlar: `notifications/notification-levels.spec.ts` (routerda kuzatuvchi
ro'yxati bor har shox `addWatchers` ishlatishini manba matnidan tekshiradi),
frontend `modules/notifications/watch-levels.spec.ts`.

## Hodisa yetkazish kafolati — navbat (outbox)

Hodisadan chiqadigan ish (bildirishnoma, sifat qo'ng'irog'i, sotuv
konversiyasi) **jarayon ichidagi hodisadan** emas, **bazadagi navbatdan**
bajariladi. `order_activity_logs` ga yozuv tushganda `event_outbox` ga ham
qator tushadi — **bir tranzaksiyada**. Shuning uchun «hodisa yozildi, lekin
ish bajarilmadi» degan holat bo'lishi mumkin emas.

Qatorni ikki yo'l ishlaydi va ikkalasi ham uni ATOMAR egallaydi
(`pending → processing`), shuning uchun bir ish ikki marta bajarilmaydi:
- **tez yo'l** — `OutboxEventsListener`, commitdan darhol keyin;
- **zaxira yo'l** — `OutboxService.drainDue()`, har daqiqada.

Har ISTE'MOLCHI o'z qatorini oladi (`consumer`): bildirishnoma, sifat
qo'ng'irog'i, sotuv konversiyasi. Bittasi yiqilsa boshqasi ta'sirlanmaydi va
faqat yiqilgani qayta uriniladi.

**Yangi iste'molchi qo'shish** (`common/outbox/outbox-consumer.ts`):
1. `OutboxConsumer` ga kalit va `OUTBOX_CONSUMER_TRIGGERS` ga qaysi
   hodisalarda uyg'onishi (`'all'` yoki ro'yxat);
2. o'z modulida `OutboxHandler` ni amalga oshirib eksport qilish;
3. `OutboxModule` dagi `OUTBOX_HANDLERS` ro'yxatiga qo'shish;
4. migratsiyada `event_outbox_consumer_enum` ga qiymat qo'shish.

**Handler IDEMPOTENT bo'lishi SHART** — navbat kamida bir marta yetkazadi,
ba'zan ko'proq. Handler ichida xatoni YUTMANG: navbat uni ushlaydi, yozadi va
qayta uradi. `try/catch` bilan yutish navbatni ma'nosiz qiladi.

Xato bo'lsa qator `pending` qoladi va backoff bilan (1/5/15/60/360 daqiqa)
qayta uriniladi; urinishlar tugagach `failed` bo'lib **qoladi** (o'chmaydi).

**Amaliy qoidalar:**
- `activityLogService.log()` chaqirsang ish o'zi navbatga tushadi — qo'lda
  `emit` qilma va hodisaga yangi `@OnEvent` tinglovchi osma (u navbatdan
  tashqarida qoladi, ya'ni kafolatsiz bo'ladi).
- Xabar yetib bormasa birinchi qaraydigan joy — super admindagi **«Hodisa
  navbati»** (`/platform/outbox`): holat, urinishlar soni va oxirgi xato
  ko'rinadi, sababni tuzatgach o'sha yerdan qayta urinishga qo'yiladi.
  Ilgari bunday holat faqat logga yozilib yo'qolardi.
- Qayta urinish takror xabar yaratmaydi: `notifications.source_activity_id`
  bo'yicha qisman unikal indeks buni bazada to'sib qo'yadi. Yangi ichki xabar
  yo'li yozsang shu kalitni uzat.
- Vaqtli eslatmalar (scheduler) navbatdan O'TMAYDI — ular hodisadan emas,
  vaqtdan kelib chiqadi va o'z `claim()` kaliti bilan takrorlanmaydi.
- **Bir tekshiruvda bir odamga bir turdagi BITTA xabar** (2026-11-23,
  rahbar: «bir paytda bo'lsa ham 2 ta bo'lib kelyapti»). `scan()` xodim
  xabarlarini yig'adi (`deliverStaff`) va oxirida `batchStaffNotifications`
  (`reminder-batch.ts`) bilan birlashtiradi: bittasi o'zgarmaydi, bir nechtasi
  — `msg: 'reminder_batch'`, `batchKind`, son va ro'yxat (`data.people`:
  «№ 10 · Mijoz»); `type` va `watch` saqlanadi. Mijozga ketadigan xabar
  kutmaydi. Sifat qo'ng'irog'i — o'z yig'gichi (`followUpReminderNotification`).
  Yangi vaqtli eslatma yozsang `deliverStaff` ni chaqir va turini
  `REMINDER_BATCH_KINDS` + to'rt tilda `notif.fmt.batch.<tur>` ga qo'sh.

**Kanal holati:** Telegram real ishlaydi (platforma/korxona boti). SMS —
Eskiz.uz, Cleanet platforma hisobi (pastda «SMS — Eskiz.uz»).

## Bildirishnoma matni — KIM, QANCHA, KIMGA

Har bir bildirishnoma uch savolga javob bersin: **kim qildi, qancha pul, qaysi
mijoz.** «Haydovchi buyurtmani qabul qildi» degan xabar foydasiz — korxonada
o'nlab haydovchi bor.

- **Aktyor — LAVOZIM + ISM** («Haydovchi Bekzod Ergashev»). Tartib ataylab
  shunday: ko'z avval bosqichni ilg'aydi, keyin ismni o'qiydi. Router uni
  `resolveActor(event)` orqali bir marta yechadi va `data()` har bir xabarga
  `actorRole` + `actorName` qo'shadi — qo'lda yozish shart emas.
  Rol **bazadagi joriy roldan** olinadi (`recipients.actorById`), hodisadagi
  `performedByRole` faqat zaxira.
- **Sarlavha yoki tana?** Boshqa xodimning tugallangan ishi haqidagi xabarda
  aktyor SARLAVHADA ega bo'ladi («{{actor}} to'lovni qabul qildi»). Qabul
  qiluvchining o'z vazifasi haqidagi xabarda sarlavha buyruq bo'lib qoladi,
  aktyor esa TANAGA tushadi («{{actor}} tayinladi»).
- **Tana — `·` bilan ajratilgan faktlar:** summa · usul · mijoz · keyingi qadam.
  Frontend `·` bo'yicha bo'lib, ma'lumoti yetmagan qismni TASHLAB YUBORADI
  (`render-notification.ts` → `fillSegments`). Shu sababli har bir ixtiyoriy
  qism uchun alohida kalit yaratish shart emas, eski yozuvlar esa kesik matn
  ko'rsatmaydi. Sarlavha bo'linmaydi: to'ldirib bo'lmasa saqlangan sarlavha
  ko'rsatiladi.
- **Xom qiymat yuboring, tayyor matn emas.** `method: 'cash'` (kod), `amount`
  (raqam), `tender` (qatorlar) — nom va formatlash frontendda, foydalanuvchi
  tilida bo'ladi. Backenddagi o'zbekcha matn faqat Telegram/push uchun
  (`notification-actor.ts`: `actorLabelUz`, `moneyUz`, `paymentMethodLabelUz`).
- **Valyuta so'zi FAQAT shablonda.** Renderer `formatNumber` beradi, shablon
  esa `{{amount}} so'm` deb yozadi (ru: `сум`, en: `UZS`). `formatMoney` bu
  yerda ishlatilmaydi: u «so'm» ni o'zi qo'shadi (ekranda «10 000 so'm so'm»
  chiqadi) va uni hamma tilda o'zbekcha yozadi.
- **Son 0 bo'lsa parametr yubormang** — aks holda «0 ta buyum» chiqadi.
- **Raqamlar HODISADAN olinadi, buyurtma qatoridan emas (MUHIM).**
  `activityLogService.log()` hodisani biznes tranzaksiyasi ICHIDA yuboradi,
  tinglovchi esa buyurtmani boshqa ulanishdan qayta o'qiydi va hali commit
  bo'lmagan `paid_amount` / `waived_amount` / yangi buyumlarni KO'RMAYDI.
  To'liq to'langan buyurtma shu sababli «qarz bilan yopildi — Qarz: 142 500»
  bo'lib chiqqan edi. Shuning uchun summa, qarz va buyum soni
  `event.metadata` dan olinadi (`metaNum`, `metaCount`), buyurtma qatori faqat
  ZAXIRA (eski yozuvlar uchun). O'zgarmaydigan maydonlar — mijoz, buyurtma
  raqami — qatordan olinaveradi.
  Guard: `notification-order-closed.spec.ts`.
- **Sarlavhadagi so'z tanada takrorlanmasin.** «Sexga buyurtma keldi — qabul
  qiling» + «...qabul qiling» — ikki marta. Sarlavha nima bo'lganini, tana
  esa tafsilot va keyingi qadamni aytadi.
- **Buyurtma darajasidagi xabarda aktyor ko'rsatilmaydi.** `order_packaged`
  oxirgi buyum qadoqlanganda chiqadi, ya'ni aktyor — faqat o'sha buyumni
  qadoqlagan xodim, butun buyurtmaniki emas. Uni «qadoqlagan» deb ko'rsatish
  chalg'ituvchi, hammasini sanash esa operatorga keraksiz: u yetkazishni
  rejalashtiradi, kim qadoqlagani buyum tarixida turadi.
- **Buyruq faqat ishni BAJARADIGAN odamga (MUHIM).** Bitta hodisa ko'pincha
  ikki auditoriyaga ketadi: bosqichni bajaruvchi xodim va uni kuzatuvchi
  operator/rahbar. Ularga bir xil matn yuborilmaydi — «Tezkor buyurtma hali
  olinmadi · O'zingizga oling» rahbarning ekranida ma'nosiz turardi (u
  buyurtmani olmaydi, faqat haydovchi tayinlaydi). Nazorat varianti `_watch`
  kaliti bilan alohida yuboriladi: unda buyruq yo'q yoki nazoratchining o'z
  amali («Haydovchi tayinlang», «Nega kechikayotganini aniqlang»).
  Ro'yxatlar kesishmasin — nazoratchi ayni paytda bajaruvchi bo'lsa, unga
  faqat bajaruvchi varianti boradi. Guard: `notification-audience.spec.ts`.
- **Muddat matni sutkadan oshsa kun bilan yoziladi** — «39 soat 25 daqiqa»
  emas, «1 kun 15 soat» (`formatRemaining` — backend va frontendda bir xil).
- **Mijoz ismi HECH QACHON yorliqsiz turmaydi.** Yolg'iz «Sardor Rahimov»
  qatori xabarda «bu nima — mijozmi, xodimmi?» degan savol tug'diradi. Ism
  har doim `Mijoz: {{customer}}` shaklida, sarlavhada emas — tanada.
  Xuddi shunday son ham: «3 ta buyum» emas, «Buyumlar soni: 3 ta».
  Guard: `notification-messages-coverage.spec.ts` yolg'iz `{{customer}}` va
  yorliqsiz boshlanadigan `{{itemCount}}` segmentini rad etadi.
- **Mijoz ismi faqat kerak joyda.** Xodim mijoz bilan aloqaga chiqadigan
  xabarda (yangi buyurtma, tayinlash, yetkazish, eslatma, to'lov, qarz) —
  kerak. Sex/ombor/kassa ichidagi harakatda buyurtma raqami yetarli.

### Mijoz yo'li — faqat mijoz uchun YANGILIK bo'lgan nuqtada

Mijoz (korxona boti yoki SMS, `notifyCustomer`) oladi: haydovchi yo'lga
chiqdi (ismi va TELEFONI — rahbar qarori, `comingFacts`; yetkazishda va
ustada ham) → **buyurtma tayyor** (tirik buyumlar soni + to'lanadigan qoldiq;
o'zi oladiganga «olib ketishingiz mumkin», yetkaziladiganga «vaqtni
kelishish uchun bog'lanamiz») → yetkazish vaqti belgilandi (FAQAT vaqt
bo'lsa) / o'zgardi → yo'lda (to'lanadigan summa bilan) → yakunlandi (jami,
to'langan, qarz va TO'LASH MUDDATI kartada — «Jami» kechishdan KEYIN; qarzda «Hisobim» ga
yo'llanadi; baho tugmalari). Qarz eslatmasi ham shu shaklda (qarz + muddat
kartada). Ombor eslatmasi mijozga faqat O'ZI olib ketadigan buyurtmada.

**Qarz eslatmasi muddat QO'YILGAN kuni yuborilmaydi** (`debtDueSetToday`,
manba — nazorat jurnalidagi oxirgi `debt_due`) va «N kun oldin» ham
sozlangan SOATDA. Ilgari muddat «ertaga» qilib yopilsa «ertaga tugaydi»
eslatmasi rahbarga va mijozga yopilishdan 5 daqiqa keyin (kechasi ham)
ketardi — hozirgina kelishilgan narsa haqida.

**Olib ketish / usta kelish VAQTI belgilansa yoki o'zgarsa** (xodim tahriri —
`ORDER_UPDATED`, `changes.pickupWindow` / `onSiteScheduledAt`) mijozga xabar
(«№ 12: olib ketish vaqti belgilandi / o'zgardi», faktda vaqt), faqat buyum hali
olinmagan bo'lsa (2026-11-22; ilgari jim edi). «So'rovingiz bo'yicha buyurtma
ochildi» xabarida kelishilgan vaqt ham turadi; so'rov natijasi va shu xabar
Kabinet «Xabarlar» ida ham (`kind: 'request' | 'opened'`).
**Bekor qilish, bajarilmagan tashrif, pul qaytarish** (2026-11-23; ilgari
`ORDER_CANCELLED` va `PAYMENT_REFUNDED` yo'naltirilmasdi — hech kimga xabar
yo'q edi): bekor qilinganda mijozga «№ N buyurtmangiz bekor qilindi»
(mavzu `customer_status`, xato kiritilgan buyurtmada — `entry_error` — YO'Q,
sabab mijozga aytilmaydi) va ishi QO'LIDA bo'lgan maydon xodimiga (olib
ketishgacha haydovchi, yetkazishdagi haydovchi, joyida — usta)
`order_cancelled_field` «borish shart emas»; haydovchi «Bajarilmadi»
(mijoz topilmadi) desa — mijozga «haydovchimiz sizni topa olmadi, bog'lanamiz»
(`customer_pickup`); pul qaytarilsa — summa bilan (`customer_status`).
Mijoz Click orqali o'zi to'lasa va qarz to'lovi qabul qilinsa — tasdiq
(`customer_status`, `kind: 'paid'`); naqd to'lov yopilishda alohida xabar
OLMAYDI (yopilish xabari yetadi). Olib kelish/yetkazish «mijozning o'zi» ga
o'tsa tayinlangan haydovchiga `pickup_to_customer` / `delivery_to_customer`
(metadata `previousDriverId` / `previousDeliveryDriverId`).
Yuvuvchi/qadoqlovchi buyum jamoasidan chiqarilsa yoki qo'shilish so'rovi
rad etilsa — o'sha odamga (`washer_removed` / `washer_join_rejected`,
`packager_*`, metadata `workerId`; o'zi chiqsa xabar yo'q).
**«Buyurtma ochildi» — har qanday yo'l bilan ochilganda** (operator
telefonda, do'konda): `SalesFollowUpConversionHandler` → `notifyOrderOpened`,
bir marta (`orderOpened:<id>` belgisi); mijoz o'zi so'rov yuborgan bo'lsa
«So'rovingiz bo'yicha …», aks holda «№ N buyurtmangiz ochildi». Haydovchi
sexga topshirishni bekor qilsa — qabul qiluvchilarga `intake_handover_undone`.
Har yangi mijoz xabari uch savoldan o'tadi: mijoz uchun yangilikmi, rahbar
hal qilmagan noaniq ma'lumotni olib ketmaydimi, shovqin emasmi. Shuning uchun
ATAYLAB YO'Q:
- **«Sexga qabul qilindi»** — gilamni mijoz o'zi bergan; qabuldagi «kelmadi»
  nomuvofiqligi esa unga «2 ta buyum» bo'lib erta yetib borardi.
- **Vaqtsiz «yetkazishga tayyor»** — «tayyor» xabarining takrori.
- **Ikkinchi «tayyor»** — qayta yuvishdan keyin qayta qadoqlansa mijozga
  qayta yuborilmaydi (`wasReadyBefore`, jurnaldan); operatorga — yuboriladi.
- **Va'da muddati o'zgargani** — muddat mijozga aytilmaydi.

- Faktlar KARTADA (`customerFacts` → `fact`/`card`), ikki tilda alohida
  yig'iladi — sana va valyuta ham tilga bog'liq. SMS'da bitta qator.
- **«Buyurtma tayyor» `ORDER_STATUS_CHANGED` (sex bosqichidan → `packaged`,
  `becameReady`) dan chiqadi, buyum hodisasidan EMAS.** `moveOrderItems` har
  buyumga hodisa yozadi va navbat ularni commitdan keyin ishlaydi: buyum
  hodisasida tekshirilsa birga qadoqlangan N buyum N ta xabar berardi.
  Ilgari mijozga bu xabar umuman yo'q edi (faqat operatorga).
- Botga ulanmagan mijozga SMS faqat korxona yoqqan bo'lsa va faqat to'rt
  shablonda (pastda «SMS — Eskiz.uz»).
Guard: `notifications/notification-customer-journey.spec.ts`.

**Yangi matn qo'shsangiz ikkalasini qiling:**
1. Kalitni `notifications/notification-messages.ts` (`NOTIFICATION_MESSAGE_KEYS`)
   ga qo'shing — router faqat shu turdagi kalitni yubora oladi (TypeScript).
2. `frontend/src/i18n/locales/*` → `notif` blokiga **to'rtala tilda** yozing.

**Guard:** `notification-messages-coverage.spec.ts` — har bir kalit to'rtala
tilda borligini, sarlavhasi borligini va lokal faylda o'lik (hech kim
yubormaydigan) kalit qolmaganini tekshiradi. Schedulerdagi `msg:` qiymatlari
ham ro'yxat bilan solishtiriladi. Bundan tashqari shablonni namuna qiymatlar
bilan TO'LDIRIB ko'radi va yonma-yon takrorlangan so'zni («so'm so'm») hamda
noma'lum `{{parametr}}` ni tutib qoladi; renderer `formatMoney` ishlatmasligini
ham tekshiradi.
