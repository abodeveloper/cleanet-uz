# Buyurtma — tur, muddat, ro'yxat, modul tuzilishi, chiqib ketish, jurnal vaqtlari

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Buyurtma turi, shoshilinch va va'da muddati

Ilgari `orders.priority` (normal/express/urgent) ikkita mustaqil tushunchani
bitta ustunda saqlardi va «standart + shoshilinch» ni ifodalab bo'lmasdi.
Endi ular **ajratilgan**:

- **`orders.order_type`** (`OrderType`: `standard` | `express`) — mijoz bilan
  tuzilgan shartnoma, ya'ni MUDDAT. Qabulda tanlanadi, kamdan-kam o'zgaradi.
- **`orders.is_urgent`** (bool + `urgent_reason`, `urgent_marked_at/by`) —
  dispetcherlik bayrog'i, «hozir shu bilan shug'ullaning». Turdan MUSTAQIL:
  standart buyurtma ham shoshilinch bo'ladi. Sabab MAJBURIY.

**Aralashtirmang:** shoshilinch muddatni o'zgartirmaydi, faqat navbatdagi
o'rnini. Mijoz bilan yangi sanaga kelishilgan bo'lsa — va'dani alohida
o'zgartirish kerak.

### Navbat tartibi — bitta manba

`common/utils/order-queue-rank.util.ts` (`queueRank` + `queueRankSql`) va uning
web/mobil oynasi `frontend/src/modules/orders/utils/queue-rank.ts`. Tartib:
**shoshilinch → kechikkan → bugun → tezkor → standart → eng yaqin muddat.**
Shoshilinch muddatdan ham oldinda — «hamma ishni qo'yib turib shuni qiling»
degani shu. Yangi ro'yxat yozsang shu funksiyani chaqir, o'z CASE'ingni yozma
(ilgari tartib uch xil joyda uch xil edi).

### Tayyor bo'lish muddati (ilgari «va'da muddati») — avtomatik

`common/utils/promise-deadline.util.ts` + `common/services/order-promise.service.ts`.

