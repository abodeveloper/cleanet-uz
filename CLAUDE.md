# SmartWash ERP — Claude Code yo'riqnomasi

Gilam/soft yuvish korxonalari uchun multi-tenant SaaS ERP.

## Texnologiyalar
- **Backend:** NestJS, TypeScript, TypeORM, PostgreSQL
- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Shadcn UI
- **Mobile:** React Native, Expo, TypeScript
- **DB mantiqi:** Multi-tenant (Shared DB / Shared Schema, `company_id` bilan ajratiladi)

## Umumiy qoidalar
- Clean Code + SOLID. Interfeys va foydalanuvchiga ko'rinadigan matnlar **doim o'zbekcha**.
- Mavjud komponentlarni (Card/MetricCard/Table) qayta ishlat — yangi variant yaratma.

## AI yordamchi bilim bazasi ↔ kod sinxronligi (MUHIM)

`backend/src/modules/ai-assistant` — xodimga tizimni tushuntiruvchi ichki AI yordamchi.
Bilim bazasi kod bilan sinxron bo'lishi SHART. Ikki qatlam:

1. **Faktlar — koddan AVTOMATIK.** `knowledge/system-facts.ts` `common/enums` dan
   (`Object.values`) status/rol/to'lov/chiqim/birlik/rewash/cancel kodlarini chiqaradi
   va har so'rovga qo'shadi. **Bu blokni qo'lda yozma / hardcode qilma.** Yangi
   kategoriya enum bo'lsa — `SYSTEM_FACT_GROUPS` ga `Object.values(...)` bilan qo'sh.

2. **Tushuntirishlar — QO'LDA** (`knowledge/index.ts` → `KNOWLEDGE_SECTIONS`).
   Kodda bu o'zbekcha matn yo'q, shuning uchun avtomatik generatsiya qilinmaydi.

**Majburiy qoida:** quyidagilarni o'zgartirsang, `knowledge/index.ts` dagi tegishli
bo'limni ham yangila:
- `OrderLifecycleStatus`, `UserRole`, `OrderFulfillmentMode`, `OrderType`,
  `ExpenseStatus`, `ExpensePaidBy`, `PaymentMethod` — yangi kodni tushuntir
- `frontend/src/App.tsx` yangi marshrut — `menus-pages` bo'limiga qo'sh

**Guard:** `knowledge/knowledge-sync.spec.ts` yuqoridagilar tushuntirilmasa testni
QIZIL qiladi. Test aynan qaysi kod/marshrut yetishmayotganini ko'rsatadi.
Tez tekshirish: `npm run test:knowledge`.

**Retrieval:** semantik (Gemini embedding) + leksik gibrid. Model default
`gemini-2.0-flash`; sifat uchun flash > flash-lite.

## AI yordamchi sahifa lug'ati ↔ marshrutlar (MUHIM)

**Yagona haqiqat manbasi — foydalanuvchi MENYUSI** (`role-access.ts` →
`getNavItems`). Mijoz uni har so'rovda `pages: [{href, label}]` bo'lib yuboradi
(`modules/ai-assistant/nav-pages.ts`), model esa faqat shu nomlarni ishlatadi.

**Marshrutga ruxsat ≠ menyuda bor.** `/my-reports` ochiladi, lekin hech kimning
menyusida yo'q — AI uni aytmasligi, frontend esa unga havola bermasligi kerak.
Shu farqni sezmaslik «Mening hisobotim» xatosini keltirib chiqargan edi.

Server mijozga ishonmaydi: `resolveAvailablePages(role, pages)` har bir yo'lni
`canOpenAssistantHref` bilan qayta tekshiradi, nomni tozalaydi, dublikat va
tashqi URL'ni tashlaydi. Ro'yxat kelmasa (eski mijoz, mobil) — `PAGES` zaxirasi.

**Majburiy qoida:** sidebarga yangi menyu bandi qo'shsang, `PAGES` zaxirasiga
ham qo'sh (`href`, o'zbekcha `label`, `roles`) va kerak bo'lsa
`PREFIX_TO_HREF` / `canOpenAssistantHref` ni yangila. Menyuda BO'LMAGAN
sahifani `PAGES` ga qo'shma.

**Label aynan sidebar nomi bo'lsin** (`i18n/locales/*` → `nav.*`). Frontend javob
matnidagi **qalin** nomni menyu bo'yicha topib havolaga aylantiradi va matnda
AI yozganini emas, menyudagi nomni ko'rsatadi
(`components/ai/AssistantMessageBody.tsx`). Moslash barcha tillar bo'yicha
ishlaydi. Bir rol ichida ikkita bir xil label bo'lmasin — havola qaysi sahifaga
ketishi noaniq bo'lib qoladi.

**Ikki narsani aralashtirma:**
- `pagesForRole(role)` → **promptdagi lug'at** (rolning barcha sahifalari).
- `collectAssistantLinks(...)` → javob ostidagi **«Ochish» tugmalari**, faqat
  ishlatilgan ma'lumot manbasidan (topilgan buyurtma/mijoz va tool sahifasi).
  Bu yerga taxmin (joriy sahifa, savoldagi kalit so'z) qo'shma — javobda tilga
  olinmagan tugma chiqib, foydalanuvchini chalg'itadi.

**Guard:** `tools/assistant-pages-sync.spec.ts` — zaxira `PAGES` ni
`role-access.ts` MENYUSI bilan solishtiradi (marshrutlar bilan emas!) va
ikki tomonlama tekshiradi: menyuda yo'q sahifa lug'atda bo'lmasin (fantom),
menyudagi har bir sahifa lug'atda bo'lsin.

Ikkala guard ham `npm run build` (prebuild) va `npm test` da ishlaydi —
sinxronlik buzilgan kod build'dan o'tmaydi.

## Korxona sozlaydigan amal huquqlari (MUHIM)

Ba'zi amallarda rollar ro'yxati **korxona sozlamasidan** olinadi — turli
korxonada ish turlicha taqsimlanadi (sexga qabulni birida qadoqlovchi, birida
yuvuvchi qiladi).

**Yagona manba:** `backend/src/common/permissions/action-permissions.ts`
(`COMPANY_ACTION_CATALOG`). Har amalda `defaultRoles` (sozlanmagan korxona) va
`assignableRoles` (sozlamada tanlash mumkin bo'lgan rollar). **Korxona rahbari
har doim ruxsatli** — u ro'yxatda saqlanmaydi, `resolveActionRoles` qo'shadi.
Saqlash: `companies.action_permissions` (JSONB). Bo'sh massiv = «faqat rahbar»,
kalitning yo'qligi = «default rollar».

**Yangi amal qo'shsang, TO'RTALASINI ham ulash shart** (aks holda ruxsat yarim
ishlaydi):
1. Endpoint — `@Roles(...)` o'rniga `@RequiresAction(...)` + controllerda
   `ActionPermissionGuard`. Menyuni yashirish himoya EMAS.
2. Frontend menyu/marshrut — `lib/role-access.ts` (`canDoAction`, perms
   parametri `/companies/branding` dan keladi).
3. Bildirishnoma qabul qiluvchilari — `notification-recipients.service.ts`
   (`companyPermissions.rolesFor`), aks holda ruxsat berilgan xodimga xabar
   bormaydi.
4. AI bilim bazasi — `knowledge/index.ts` da «kim qila oladi» matni.

Sozlamalar UI: «Sozlamalar → Ish qoidalari». O'zgarish domain audit'ga tushadi.

## Sozlanadigan «jismoniy joy» maydonlari (MUHIM)

Buyum uch nuqtada qo'lma-qo'l o'tadi va har birida «qayerga qo'yildi» so'raladi.
Bu hamma korxonaga kerak emas, shuning uchun har maydonning rejimi sozlanadi:
**o'chirilgan / ixtiyoriy / majburiy**.

**Yagona manba:** `backend/src/common/settings/field-rules.ts`
(`COMPANY_FIELD_DEFAULTS`). Saqlash: `companies.field_rules` (JSONB).
Defaultlar bugungi xatti-harakat: `intake_location` — off (yangi),
`packaging_rack` va `warehouse_location` — required.

- Sexdagi joy — `orders.intake_location`, qabulda, **buyurtma** darajasida.
- Javon raqami — `order_items.rack_number`, qadoqlash yakunida, **buyum** darajasida.
- Ombor joyi — `orders.warehouse_location`, omborga joylashtirishda.

**Qoida:** majburiylikni servisda `companyFieldRules.normalize(...)` hal qiladi,
DTO'da emas — `@IsNotEmpty` qo'ysang sozlama ishlamay qoladi. Frontend faqat
ko'rsatadi/yashiradi (`lib/field-rules.ts`), qaror har doim serverda.

## Sozlanadigan MUDDATLAR (MUHIM)

Vaqtga bog'liq raqamlar kodda qotib turmasin: quritish qancha davom etadi,
eslatma qancha oldin keladi, tezkor buyurtma qancha kutadi — bularning
hammasi korxonaga qarab boshqacha.

**Yagona manba:** `backend/src/common/settings/timing-rules.ts`
(`COMPANY_TIMINGS`). Saqlash: `companies.timing_rules` (JSONB).
Defaultlar bugungi xatti-harakat: `drying_hours` = **0** (quritish
kutilmaydi), eslatma 60/15 daqiqa, tezkor 20/45 daqiqa.

- **Quritish** — `drying_hours > 0` bo'lsa yuvilgan buyum DARHOL qadoqlashga
  tayyor emas. Router «tayyor bo'ladi: <vaqt>» deb yozadi
  (`item_drying`), «tayyor» xabarini esa scheduler yuboradi
  (`dryingReadyReminders` → `item_dry_ready`). 0 bo'lsa eski yo'l:
  `item_washed` darhol ketadi.
- **Scheduler barcha korxonalarni bir tikda ko'radi**, shuning uchun so'rov
  oynasi eng KENG sozlama bo'yicha ochiladi, keyin har buyurtma o'z
  korxonasining chegarasi bilan filtrlanadi
  (`CompanyTimingsService.forCompanies` — bitta so'rov, N+1 emas).
- Eslatma «claim» kaliti sozlamaga bog'liq emas (`pickupFirst:` / `pickupLast:`),
  aks holda sozlama o'zgarganda eslatma qayta yuborilardi.
- **Quritish faqat bildirishnoma emas — NAVBAT ham.** Hali quriyotgan buyum
  qadoqlovchi navbatida ko'rinmaydi va `startPackaging` uni rad etadi
  (`applyDryingFilter`, `ensureDried` — `orders.service.ts`). Faqat xabarni
  kechiktirish yetmaydi: ro'yxatda tursa qadoqlovchi ho'l buyumni qadoqlab
  yuboradi. Bosh sahifadagi hisob ham shu filtr bilan.

**Shoshilinch — tezkordan ALOHIDA chegara.** Ikkalasi bitta sozlamani
ishlatsa shoshilinchning ma'nosi qolmaydi, shuning uchun `urgent_wait_minutes`
va `urgent_stage_minutes` alohida (defaultlari qat'iyroq: 10/25 ↔ 20/45).
Guard: `timing-rules.spec.ts` shoshilinch chegarasi kichikroq ekanini
tekshiradi.

**Va'da muddati** — `standard_lead_days` (3), `express_lead_days` (1) va
`promise_hour` (18). Bu — «defaultlar bugungi xatti-harakat» qoidasining
ATAYLAB qilingan istisnosi: avtomatik va'da yangi imkoniyat, uni butunlay
o'chirish `companies.auto_promise_enabled` bilan. 0 kun = «o'sha kuni»
(tezkor xizmatda haqiqiy holat), shuning uchun o'chirgich alohida.
Tezkor standartdan uzoq bo'lolmaydi — `applyLeadDaysInvariant` saqlashda
ham, o'qishda ham qisadi. Batafsil: «Buyurtma turi, shoshilinch va va'da».

**Kunga bog'liq eslatmalar** (qarz, ombordan topshirish) `*_notice_days` bilan
necha kun oldin yuborilishini, `day_reminder_hour` bilan esa qaysi soatda
yuborilishini oladi. 0 kun = faqat o'sha kuni. Sifat qo'ng'irog'i soati —
`quality_call_hour`.

Sozlamalar UI: «Sozlamalar → Ish qoidalari → Muddat va eslatma sozlamalari»
(to'rt guruh: Va'da muddati, Sex, Eslatmalar, Tezkor va shoshilinch).

**Sozlanmasligi kerak bo'lganlar** (ataylab kodda): cron oralig'i, so'rov
oynasi chegaralari (`MAX_REMINDER_LEAD_MINUTES` va h.k.), bruteforce
oynasi/chegarasi (xavfsizlik), obuna ogohlantirish kunlari (platforma
qoidasi), push token eskirishi, biznes vaqt mintaqasi.

## Buyurtma turi, shoshilinch va va'da muddati (MUHIM)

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

### Va'da muddati avtomatik

`common/utils/promise-deadline.util.ts` + `common/services/order-promise.service.ts`.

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
  topshiriladi» (`utils/promise-preview.ts` → `promiseLeadDays`, kun soni
  `/orders/form-data` → `promiseRules` dan). Kun sonini matnga qotirmang —
  u korxona sozlamasidan keladi.
- Bo'sh sana maydoni turgan bo'lsa operator uni to'ldiradi, to'ldirilishi
  bilan `promise_manual` yoqilib, buyum qabul qilinganda avtomatik hisoblash
  O'CHIB qoladi. Shuning uchun qo'lda kiritish faqat «Boshqa sana kelishildi»
  tugmasi ortida. Tahrir oynasida maydon ochiq — u yerda o'zgartirish ataylab
  qilinadi.

### Joyida yuvishda TUR ham, SHOSHILINCH ham YO'Q (MUHIM)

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

## Buyurtma moduli — sohalarga bo'lingan (MUHIM)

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

## Buyum buyurtmadan CHIQIB KETISHI (MUHIM)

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
buyurtma sahifasida ham u chizilgan holda, qizil belgi bilan turadi. Aks
holda belgilagan odam «hech narsa bo'lmadi» deb o'ylardi va amal
o'chirishdan farq qilmasdi.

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

## Buyurtma tarixi (jurnal) — yozish qoidalari (MUHIM)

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

### Tarixni EKRANDA ko'rsatish (MUHIM)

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

## Bildirishnoma mavzulari — to'liqlik qoidasi (MUHIM)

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

**Kanal holati:** Telegram real ishlaydi (platforma/korxona boti). SMS —
`sms.channel.ts` hozircha faqat log qiladi, provayder ulanmagan.

## Bildirishnoma matni — KIM, QANCHA, KIMGA (MUHIM)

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

## Platforma (super admin) tomoni — MUHIM

**Platformaning o'z korxonasi mijoz EMAS.** Super admin ham bir korxonaga
biriktirilgan (`users.company_id` majburiy), lekin u SaaS mijozi emas:
ro'yxat, statistika, MRR va trendlarga kirmaydi, arxivlash/o'chirish esa
umuman taqiqlangan (u bilan birga super admin hisobi ham o'chib ketardi).
Belgisi ustunda saqlanmaydi — **super admin qaysi korxonada bo'lsa, o'sha
korxona platformaniki**: `common/services/platform-tenant.service.ts`
(`applyCustomerScope` / `isPlatform`). Yangi «mijozlar bo'yicha» so'rov
yozsang, shu scope'ni qo'sh.

**`super_admin` rolini korxona ichidan berib bo'lmaydi.** Rol ro'yxati
`COMPANY_ASSIGNABLE_ROLES` (enum'dan hosil bo'ladi) bilan qulflangan — aks
holda korxona rahbari o'ziga platforma huquqini ochib olardi. Guard:
`modules/users/user-role-guard.spec.ts`.

**Platforma paneli raqamlari bitta sof funksiyadan.** `platform-portfolio.ts`
(`buildPortfolio`) — kartalar, doiraviy diagramma va ish navbati SHU yerdan
chiqadi va hammasi **hisoblangan holat** (`resolveSubscription`) bo'yicha
sanaladi, xom `subscription_status` bo'yicha emas. Yangi ko'rsatkich qo'shsang
shu funksiyaga qo'sh, alohida `COUNT(*)` yozma — ilgari shu sababdan bitta
ekranda «4 faol» va «3 faol» yonma-yon turardi.

**Rahbarsiz korxona — o'lik korxona.** Unga hech kim kira olmaydi va ichidan
tuzatib bo'lmaydi, shuning uchun rahbar tayinlash/parol tiklash faqat
platformada: `POST /companies/:id/admins`,
`POST /companies/:id/admins/reset-password`. Panelda alohida karta va
`/companies?admin=none` filtri bor.

**Jurnalning yashash muddati ikki xil.** `domain_audit_logs` ilgari faqat
`companies.audit_retention_days` bo'yicha tozalanardi — ya'ni MIJOZ o'z
muddatini pasaytirib, platformaning to'lov/obuna dalilini o'chirib yubora
olardi. Endi «platforma dalili» (`entity_type = 'subscription'` YOKI
`actor_role = 'super_admin'`) alohida `platform_settings.
platform_audit_retention_days` bilan boshqariladi, **standart 0 = cheksiz**.
Korxonaning o'z sozlama tarixi esa o'z muddati bo'yicha qoladi. Guard:
`common/services/audit-retention.spec.ts`.

**Platforma izlari `/platform/audit` da ko'rinadi.** Korxona ichidagi «Nazorat
jurnali» tenant bilan chegaralangan, shuning uchun korxona ochish/arxivlash/
o'chirish va obuna amallari alohida sahifada. Jurnaldagi `note` — ichki kod,
UI'da `platformAudit.notes.*` orqali o'zbekchaga o'giriladi (yangi kod
qo'shsang tarjimasini ham qo'sh).

## Mobil ilova ↔ web ulashilgan qatlami (MUHIM)

`mobile/` — Expo (SDK 54) + expo-router + NativeWind. Unda **web bilan
ulashilgan domen qatlami** ishlatiladi: `frontend/src/modules/*` (axios
chaqiruvlari, zod sxemalari, tiplar, react-query hooklari) va
`frontend/src/i18n/locales` (tarjimalar). Nusxa YO'Q — Metro aliaslari
orqali o'sha fayllarning o'zi bog'lanadi (`mobile/metro.config.js`).

**Amaliy oqibati:** backend shartnomasi yoki menyu o'zgarsa, web va mobil
BIR VAQTDA yangilanadi. Modulga o'zgartirish kiritayotganda ikkala
platformani ham nazarda tuting.

- `mobile/src/lib/role-access.ts` — `frontend/src/lib/role-access.ts` ning
  re-eksporti. Sidebarga qo'shilgan yangi band mobil «Yana» ro'yxatida
  o'z-o'zidan chiqadi; mobil marshrutlari ham web yo'llari bilan bir xil
  yozilgan (`/my-pay`, `/debtors`, `/cash-handover` ...).
- Platformaga bog'liq qismlar mobil `src/` da: axios mijozi (SecureStore
  token'i), toast, i18n do'koni, dizayn tizimi.
- **Ikki fayl mobilda import qilinmaydi** (web'ga bog'langan):
  `modules/auth/hooks/useAuthMutations.ts` va
  `modules/notifications/hooks/useRealtimeStream.ts`. Ularni chiqaradigan
  barellar o'rniga chuqur import ishlatiladi.
- Yangi tarjima kaliti **to'rtala tilga** qo'shiladi; mobil-only matnlar
  `mobile.*` bo'limida. Guard: `mobile/npm run check:i18n`.

**Push bildirishnoma — to'rtinchi kanal.** `NotificationChannel.PUSH` mobil
ilovaga boradi (`notifications/channels/push.channel.ts`, `user_push_tokens`).
U ham mavzu sozlamasiga bo'ysunadi, ya'ni yangi bildirishnoma qo'shganda
«Bildirishnoma mavzulari» qoidasi push'ga ham taalluqli. Mijozga push yo'q —
u ilovadan foydalanmaydi.

Batafsil: `mobile/AGENTS.md`.

**Ulashilgan qatlam UI'ga bog'lanmasin.** `modules/*` dagi fayl web
komponentini import qilsa (masalan `@/components/ui/badge`), mobil uni
o'qiy olmaydi. Shu sababli sof ma'lumot/mantiq alohida faylga ajratiladi
va web ustiga o'z uslubini qo'yadi — namunalar:
`modules/reports/waiver-type-ids.ts` va
`modules/notifications/notification-icons.ts`.

## Buyruqlar (mobile/)
- `npm start` — Metro
- `npm run check` — i18n guard + TypeScript
- `npm run bundle:check` — iOS/Android bundle'ini haqiqatan yig'ib ko'rish
- `./scripts/web-preview.sh` — ilovani web'ga eksport qilib, brauzerda
  ko'rish/suratga olish (faqat vizual tekshirish uchun)

## Buyruqlar (backend/)
- `npm run start:dev` — ishga tushirish
- `npm test` — testlar (`.int.spec` chetlanadi)
- `npm run test:ai-sync` — AI sinxronlik guardlari (bilim bazasi + sahifa lug'ati)
- `npm run test:knowledge` — faqat bilim bazasi guardi
- `npm run migration:run` — migratsiyalar