**Nomi va ma'nosi (2026-11-10, foydalanuvchi bilan kelishilgan).** `promised_at`
— gilam qachongacha qadoqlanib TAYYOR bo'lishi kerak, TOPSHIRISH muddati EMAS.
«Va'da» nomi rad etilgan: mijozga bu so'z aytilmaydi (botda «Tayyor bo'ladi»),
sanani odam emas formula qo'yadi. Ekranda «Tayyor bo'lish muddati» (ru «Срок
готовности», en «Ready-by date»); ustun nomi tarixiy. Qarz qaytarish «va'da
sanasi» — haqiqiy mijoz va'dasi, u o'zgarmaydi.
- **Tayyor = `orders.ready_at`** (`common/utils/order-ready.util.ts` →
  `nextReadyAt`, yozuvchi `syncOrderStatus`; migratsiya `1793160000000`):
  hamma tirik buyum qadoqlangan yoki keyingi bosqichda; qayta yuvishga
  qaytsa TOZALANADI (muddat yana sanaladi); `pending_intake` (mijoz qabul
  qilmay qaytgan) tayyorlikni o'zgartirmaydi. Faqat sex oqimida.
- **Tayyor buyurtmada muddat BAJARILGAN:** «Kechikkan»ga tushmaydi, muddat
  eslatmasi ketmaydi (ilgari omborda mijozni kutayotgan gilam har kuni
  «muddati o'tgan» edi). Tayyor buyurtmaning muddati — faqat kelishilgan
  yetkazish oralig'ining OXIRI; reja yo'q bo'lsa muddat yo'q. Qoida BITTA:
  backend `effectiveDeadline` (`deadline-urgency.util.ts`) = SQL
  `effectiveDeadlineSql` (`LEAST`, `ready_at`) = web/mobil
  `resolveEffectiveDeadline` (javobda `readyAt` yo'q bo'lsa holatdan).
  Ilgari TS «eng yaqini», SQL «reja bori» ni olardi va oraliq BOSHIGA qarardi.
- **«Vaqtida» = tayyor bo'lgan payt ≤ muddat**, yopilish emas: mijoz tanlagan
  kech sana sexning kechikishi emas (`business_day_stats.on_time`,
  `late_completion` tekshiruvi, yopilgan buyurtma belgisi «Vaqtida
  tayyorlandi»). Eski yozuvda `ready_at` yo'q — yopilish (zaxira).
- **Muddat tug'ilishidanoq o'tmaydi:** hisob buyum olingan paytdan oldin
  qolsa («o'sha kuni 18:00», gilam 19:00 da) — keyingi kunning o'sha soati.
- **Faqat ISH kunlari sanaladi** (`common/settings/work-calendar.ts`,
  `computePromisedAt(…, calendar)`): «3 kun» = 3 ish kuni, dam olish kuni
  olingan gilamda «o'sha kuni» — keyingi ish kuni, muddat dam olish/bayramga
  tushmaydi. Kalendar ALOHIDA EMAS — `attendance_rules.workDays/holidays`
  (davomat bilan bitta); «Sozlamalar → Ish qoidalari → Sexning ish kunlari»
  (`WorkCalendarCard`, `workCalendar` + `workCalendarTouched` — faqat shu
  ikki maydon yoziladi, `withWorkCalendar`). Hech qachon kiritilmagan
  (`workCalendarOf` → `null`) — har kun sanaladi (bugungi xatti-harakat;
  aks holda Du–Sha standarti 7 kun ishlaydigan sexning muddatini cho'zardi).
  Kalendar FAQAT avtomatik hisob uchun: qo'lda kelishilgan sana bayram ham
  bo'la oladi — forma faqat eslatadi (`isPromiseDayOff`,
  `promisedAtDayOff`), ish ham to'silmaydi (foydalanuvchi bilan kelishilgan:
  mijoz istagi ustun). Forma matni «N ish kuni» (`countsWorkingDays`).
  Eski muddatlar qayta hisoblanmaydi.
- Hali qilinmagan: muddatni ish hajmiga (m², buyum soni, quritish)
  moslash — alohida qaror.
Guard: `common/utils/order-ready.util.spec.ts`, `common/settings/work-calendar.spec.ts`,
frontend `modules/orders/utils/deadline-urgency.spec.ts`, `promise-work-calendar.spec.ts`.

- Sanoq **buyum qo'lga tekkan kundan** (`orders.picked_up_at` — haydovchi olib
  keldi yoki mijoz o'zi keltirdi), buyurtma yaratilgan kundan EMAS.
- **Buyum olinmaguncha MUDDAT YO'Q** (`promised_at` = null). Haydovchi qachon
  boradi — oldindan noma'lum, shuning uchun qabulda taxminiy sana qo'yish
  mijozga soxta va'da berish bo'lardi (va yetib bormagan buyurtma «kechikkan»
  bo'lib ko'rinardi). `computePromisedAt` `picked_up_at` bo'lmasa `null`
  qaytaradi — yaratishda ham, tur o'zgarganda ham.
- Muddat `picked_up_at` yozilganda paydo bo'ladi
  (`refreshPromiseAfterIntake`) va `PROMISE_RECALCULATED` jurnalga tushadi.
- **`promise_manual = true` bo'lsa hech qachon bosilmaydi** — operator mijoz
  bilan boshqa sanaga kelishgan bo'lishi mumkin. Admin tahririda sana berilsa
  `true`, `null` berilsa avtomatikka qaytadi.
- Joyida yuvishda kun qo'shilmaydi: va'da = `on_site_scheduled_at`.
- **Qabulda sana ko'rsatilmaydi ham, kiritilmaydi ham** — u hali mavjud emas.
  Forma faqat QOIDANI yozadi: «Buyum olingandan keyin 4 kun ichida
  tayyor bo'ladi» (`utils/promise-preview.ts` → `promiseLeadDays`, kun soni
  `/orders/form-data` → `promiseRules` dan). Kun sonini matnga qotirmang —
  u korxona sozlamasidan keladi.
- Bo'sh sana maydoni turgan bo'lsa operator uni to'ldiradi, to'ldirilishi
  bilan `promise_manual` yoqilib, buyum qabul qilinganda avtomatik hisoblash
  O'CHIB qoladi. Shuning uchun qo'lda kiritish faqat «Boshqa sana kelishildi»
  tugmasi ortida. Tahrir oynasida maydon ochiq — u yerda o'zgartirish ataylab
  qilinadi.


### Joyida yuvishda TUR ham, SHOSHILINCH ham YO'Q

`order_type` — buyum SEXGA ketganda kelishiladigan muddat. Joyida yuvishda
buyum hech qayerga ketmaydi: yuvuvchi manzilga boradi, ish o'sha kuni
boshlanib o'sha kuni tugaydi. Shuning uchun u yerda standart/tezkor
tushunchasi **mavjud emas** — yashirilgan emas, YO'Q.

- `orders.order_type` = **NULL** (ustun nullable). Soxta `standard` yozilsa
  «Tezkor» filtri, navbat tartibi va hisobotlarning tur kesimi joyida
  yuvishni ham sex buyurtmasidek sanardi.
- **Va'da = TASHRIF VAQTI.** `promised_at` — `on_site_scheduled_at` ning
  ko'zgusi (`onSiteVisitPromise`). Kun soni ham, `promise_hour` ham,
  `auto_promise_enabled` o'chirgichi ham bunga taalluqli emas: o'chiriladigan
  avtomatika yo'q.
- **`promise_manual` joyida yuvishda ishlamaydi** — `refresh()` uni ataylab
  chetlab o'tadi, aks holda tashrif ko'chirilganda muddat eski sanada qotib
  qolardi.
- Server yozuvni HIMOYA QILADI: yaratishda tur jimgina tashlanadi (eski
  mijoz baribir yuboradi), admin tahririda esa `orderType`/`promisedAt`
  berilsa **BadRequest** — jimgina e'tiborsizlik «saqladim» degan yolg'on
  taassurot qoldirardi. Tahrir qilinadigan yagona vaqt — tashrif.
- **Shoshilinch ham yo'q** (`is_urgent` = false). Shoshilinch — NAVBATDAGI
  o'rin, joyida yuvishda esa navbat emas **TASHRIF JADVALI** bor: «tezroq
  bo'lsin» degani tashrif vaqtini oldinga surish. Bayroqni saqlab qo'yish
  hech narsani harakatga keltirmaydigan ikkinchi «ustuvorlik» tushunchasini
  paydo qilardi. `PATCH /orders/:id/urgent` joyida yuvishda **BadRequest**.
- **Yuvuvchining navbati — tashrif vaqti bo'yicha.** `applyQueueRankOrder`
  bu yerda chaqirilmaydi: u hech narsani ajratmagach ro'yxat jimgina
  `createdAt` ga tushib qolardi (`pickup_scheduled_at` joyida yuvishda
  har doim bo'sh). Tartib: `on_site_scheduled_at` ASC NULLS LAST.
- **Tashrif eslatmasi** (`pickupReminders` → «Tashrifgacha … qoldi») endi
  `on_site_scheduled_at` ni ham so'raydi. Ilgari faqat
  `pickup_scheduled_at` bo'yicha qidirilar, ya'ni kod bor edi-yu, unga
  hech qanday joyida-yuvish buyurtmasi tushmasdi.
- **«Topshirish muddati o'tgan» YO'Q.** Muddat signali TASHRIF haqida
  («Tashrif bugun» / «Tashrif vaqti o'tgan», `DeadlineSource = 'visit'`) va
  faqat yuvuvchi YETIB BORMAGUNCHA (`picked_up_at` bo'sh) ko'rinadi. U
  kelgach belgi so'nadi — tashrif vaqti tabiiy ravishda o'tmishda qoladi,
  aks holda 7 kun davom etayotgan ishda «kechikkan» abadiy osilib turardi.
  Yopilgan buyurtmada «vaqtida/kechikib topshirildi» ham chiqmaydi: ish
  tugashini tashrif BOSHLANISHI bilan solishtirish har doim «kechikdi»
  berardi. Qaror bitta joyda — `resolveOrderDeadline`, shuning uchun
  `DeadlineBadge` ga `fulfillmentMode` va `pickedUpAt` uzatilishi SHART.
- Xuddi shu qoida serverda: `effectiveDeadlineSql` joyida yuvish uchun
  yetib kelingandan keyin NULL qaytaradi («Kechikkan» filtri va sonlari),
  `promiseDeadlineReminders` esa joyida yuvishni umuman o'tkazib yuboradi.
- **Yangi «tashrif o'tkazib yuborildi» bildirishnomasi ATAYLAB
  qo'shilmagan**: tashrif vaqti o'tib ketgani ro'yxatda va vazifa
  kartasida qizil belgi bo'lib turadi — foydalanuvchi buni «yuvuvchiga
  eslatib turadigan» signal deb ta'riflagan, ya'ni belgi yetarli.
- Shoshilinch/tezkor eslatmalarining joyida-yuvish shoxlari va ularning
  xabar kalitlari (`*_onsite`) o'chirildi — ular o'lik qolardi.

Formada **bajarish turi BIRINCHI savol** — u ro'yxatning bir qiymati emas,
savollar to'plamini ajratuvchi ayri. Undan keyin faqat o'sha oqim maydonlari
chiqadi. Ilgari tur, shoshilinch va «Va'da muddati» ikkala rejimda ham
so'ralar, operator esa Tashrif vaqti bilan Va'da muddatini yonma-yon ko'rib
chalkashardi (va'dani to'ldirsa `promise_manual` yonardi).

Sidebar «Buyurtmalar» qizil badge'i joyida yuvuvchiga ko'rsatilmaydi: uning
ro'yxati `on_site` bilan chegaralangan, badge sanaydigan buyurtmalar esa
sexniki — bosilganda bo'sh ro'yxat ochilardi.

**Alohida modul/entity qilinmagan va bu ATAYLAB**: pul, mijoz, ish haqi,
kassa, hisobot, bildirishnoma ikkala rejimda bir xil — ajratish butun moliya
qatlamini ikki nusxaga aylantirardi. Ajratish TO'G'RI joyda: servis
(`order-on-site.service.ts`), ro'yxat scope'i (`ordersFulfillmentScope`) va
qabul formasidagi ayri.

### Buyurtmalar ro'yxati — UCH O'Q

Ro'yxat ahamiyat tartibida joylashgan uch o'qdan iborat; pastdagisi
yuqoridagining ICHIDA ishlaydi:

1. **BOSQICH** — `Jarayonda | Yopilgan | Hammasi`
2. **TUR** — `Hammasi | Sexda | Joyida`
3. **DIQQAT** — `Kechikkan | Bugun | Shoshilinch | Tezkor`

**Ekranda ular TENG EMAS.** Faqat bosqich — bo'lim almashtirgichi
(`segmentTabsShell/List/Trigger`, uy uslubi). Qolgan ikkitasi toolbar
ichidagi oddiy tanlov: kamdan-kam o'zgaradi, har biri uch-besh variantli.
Uchalasini ham chip qatori qilib qo'yish jadval ustida **to'rtta boshqaruv
qatori** hosil qilardi — filtr sho'rvasi. Sonlar tanlov NOMIGA yoziladi
(«Sexda (19)»), shuning uchun ular yo'qolmaydi.

**Odatiy ko'rinish — «Jarayonda».** Har kuni ro'yxatga qaraydigan odam
«hozir nima bilan ishlayapmiz?» degan savolga javob izlaydi; yopilganlar
esa vaqt o'tgani sari to'planib, ochiq ishni ko'mib tashlaydi. Arxiv bir
bosishda.

- Bosqich **bitta URL parametri** (`stage`): bo'sh = jarayonda, `closed`,
  `all`. Ikkita bayroq bo'lganda «Hammasi» ni tanlab bo'lmasdi — bo'sh
  qiymat odatiyga qaytib ketardi (`useListFilters` boshlang'ich qiymatni
  emas, faqat KALITLARNI oladi; qiymat URL'dan keladi). `stage` faqat UI
  tushunchasi, serverga `open` / `closed` bo'lib ketadi.
- **Ochiq ro'yxat ISH TARTIBIDA keladi** — `applyQueueDeadlineOrder`
  (shoshilinch → kechikkan → bugun → tezkor → standart → eng yaqin muddat),
  yaratilgan sana bo'yicha emas: kechagi kechikkan buyurtma bugungi
  yangisidan pastda qolib ketardi. Foydalanuvchi ustunga bossa — uniki
  ustun. Arxivda ish tartibining ma'nosi yo'q: eng yangisi tepada.
- **Chip sonlari `GET /orders/counts` dan** (`countViews`) va ro'yxat bilan
  BIR XIL filtrlarni oladi. Har son o'zidan YUQORIDAGI o'qlarni hisobga
  oladi, o'zinikini emas: «Sexda (12)» — joriy bosqichdagi 12 ta,
  «Kechikkan (3)» — joriy bosqich va turdagi 3 ta. Aks holda chipdagi raqam
  bosilgandan keyingi ro'yxatdan farq qilib, foydalanuvchini aldardi.
  Qidiruv, sana va **holat** — o'q emas, DOIRA: ular hamma songa taalluqli.
- **Arxivda diqqat tanlovi umuman chiqmaydi** — yopilgan buyurtma
  «kechikkan» bo'lib kutmaydi. Joyida yuvish ko'rinishida esa
  «Shoshilinch» va «Tezkor» yo'q (u yerda ikkalasi ham mavjud emas).
- Mobilda bosqich — chip qatori (telefonda chip tabiiy naqsh), diqqat esa
  filtr varag'ida.

Guard: `frontend/src/pages/orders-list-views.spec.ts`.

**`/orders` ALOHIDA SAHIFAGA bo'linmagan** — u REGISTR, ish joyi emas
(ish joylari `/tasks`, `/operations/*`). Registrni bo'lsak «#25 qayerda?»,
«qarzi qancha?» va qidiruv ikki joyga qaraydigan bo'lardi. Buning o'rniga
bajarish turi — sahifa tepasidagi BO'LIM (tab, `Hammasi | Sexda | Joyida`),
filtrlar ichidagi oddiy dropdown emas: statuslar lug'ati, muddat ma'nosi va
ustunlar tarkibi shu tanlovga bog'liq. Jadval unga moslashadi:
- «Tur» ustuni joyida yuvish ko'rinishida chizilmaydi; «Hammasi» da esa
  joyida yuvish qatorida `—` turadi (ilgari «Standart» badge chiqib,
  mavjud bo'lmagan kelishuvni ko'rsatardi);
- «Bajarish turi» ustuni rejim tanlangach yo'qoladi — rol bilan
  chegaralangan xodimda (haydovchi/yuvuvchi/qadoqlovchi/joyida yuvuvchi) u
  har doim bir xil qiymat bo'lib, bekorga joy egallardi;
- muddat sarlavhasi «Muddat» ↔ «Tashrif vaqti», sana esa joyida yuvishda
  `promised_at` (yetkazish rejasi u yerda yo'q);
- mobil filtrlarida tur va shoshilinch joyida yuvishda ko'rsatilmaydi.

Guardlar: `modules/orders/on-site-no-order-type.spec.ts` (backend) va
`frontend/src/modules/orders/on-site-no-order-type.spec.ts`.

### Kim shoshilinchga ola oladi

`COMPANY_ACTIONS.ORDER_MARK_URGENT` — sozlanadigan amal (default: operator +
rahbar; kassirga ham berish mumkin). Endpoint `PATCH /orders/:id/urgent`,
`@RequiresAction` bilan. To'rtala ulash qoidasi shu amalga ham taalluqli.

### UI

- Shoshilinch va tezkor — IKKITA alohida badge, biri ikkinchisini yashirmaydi
  (`OrderBadges`, `OrderHighlightStrip`).
- Ro'yxatda alohida sahifa YO'Q: `/orders` dagi tez-filtr chiplari
  (`Hammasi | Shoshilinch | Tezkor | Kechikkan`) va sidebar «Buyurtmalar»
  bandidagi qizil badge (`NavBadgeKey: 'urgent'`, soni `ops-counts` dan).
  `/orders?urgent=true` havola qilinadi.

## Buyurtma moduli — sohalarga bo'lingan

`orders.service.ts` 10 800 qatorga yetgan edi: unga tegishga qo'rqiladigan,
qidiruvsiz o'qib bo'lmaydigan fayl. Endi u BOSQICH bo'yicha bo'lingan —
har fayl buyurtmaning bitta bosqichiga javob beradi:

| Fayl | Nima uchun javobgar |
|---|---|
| `order-support.service.ts` | Sohalar ORASIDA ulashiladigan hisob: summa, holat, jamoa ulushlari, `findOne` |
| `order-query.service.ts` | Faqat O'QISH: ro'yxatlar, navbatlar, hisoblar, tafsilot |
| `order-intake.service.ts` | Qabul: olib kelish, mijoz keltirishi, sexga topshirish |
| `order-workshop.service.ts` | Sex: o'lchash, yuvish, quritish, qadoqlash, jamoa |
| `order-on-site.service.ts` | Joyida yuvish (mijoz manzilida) |
| `order-delivery.service.ts` | Yetkazish, ombor, qaytarish, ajratish (split) |
| `orders.service.ts` | Buyurtmaning o'zi: ochish, tahrir, bekor qilish, shoshilinch |

**Qoidalar:**
- Yangi metodni O'Z bosqichi fayliga yoz. Qaysi fayl ekani noaniq bo'lsa —
  «buyum shu paytda qayerda?» degan savolga javob ber.
- `order-support.service.ts` — «boshqa joyga to'g'ri kelmagan hamma narsa»
  emas. U yerga faqat IKKI va undan ortiq soha ishlatadigan narsa qo'shiladi.
  O'lchangan holat: 63 ta yordamchidan atigi 18 tasi shunday edi.
- Bog'lanish yo'nalishi: sohalar `support` ni biladi, `support` sohalarni
  bilmaydi. Aylanma bog'lanish chiqmasin.
- Controller — bitta (`orders.controller.ts`), u kerakli servisni chaqiradi.
  Marshrutlar O'ZGARMAGAN: bo'linish faqat ichki tuzilma.

**Drift-guardlar butun PAPKANI o'qiydi**, bitta faylni emas
(`notification-activity-coverage.spec.ts`, `order-queue-rank.spec.ts`).
Bo'linishda ular «hodisa yozilmaydi» deb qizil bo'lgan edi — yangi servis
ajratsang, guard uni o'zi ko'radi, ro'yxatga qo'shish shart emas.

## Buyum buyurtmadan CHIQIB KETISHI

Buyum oqimdan chiqib ketishi mumkin, lekin **tarixda qoladi**. Ikki yo'l:
`cancelled` (bekor qilindi) va `lost` (yo'qoldi). Ikkalasi ham **terminal**.

**Yagona manba:** `common/enums` → `TERMINAL_ITEM_STATUSES` +
`isTerminalItemStatus()`. Buyum holatini tekshiradigan yangi kod yozsang shu
funksiyani chaqir, o'z ro'yxatingni yozma.

Terminal buyum:
- **hisobga kirmaydi** — `recalculateOrderTotal` uni o'tkazib yuboradi, ya'ni
  mijoz u uchun to'lamaydi;
- **yopilishni to'smaydi** — `syncOrderStatus` faqat TIRIK buyumlarni sanaydi.
  Ilgari `every(s => COMPLETED)` edi va bitta chiqib ketgan buyum buyurtmani
  abadiy ochiq qoldirardi;
- **navbatlarda ko'rinmaydi** — navbatlar aniq holatlar bo'yicha filtrlanadi,
  qo'shimcha filtr shart emas.

Barcha buyum chiqib ketsa buyurtmaning o'zi ham `cancelled` bo'ladi (himoya
shoxi: oxirgi tirik buyumni chiqarish taqiqlangan, shuning uchun bu holatga
odatda yetib bo'lmaydi).

**Uch narsa ATAYLAB ajratilgan** (yo'qolgan buyumda):
1. **Buyum** — `lost`, `lost_from_status` bilan. Topilsa AYNAN o'sha bosqichga
   qaytariladi (`/orders/items/:id/found`) — gilam omborda boshqa joydan
   chiqib qolishi amalda uchraydi.
2. **Mijoz** — yo'qolgan buyum uchun haq olinmaydi (avtomatik). Tovon esa
   alohida: `ExpenseCategory.COMPENSATION` («Mijozga tovon») — kassadan
   chiqim, moliya hisobotida ko'rinadi. Tizimda «korxona mijozga qarzdor»
   balansi YO'Q va u ataylab qo'shilmagan (qarz hisobini butun tizim bo'ylab
   o'zgartirardi).
3. **Xodim** — javobgarlik alohida `StaffLiability` jarimasi
   (`StaffPenaltyType.LOST_ITEM`), uni admin qo'yadi.

**Tovon va jarima BUYUMGA bog'lanadi.** `expenses.order_item_id` va
`payroll_adjustments.order_item_id` — shu bog'lanishsiz «yo'qotishlar bizga
qancha turdi?» degan savolga javob berib bo'lmasdi (izohdagi matnni qo'lda
o'qish kerak edi). Hisobot: **Hisobotlar → Moliya → Yo'qotishlar**
(`GET /reports/losses`), sof zarar = tovon − jarima.

**Ikkalasi ham MAJBURIY EMAS va bu ataylab.** Tovon summasi mijoz bilan
kelishiladi, aybdor esa ko'pincha darrov ma'lum bo'lmaydi. Agar tizim ularni
yo'qotish oynasida talab qilsa, xodim o'ylamay raqam yozib o'tib ketardi va
hisobot soxta bo'lardi. Shuning uchun yo'qotish `unresolved` bo'lib TURADI —
buyum sahifasida ham, hisobotda ham ko'rinadi, lekin hech narsa to'silmaydi.

**Bajarilgan ish haqi SAQLANADI.** Yuvuvchi gilamni yuvgan bo'lsa, ishi
bajarilgan — `work_log` `counted` bo'lib qoladi. Yo'qotish uchun javobgarlik
boshqa masala, ikkisini aralashtirmaymiz.

**Ortiqcha to'lov avtomatik qaytarilmaydi.** Buyum chiqarilganda summa
kamayadi va mijoz ko'proq to'lagan bo'lishi mumkin. Javobda `overpaidAmount`
qaytadi — tizim KO'RSATADI, lekin kassadan admin bilmagan holda pul
chiqmaydi. Qaytarish mavjud «refund» orqali, admin qaroriga ko'ra.

**QABULDA «KELMADI» — o'chirish EMAS.** Haydovchi yozgani bilan sexga
kelgani mos kelmasa, qabul qiluvchida `PATCH /orders/items/:id/not-arrived`
bor. Nega o'chirish tugmasi berilmagan: bu kiritish xatosi emas, IKKI ODAM
o'rtasidagi nomuvofiqlik va qabul qiluvchi uchta ehtimolni farqlay olmaydi
(haydovchi noto'g'ri yozdimi, buyum yo'lda yo'qoldimi, mijoz qaytarib oldimi).
O'chirish tugmasi YO'QOLGAN gilamni bir bosishda «xato yozuv»ga aylantirib
yuborardi — izsiz, va buni eng kam ma'lumotga ega odam qilardi.

**SEXDAN BERISHDA «TOPILMADI» — shu mantiqning jufti.** Gilam
javon/omborda turishi kerak edi, lekin qo'lga olishda yo'q.
`PATCH /orders/items/:id/missing-at-dispatch`, ruxsat `WAREHOUSE_DISPATCH`
(sexdan beradigan odam). Holat DARROV `lost` — ghost inventory bo'lmasin;
tovon/ayb keyin `/losses` da. Ish turi `missing_at_dispatch`. Admin
tasdiqidan OLDIN kutish YO'Q: «shubha» holati tizimda «tayyor» deb
yolg'on ko'rsatardi.

Shuning uchun qabul qiluvchining vazifasi — XABAR BERISH:
- buyum `lost` bo'ladi (`lost_from_status = pending_intake`);
- xabar BIRINCHI NAVBATDA **haydovchiga** ketadi — u hali yaqin va buyum
  mashinasida bo'lishi mumkin (`ORDER_ITEM_NOT_ARRIVED`, `ORDER_ITEM_LOST`
  dan ataylab alohida hodisa turi: auditoriyasi boshqacha);
- mashinadan topilsa «Topildi» uni AYNAN qabul kutish holatiga qaytaradi;
- xato yozuvmi yoki haqiqiy yo'qotishmi — RAHBAR hal qiladi.

Nazorat xabarida IKKI odam ham nomi bilan turadi: «Qabul qilmoqda: …»
(aktyor) va «Olib kelgan: …» (haydovchi, `data.driverRole/driverName`).
Nomuvofiqlik — ikki odam o'rtasidagi masala, shuning uchun rahbar xabardan
chiqmay ikkalasiga ham qo'ng'iroq qila olishi kerak.

**Rahbarda IKKI qaror bo'lishi shart** (`lost` buyum menyusida):
1. **«Topildi»** — buyum topildi, oldingi bosqichiga qaytadi;
2. **«Xato yozuv edi — bekor qilish»** — bunday buyum umuman bo'lmagan.
Ikkinchisisiz xato yozuv abadiy «yo'qolgan» bo'lib osilib qolardi va
yo'qotish hisobotini ifloslantirardi. Bekor qilishda yo'qotish izlari
(`lost_*`) tozalanadi, `cancelled_from_status` esa HAQIQIY bosqichni
saqlaydi (`lost` emas).

**QABULDA ORTIQCHA — bu yerda QO'SHISHGA ruxsat bor** (`POST
/orders/:id/items/at-intake`, `ORDER_ITEM_EXTRA_ARRIVED`). Nega qoida
teskari: yetib kelmagan buyumda uchta ehtimol bor va qabul qiluvchi
ularni farqlay olmaydi, ortiqcha buyumda esa gilam JISMONAN shu yerda
turibdi — ro'yxatga kirmasa umuman kuzatilmaydi (yuvilmaydi, hisobga
tushmaydi, javobgar yozilmaydi). Qo'shish hech narsani buzmaydi: yozuv
jurnalga tushadi, rahbar keyin bekor qila oladi. Qabul qiluvchi faqat
XIZMAT va SONNI beradi — narx katalogdan (tijorat qarori sexda
o'zgartirilmaydi), o'lcham ixtiyoriy.

**Chiqib ketgan buyum qatordan YO'QOLMAYDI.** Qabul kartochkasida ham,
buyurtma sahifasida ham, **tayyor buyurtma kartasida ham** u chizilgan
holda, qizil belgi bilan turadi. Aks holda belgilagan odam «hech narsa
bo'lmadi» deb o'ylardi va amal o'chirishdan farq qilmasdi. Sarlavhadagi
son esa TIRIK buyumlar bo'yicha («Qadoqlangan buyumlar (3)» ichida bekor
qilingani turmasin). Frontend yagona manbasi:
`modules/orders/utils/terminal-item.ts` — `'lost' || 'cancelled'` ni
qo'lda yozma (aynan shu takror tufayli qoida bir jadvalda bor, ikkinchisida
yo'q edi). Guard: `pages/tasks/terminal-items-visible.spec.ts`.

**Lekin BELGI o'zi yetarli emas — «NIMA BO'LDI» deb aytishi kerak (MUHIM).**
Ilgari qatorda bitta qizil chip turardi va u `lost` holatida HAR DOIM
«Kelmadi» deb yozilardi — hatto buyum sexda ishlanib, qadoqlangandan keyin
yo'qolgan bo'lsa ham. Sabab esa umuman ko'rinmasdi. Foydalanuvchi buni
«tushunib bo'lmaydi: bu yo'qolganmi, qabulda adashib kiritilganmi yoki
bekor qilinganmi?» deb ko'rsatgan edi va u haqli: uchta butunlay
boshqacha hodisa bitta belgi ostida turardi.

Farq MA'LUMOTDA bor, shuning uchun taxmin qilinmaydi. Yagona manba:
`modules/orders/utils/terminal-item.ts` → `resolveTerminalItem(item)`
(web va mobil ulashadi):

| Holat | Belgi | Rang | Nimadan bilinadi |
|---|---|---|---|
| `not_arrived` | «Sexga kelmadi» | sariq | `lost_from_status = pending_intake` |
| `lost` | «Yo'qolgan» | qizil | boshqa bosqichdan yo'qolgan |
| `cancelled` | «Bekor qilingan» | neytral | `item_status = cancelled` |

- **Rang holatni ajratadi.** Bekor qilinganini qizil qilish har safar
  «muammo bor» degan yolg'on signal berardi: u yerda hech narsa
  yo'qolmagan. Kelmagani ham qizil emas — bu yo'qotish emas, IKKI ODAM
  yozuvi o'rtasidagi nomuvofiqlik va hali tekshirilmoqda.
- **SABAB har doim yoziladi** («Sabab: …», `TerminalItemNote`). Aynan u
  «xato kiritilgan» va «mashinada qolib ketdi» ni ajratadi — belgi buni
  hech qachon ayta olmaydi. Yorliqsiz matn belgining davomi bo'lib
  o'qilardi, shuning uchun yorliq bilan.
- **Yo'qolgan bosqich nomi status lug'atidan** (`explainFrom` →
  `{{stage}}`). Bosqich noma'lum bo'lsa `explain` ishlatiladi — aks
  holda ekranda to'ldirilmagan `{{stage}}` chiqib qolardi.
- **Summa CHIZILADI va «hisobga kirmaydi» deb yoziladi**
  (`TerminalItemLineTotal`). Ilgari summa oddiy holda turar va jadval
  yolg'on gapirardi: to'rt qatorning yig'indisi pastdagi «Yakuniy
  summa» bilan mos kelmasdi. Butunlay yashirish ham yaramaydi — tovonni
  kelishishda «bu buyum qancha turardi?» degan savol turadi.
- **NARX KARTASI ham shu qoidaga bo'ysunadi** (`OrderPricingCard`, web
  va mobil). U aynan pul haqida, ya'ni «hisobga kirmaydi» degan javob
  birinchi navbatda o'sha yerda kerak; ilgari belgi faqat vazifa
  kartalarida bor edi. Mobil karta jamini O'ZI hisoblaydi — chiqib
  ketgan buyum yig'indiga qo'shilmasin (web `subtotalAmount` ni
  backenddan oladi, u allaqachon to'g'ri).

**Sabab NAVBAT javobida ham kelishi shart.** Frontend nechta matn yozsa
ham, javobda maydon bo'lmasa ekranda bo'sh qoladi: navbat mappinglari
faqat `itemStatus` yuborardi. Yagona manba —
`common/utils/order-items.util.ts` → `terminalItemFields(item)`, u
`lost_from_status`, `lost_reason`, `cancel_reason` ni FAQAT chiqib ketgan
buyumda qo'shadi (har bir tirik buyumga uchta bo'sh maydon yozish
javobni bekorga kattalashtirardi). Yangi navbat yozsang shu helperni
chaqir.

Mobilda buyum qatorlari umuman belgilanmasdi (`TaskItemsPriceBlock`,
`OnSiteTaskCard`) — haydovchi kartada sexga kelmagan gilamni tirik buyum
bilan bir xil ko'rardi va uni olib ketishga urinardi. Mobil jami ham
barcha buyumlar bo'yicha hisoblanardi, ya'ni bekor qilingani mijozga
qo'shilib ketardi; endi `liveItems` ustida.

**BUYURTMA BO'YICHA SHART YOZSANG — TIRIK buyumlar ustida yoz (MUHIM).**

Yagona manba: `common/utils/order-items.util.ts` → `liveOrderItems(items)`
(frontend/mobil: `modules/orders/utils/terminal-item.ts` → `liveItems`).
`syncOrderStatus` allaqachon shu qoida bo'yicha ishlaydi, boshqa joyda esa
unutilsa **holat bilan amallar bir-biriga zid** bo'lib qoladi.

Xavfli ikki shakl — ikkalasi ham chiqib ketgan buyumda buziladi:
```ts
items.every((i) => i.itemStatus === X)   // hammasi X emas
items.some((i) => i.itemStatus !== X)    // biror biri X emas
```
Bitta bekor qilingan buyum shu sababdan:
- «Buyurtma tayyor» bildirishnomasini butunlay o'chirgan (o'lik shox);
- «Yetkazish haydovchisini tayinlash» ni «barcha buyumlar qadoqlangan
  bo'lishi kerak» xatosi bilan bloklagan (server ham, tugma ham);
- joyida yuvishda ishni boshlash/bekor qilish va qayta tashrif oynasini
  to'sgan; qabulda buyum qatorlarini tahrirlashni to'sgan;
- ajratishda (split) «kamida bitta buyum qolsin» shartini yolg'on
  qanoatlantirgan.

**Istisno:** foydalanuvchi ANIQ tanlagan buyumlar (`dto.itemIds`) ustidagi
tekshiruv — u yerda bekor qilingan buyum tanlangani xato, xabar to'g'ri.

Guardlar manba matnini o'qib yuqoridagi ikki shaklni qidiradi va ular
`liveOrderItems(...)` ustida ekanini talab qiladi:
`notifications/notification-terminal-items.spec.ts` (backend, butun
`modules/orders` papkasi) va `pages/tasks/terminal-items-visible.spec.ts`
(frontend).

Ruxsat: alohida amal EMAS — `INTAKE_CONFIRM`. Kim qabul qila olsa,
nomuvofiqlikni ham qayd eta oladi. Bu huquq ataylab tor: buyumni faqat
`pending_intake` bosqichida va faqat shu sabab bilan chiqaradi. Oxirgi
qabul kutayotgan buyumni «kelmadi» qilib bo'lmaydi — hech narsa kelmagani
boshqa hodisa.

**`deleteOrderItem` endi faqat `pending` buyum uchun** — «bu qator xato
kiritilgan» holati. Ish boshlangan buyum O'CHIRILMAYDI, u BEKOR QILINADI,
aks holda kim/qachon/nega degan savolga javob beradigan iz yo'qolardi.

Ruxsat: `COMPANY_ACTIONS.ORDER_ITEM_REMOVE` — sozlanadigan amal (default
faqat rahbar, operatorga sozlamadan berish mumkin).

### Yo'qotish — HOLAT emas, ISH

`item_status = lost` faqat «buyum oqimda yo'q» deydi. Undan keyin
boshlanadigan ish — kim izlaydi, qachongacha, mijozga tovon
to'lanadimi, aybdor bormi — tizimda HECH QAYERDA turmasdi: buyum
navbatlardan chiqib ketardi va yo'qotish oylab «hal qilinmagan» bo'lib
yotardi. Foydalanuvchi buni «yo'qolgan buyum bilan ishlaydigan qism
yo'q» deb ta'riflagan edi.

Shuning uchun yo'qotish alohida jadvalda — `order_item_loss_cases`
(`OrderItemLossCase`). Buyum ustunlari (`lost_*`) qoladi: ular
HODISANI, jadval esa ISHNI yozadi.

- **Ish avtomatik ochiladi**, qo'lda yaratilmaydi: buyum `lost` deb
  belgilanganda (`LossCaseKind.LOST`) va qabulda «kelmadi» deb
  qayd etilganda (`NOT_ARRIVED`). `LossCaseService.open/closeFromFlow`
  ATAYLAB kichkina va o'sha biznes TRANZAKSIYASI ichida chaqiriladi —
  aks holda «buyum yo'qolgan, lekin ishi yo'q» yarim holati chiqardi.
  Bog'lanish yo'nalishi bir tomonga: buyurtma sohalari yo'qotish ishini
  biladi, teskarisi emas (`modules/losses` `modules/orders` ni bilmaydi).
- **Ikki natija buyumning O'ZIDAN keladi:** «Topildi» buyumni oqimga
  qaytaradi, «xato yozuv edi» uni bekor qiladi. Ikkalasi ham ishni
  o'zi yopadi, shuning uchun `/losses/:id/resolve` ularni RAD ETADI:
  ruxsat berilsa ish «topildi» bo'lib yopilar-u, gilam tizimda hamon
  yo'qolgan bo'lib turardi. Sahifada qoladigan ikki qaror —
  `COMPENSATED` va `WRITTEN_OFF`.
- **«Topildi» ruxsati — `LOSS_RESOLVE`, `ORDER_ITEM_REMOVE` EMAS.**
  U buyumni CHIQARMAYDI, oqimga QAYTARADI: buyumni izlayotgan odam
  topilganini o'zi qayd etishi kerak, «bu qatorni o'chirish» huquqi esa
  unda bo'lmasligi mumkin. Ikkala amalning defaulti bir xil (faqat
  rahbar) — sozlanmagan korxonada hech narsa o'zgarmaydi. Buyum
  menyusidagi ikki band shuning uchun ALOHIDA gate ostida
  (`actions.markItemFound` ↔ `actions.removeItem`); «xato yozuv edi —
  bekor qilish» avvalgidek chiqarish huquqida qoladi.
- **Natija va XULOSA majburiy, pul esa hech qachon.** Tovon summasi
  mijoz bilan kelishiladi, aybdor darrov ma'lum bo'lmaydi — talab
  qilinsa xodim o'ylamay raqam yozib o'tib ketardi va hisobot soxta
  bo'lardi. Ish `open` bo'lib TURISHI normal holat.
- **Ish HECH KIMGA biriktirilmaydi va bu ataylab.** Ilgari «O'zimga
  olish» tugmasi bor edi, holat esa `investigating` ga o'tardi —
  lekin biriktirish HECH NARSANI harakatga keltirmasdi: gilamni
  baribir o'sha odam izlar, qaror esa `LOSS_RESOLVE` huquqidagi
  hammada qolar edi. Ya'ni holat ishning bosqichini emas, tugma
  bosilganini ko'rsatardi; foydalanuvchi buni «ortiqcha» deb
  ta'riflagan edi va u haqli. Shu bilan birga ketdi: `assignee_id`
  ustuni, `LossCaseStatus.INVESTIGATING`, `POST /losses/:id/assign`,
  `LOSS_CASE_ASSIGNED` hodisasi va «Mas'ul yo'q: N» chipi.
  Javobgarlik izi yopishda qoladi (`closed_by_id` va jurnal), ochiq
  ish esa ro'yxatda va sidebar badge'ida — u yerda ENG ESKISI tepada.
- **«QAYERDA va QACHON» ro'yxatning O'ZIDA (MUHIM).** Ilgari kartada
  faqat «ochilgan sana» turardi va gilamni izlayotgan odam qayerdan
  boshlashini bilmasdi (foydalanuvchi: «buyum qaysi paytda yo'qolgani
  haqida hech qanday ma'lumot yo'q»). Aniq yo'qolish payti tizimda
  YO'Q va bo'lishi ham mumkin emas, lekin ORALIQ bor:
  - `lastSeenAt` / `lastSeenStatus` / `lastSeenByName` — buyum OXIRGI
    marta **jismonan** ishlangan o'tish (jurnal: `item_status_changed`).
    Yetkazishni REJALASHTIRISH
    (`packaged|pending_storage|in_storage` → `ready_for_delivery`)
    ATAYLAB chiqariladi: operator gilamni ko'rmaydi, faqat vaqt
    kelishadi. Ilgari `to_status = from_status` bo'lgani uchun aynan
    shu reja «oxirgi ko'rilgan» bo'lib chiqardi.
  - `openedAt` — yo'qolgan deb BELGILANGAN payt.
    Ekranda ikkalasi yonma-yon, bosqich nomi `lastSeenStatus` dan
    (status lug'ati). Tafsilotda izoh ham bor: «buyum shu ikki vaqt
    orasida yo'qolgan» — aks holda ikki sana bir-biriga zid
    javob bo'lib ko'rinardi. Jurnali yo'q eski buyumda `lastSeenAt` bo'sh
    qaytadi va matn shuni AYTADI, taxmin qilinmaydi.
- **Pul ISHGA bog'lanadi**, buyumga emas: `expenses.loss_case_id` va
  `payroll_adjustments.loss_case_id`. Buyum topilib yana yo'qolsa
  ikkita ish bo'ladi va qaysi tovon qaysinikiligi faqat shu ustundan
  bilinadi. Sof zarar = tovon − jarima. `getLosses` hisoboti ham shu
  jadval ustida.
- **Tergov muddati sozlanadi** — `loss_investigation_days` (default 3,
  «defaultlar bugungi xatti-harakat» qoidasidan istisno: eslatma yangi
  imkoniyat, o'chirish 0 orqali). 0 bo'lsa `due_at` YOZILMAYDI va
  scheduler ishni ko'rmaydi, lekin ish baribir ochiladi.
  Eslatma claim kaliti — `lossOverdue:<case_id>:<sana>`, ya'ni sozlama
  o'zgarganda xabar qaytadan yuborilmaydi.
- **Bildirishnoma BITTA hodisada** (`loss_case_resolved`) va kechikkan
  ish eslatmasida. «Ish ochildi» ATAYLAB yo'q: `ORDER_ITEM_LOST` /
  `ORDER_ITEM_NOT_ARRIVED` allaqachon ketadi, ikkinchi xabar shovqin
  bo'lardi. Kechikkan ish eslatmasida NAZORAT varianti (`_watch`) ham
  yo'q: ish biriktirilmaydi, ya'ni «kimni kutamiz?» degan savol
  tug'ilmaydi — matn hammaga bir xil bajaruvchi matni.

**Ruxsat:** `COMPANY_ACTIONS.LOSS_RESOLVE` — sozlanadigan amal (default
faqat rahbar; sozlamada menejerga berish mumkin). To‘rtala ulash qoidasi
shunga ham taalluqli. Sozlamalar UI:
«Sozlamalar → Ish qoidalari → Yo'qotish ishini yuritish huquqi».

**Sahifa `/losses`** — uch bo'lim (`Ochiq | Yopilgan | Hammasi`),
odatiysi ochiq ishlar. Hisobotdan (**Hisobotlar → Moliya →
Yo'qotishlar**) ATAYLAB alohida: hisobot «davr ichida qancha turdi?»
deydi, `/losses` esa navbat. **Ish joyi — `/losses/:id`** (modal
EMAS): tovon, jarima, iz va yopish shu yerda. Qo'lda yopilgan ishni
(`compensated` / `written_off`) **qayta ochish** mumkin — tovon/jarima
tuzatish uchun; sabab majburiy, eski natija jurnalda qoladi.
«Topildi» / «xato yozuv» buyum oqimidan yopilgan — ularni bu yo'ldan
ochib bo'lmaydi. Modalga tiqish
chalkash qilib qo'yardi; buyum detail esa o'lchov/jamoa/tarix
haqida — u yerda faqat qisqa blok + «Yo'qotish ishini ochish».
Bu — `/orders` (registr) va `/tasks` (ish joyi) ajratmasi bilan
bir xil mantiq. Sidebar badge'i ochiq ishlarni sanaydi
(`ops-counts` → `losses`, `lossesOverdue`): yo'qotish hech kimning
navbatida turmaydi, badge bo'lmasa ish ko'rinmay qolardi.

**Mobilda O'QISH va bitta amal — «Topildi».** Tovon/jarima qarori pul
yozuvlari bilan yonma-yon qilinadi, telefonda esa ular yo'q — shuning
uchun natija oynasi faqat web'da. «Topildi» esa aksincha: gilamni
topgan odam ish joyida, telefon bilan turadi; uni kompyuter oldiga
yugurtirish yo'qotishni ochiq holda ushlab turardi.

Guardlar: `modules/losses/loss-case-flow.spec.ts` (backend — ish
oqimga ulanganini va pul bog'lanishini tekshiradi),
`pages/losses-page.spec.ts` (frontend + mobil).

## Bosqich vaqtlari — JURNALDAN tiklanadi

«Bosqichlar bo'yicha vaqt» (`stage-timeline-builder.ts`) buyum bosqich
vaqtlarini `order_activity_logs` dagi `item_status_changed` yozuvlaridan
tiklaydi, `order_items` ustunlaridan EMAS.

Sabab: qayta yuvishga qaytarilganda `washing_started_at`, `washed_at`,
`packaging_started_at`, `packaged_at` TOZALANADI va `queued_at` qaytadan
yoziladi — ustunlarda faqat OXIRGI tsikl qoladi. Shu sababli birinchi sex
tsikli timeline'dan butunlay yo'qolardi: ekranda faqat «Sex (2-tsikli)»
ko'rinardi. Jurnal esa hech qachon o'chmaydi va har o'tishni buyum kodi
(`short_id`) bilan saqlaydi.

- `collectItemStageLog(order)` — `shortId → [{at, status}]` xaritasi.
- Oynadagi bosqich vaqti — o'sha oynadagi **OXIRGI** o'tish (xom ustunlar
  ham shunday ishlaydi: har kirishda qayta yoziladi). Bir tsikl ichida
  buyum qayta yuvishga tushsa oxirgi urinish ko'rsatiladi.
- Jurnali yo'q ESKI buyurtmalarda xom ustunlar zaxira bo'lib qoladi
  (`filterRawItemToWindow`).
- Birinchi tsikl `packaged` bo'lmasa ham chiziladi — buyum qadoqlashgacha
  yetmay qaytgan bo'lishi mumkin; oyna qaytarilish payti bilan yopiladi.

Yangi bosqich timestamp'i qo'shsang, uni jurnalga ham yozdir — aks holda
qayta yuvishdan keyin u timeline'da yo'qoladi.
Guard: `modules/orders/utils/stage-timeline.spec.ts`.
