# Cleanet — Claude Code yo'riqnomasi

Gilam/soft yuvish korxonalari uchun multi-tenant SaaS ERP.

**Brend nomi — «Cleanet»** (shior: «Gilam yuvish biznesini boshqarish»).
Nomda «ERP» YO'Q va bu ataylab: xaridor — sex rahbari, u bu qisqartmani
ishlatmaydi. «ERP» faqat marketing matnida va texnik joyda qoladi.

**Belgi nomdan ATAYLAB ajratilgan.** Suv tomchisi ichidagi gilam rombi nom
o'zgarganda o'zgarmaydi, shuning uchun uning komponenti `BrandMark` deb
ataladi (brend nomi bilan emas) va fayllari `brand/` ildizida nomsiz turadi
(`mark.svg`, `tile.svg`, `icon.svg`…). Nom yozilgan logotiplar esa
`brand/<nom>/` papkalarida: `brand/cleanet/` joriy, `brand/alouddin/` — ko'rib
chiqilgan ikkinchi variant, ataylab o'chirilmagan. Yangi nom kerak bo'lsa
`brand/build-lockups.py` dagi `BRANDS` ga qo'shiladi.

**Ichki identifikatorlar ham «cleanet».** `localStorage` / persist kalitlari
(`cleanet-auth`, `-theme`, `-locale`, `-sidebar`, `-assistant-thread`,
`-login-*`), baza nomi (`cleanet_erp`) va JWT namuna sir (`cleanet-dev-secret…`)
brend bilan bir xil. Docker compose loyiha nomi ham `cleanet` (volume:
`cleanet_uploads` …).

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

**Sozlanadigan amalda ROL NOMINI matnga yozma (MUHIM).** «Qadoqlovchi
omborga joylashtirishini kutmoqda» — yolg'on: omborga kim qo'yishi
`WAREHOUSE_PLACE` sozlamasidan keladi va u korxonada yuvuvchi ham,
rahbar ham bo'lishi mumkin. Matn ROLSIZ yozilsin: «Buyurtma omborga
joylashtirilishi kutilmoqda». Bu holat/hint/bildirishnoma misollariga
ham taalluqli. Rolga bog'liq bo'lmagan matn (masalan «Yuvuvchi hozir
yuvyapti» — yuvish roli sozlanmaydi) bundan mustasno.

**Ombor va berib yuborish — BITTA amal:** `WAREHOUSE_DISPATCH`
(`warehouse_dispatch`). Qamrovi: omborga joylashtirish, sexdan
haydovchiga/mijozga berish, mijoz o'zi olib ketishini tasdiqlash.
Ilgari `warehouse_place` va `dispatch_confirm` alohida edi va ular
ajralib qolsa yarim ishlaydigan huquq chiqardi — odam javonga qo'ya
olardi-yu, o'sha buyumni berib yubora olmasdi. Sexga qabul
(`INTAKE_CONFIRM`) alohida qoladi: u oqimning boshqa uchida.

Migratsiya: `1790100000000-MergeWarehouseDispatchAction` — eski ikkala
JSONB kalitini BIRLASHMA (union) bo'yicha qo'shadi, kesishma emas:
kesishma olinsa mavjud xodimlar huquqdan ayrilar va ish to'xtardi.
Eski kodlar (`warehouse_place`, `dispatch_confirm`) faqat NAZORAT
JURNALIDA qoladi — `audit-format.ts` ularning nomini o'qiy olishi kerak,
shuning uchun tarjimalari o'chirilmagan.

**REJALASHTIRISH buyumni ombordan OLIB QO'YMAYDI (MUHIM).** Operator
yetkazishni rejalashtirganda holat `ready_for_delivery` ga o'tadi, lekin
gilam hali JAVONDA: uni sexdan beruvchi keyinroq olib chiqadi. Shuning
uchun:
- «Omborda» bo'limi holatga emas, JISMONIY holatga qaraydi —
  `warehouse_location IS NOT NULL AND workshop_released_at IS NULL`.
  Aks holda buyurtma ombordan darrov yo'qolar va ombor xodimi javonda
  nima turganini ko'rmasdi. Sonlar ham shu qoida bilan.
- `RETRIEVED_FROM_STORAGE` hodisasi rejalashtirishda EMAS, sexdan
  berishda (`workshopReleasedAt`) yoziladi — buyum aynan o'shanda
  javondan olinadi.
- Kartada «Yetkazish rejalashtirilgan — sexdan berilguncha omborda
  turadi» deb yoziladi, ya'ni ombor xodimidan boshqa amal kutilmaydi.
- Rejalashtirish oynasining izohi ham shuni aytadi
  (`tasks.warehouse.scheduleHint`): «buyum omborda qoladi — haydovchi
  kelganda sexdan beriladi». Ikkala matnda «javon» emas, OMBOR deyiladi:
  «javon» tizimda qadoqlash javoni ham (`packaging_rack`), ya'ni ombor
  haqidagi jumlada u ikkinchi ma'no berib, buyum qayerda turganini
  noaniq qilardi. Ilgari u yerda «buyurtma ombordan
  chiqariladi» deb yozilgan edi — oyna yopilishi bilan bajarilgan ish
  haqidagi yolg'on xabar: gilam hali javonda, uni keyinroq boshqa odam
  olib chiqadi. Matnda rol nomlanmaydi (`WAREHOUSE_DISPATCH` sozlamasi).

**Ombor sahifasi — IKKI BO'LIM, aralashmaydi.** `pending_storage` («Omborga
qo'yish» — bajariladigan navbat, sidebar badge'i shuni sanaydi) va
`in_storage` («Omborda» — javondagi zaxira, mijoz so'raganda yetkazish
rejalashtiriladi) alohida bo'limlar. Odatiy bo'lim — qo'yish navbati.
Ilgari ikkalasi bitta ro'yxatda aralashib turardi va faqat «Holat»
dropdown'i bilan ajratilardi: odam qaysi qatorni qo'yishi kerakligini
kartani o'qib chiqmaguncha bilmasdi. Joylashtiruvchida bo'lim tanlash
yo'q — uning ishi faqat qo'yish.

Bo'lim sonlari (`GET /orders/warehouse/counts` → `pendingStorage`,
`inStorage`) holat filtridan MUSTAQIL hisoblanadi, muddat sonlari
(`overdue/today/upcoming`) esa tanlangan bo'lim ICHIDA — aks holda
bo'limni almashtirish ikkinchisining sonini ham o'zgartirib yuborardi.

**Ikkala bo'lim ham sahifani ocha oladigan HAR KIMGA ko'rinadi.** Javonga
qo'ygan odam o'sha javondan buyumni topishi ham kerak; uni faqat «qo'yish»
navbatiga qamash — omborni boshqaradigan odamga omborni ko'rsatmaslik
demakdir. Ilgari qamov ROL bo'yicha edi (`role === 'packager'`), holbuki
huquq SOZLAMADAN keladi: bir xil huquqli yuvuvchi ikkala bo'limni ko'rar,
sozlamada belgilangan qadoqlovchi esa bo'sh sahifaga tushib qolardi.
Guard: `frontend/src/pages/warehouse-sections.spec.ts`.

## Sozlanadigan «jismoniy joy» maydonlari (MUHIM)

Buyum uch nuqtada qo'lma-qo'l o'tadi va har birida «qayerga qo'yildi» so'raladi.
Bu hamma korxonaga kerak emas, shuning uchun har maydonning rejimi sozlanadi:
**o'chirilgan / ixtiyoriy / majburiy**.

**Yagona manba:** `backend/src/common/settings/field-rules.ts`
(`COMPANY_FIELD_DEFAULTS`). Saqlash: `companies.field_rules` (JSONB).
Defaultlar: `intake_location`, `drying_location`, `packaging_rack` va
`warehouse_location` — hammasi **required** (so‘raladi). Korxona
o‘zi o‘chirishi yoki ixtiyoriy qilishi mumkin.

- Sexdagi joy — `orders.intake_location`, qabulda, **buyurtma** darajasida.
- Javon raqami — `order_items.rack_number`, qadoqlash yakunida, **buyum** darajasida.
- Ombor joyi — `orders.warehouse_location`, omborga joylashtirishda.

### Joylar sxemasi — qadoqlash javoni va quritish joyi (MUHIM)

Ikkala sozlama BITTA modelni ulashadi va shuning uchun bitta faylda
turadi (`slot-layouts.ts`): joy kodlari, bandlik, «sxemadan tashqarida»
qoidasi va tanlov komponenti (`SlotPicker`) umumiy. Ikki nusxa qilib
yozilsa ular ajralib ketardi.

#### Qadoqlash javoni

Javon raqami erkin matn bo'lganda har qadoqlovchi o'zicha yozardi
(«2-qator», «2 qator», «II»), buyumni izlagan odam esa qaysi yozuv qaysi
javon ekanini taxmin qilardi. Endi korxona javonini bir marta
ta'riflaydi (`companies.packaging_racks`, JSONB), qadoqlovchi esa tayyor
joylardan BIRINI tanlaydi.

**Javon ikki xil bo'ladi va rejim SOZLANADI** (`mode`):

| Rejim | Sozlama | Joy kodi |
|---|---|---|
| `grid` — matritsa (**DEFAULT**) | `{rows, columns}` — 3×4 = 12 joy | A1, A2 … C4 |
| `linear` — chiziqli | `{rows}` = joylar soni (`columns` doim 1) | A, B, C … |

Matritsada qator harf bilan belgilanadi: «3-2» kabi ikki raqamli kod
qaysi biri qator ekanini ko'rsatmaydi. Chiziqli javonda esa QATOR
tushunchasi YO'Q, shuning uchun kodda raqam ham bo'lmaydi — «A1» deyish
mavjud bo'lmagan o'lchamni o'ylab topish bo'lardi. Shu sababdan
`normalizeRackSlot` har rejimda o'z shaklini talab qiladi: chiziqlida
`A1`, matritsada esa yolg'iz `A` rad etiladi.

`mode` kaliti yo'q bo'lsa — `grid`. Sxema kiritilgunga qadar faqat
matritsa bor edi, ya'ni eski yozuvlar avtomatik to'g'ri o'qiladi.

**Yagona manba:** `backend/src/common/settings/slot-layouts.ts`, uning
web/mobil oynasi `frontend/src/modules/orders/utils/slot-layouts.ts`.
Default `rows: 0` = **sxema sozlanmagan**, ya'ni bugungi xatti-harakat:
javon erkin matn bo'lib qolaveradi. Sxemaning O'ZI maydonni majburiy
qilmaydi — majburiylik avvalgidek `field_rules.packaging_rack` dan.

**Ekranda ikki xil chiziladi:** matritsa — qator harfi bilan to'r,
chiziqli — o'raladigan oddiy ro'yxat. Chiziqli javonni ham qator
gutteri bilan chizish mavjud bo'lmagan tuzilmani ko'rsatgan bo'lardi
(`rackSlotRows` chiziqlida ataylab bo'sh massiv qaytaradi, ro'yxat
`rackSlotList` dan keladi).

**Joy BAND bo'lib qolmaydi.** Bitta joyga bir nechta gilam sig'adi,
shuning uchun tanlov to'silmaydi — faqat har joyda hozir nechta buyum
turgani ko'rsatiladi (`GET /orders/packaging-racks`). Sanoq JISMONIY
holat bo'yicha: `RACK_PLACED_STATUSES` (packaged / pending_storage /
ready_for_delivery), buyurtma sexdan chiqarilmagan
(`workshop_released_at IS NULL`) va omborga ko'chirilmagan
(`warehouse_location IS NULL`) — ombor javoni boshqa joy.
`packaging` ataylab sanalmaydi: javon oldindan belgilangan bo'lsa ham
buyum hali qadoqlovchining QO'LIDA, va uni sanash odamga o'z buyumini
«A1 · 1 ta» deb ko'rsatib, joy bandmi degan savolga yolg'on javob
berardi.

**Buyurtma bir NECHTA javonda turishi mumkin.** Katta buyurtma bitta
katakka sig'maydi, shuning uchun navbat javobida IKKI narsa keladi:
- `orderRacks` — buyurtmaning boshqa buyumlari turgan BARCHA javonlar
  (`{code, itemCount}`, joriy buyumsiz). Hammasi to'rda belgilanadi va
  matnda sanab o'tiladi («A1 (2 ta), A2 (3 ta)»). Faqat bittasini
  ko'rsatish buyurtmaning yarmi qayerdaligini yashirib qo'yardi.
- `orderRackNumber` — taklif, ya'ni **OXIRGI qo'yilgan** javon. Birinchi
  qo'yilganini taklif qilish noto'g'ri: buyurtma A1 dan A2 ga ko'chgan
  bo'lsa (A1 to'lgani uchun), odam yana to'lgan javonga yuborilardi.

Taklif tanlab qo'yiladi, lekin **majburlanmaydi** — joy to'lib qolgan
bo'lishi mumkin, aks holda odam yolg'on joy tanlashga majbur bo'lardi.

**Oldindan tanlangan joyning SABABI har doim yozilishi kerak.** Ilgari
izoh faqat «tanlangan ≠ taklif» bo'lganda chiqardi, ya'ni aynan
oldindan tanlangan holatda ko'rinmasdi va qadoqlovchi «A1 ni kim
tanladi?» degan savol bilan qolardi (`rackPicker.suggestedSelected`).

Taklif komponent holatida SAQLANMAYDI (`rack === null` = «odam hali
tanlamagan»), aks holda yonidagi buyum qadoqlangach taklif eskirib
qolardi.

**Server mijozga ishonmaydi:** `normalizePackagingRack` rejimni ham,
to'rni ham tekshiradi (`a1` → `A1`), `assertRackSlot` esa javon
ixtiyoriy bo'lgan chaqiruvlarda (qadoqlashni boshlash, admin tuzatishi)
faqat to'rni. To'rdan tashqaridagi kod jimgina saqlansa buyum mavjud
bo'lmagan joyda «turgan» bo'lardi.

**O'lcham kichraytirilsa yoki REJIM almashtirilsa eski joylar
TOZALANMAYDI** — gilam jismonan o'sha javonda turibdi (matritsadan
chiziqliga o'tilsa barcha `A1` kodlari sxemadan tashqarida qoladi). Ular
javobning `outside` ro'yxatida qaytadi va tanlov oynasida «sxemadan
tashqarida» deb ko'rsatiladi.

Sozlamalar UI: «Sozlamalar → Ish qoidalari → Qadoqlash javoni».
Guardlar: `common/settings/slot-layouts.spec.ts` (backend) va
`modules/orders/utils/slot-layouts.spec.ts` (frontend — mantiq hamda
joy kiritiladigan ekranlar `SlotPicker` qobig'ini ishlatishini tekshiradi;
xom `Input` qo'yilsa odam yana erkin matn yozib, backend uni rad etardi).

### Quritish joyi va sexdagi joy — CHIZIQLI + «tezkor uchun» (MUHIM)

Quritish joyi (`companies.drying_locations`) va sexdagi qabul joyi
(`companies.intake_locations`) ham xuddi javon modeli bilan tanlanadi.
Ikkalasi BIR XIL: tozalash `sanitizeExpressSlots`, tanlov `SlotPicker`,
sozlamalar kartasi `ExpressSlotsCard` — ataylab bitta joyda, aks holda
qoidalar ajralib ketardi. Javondan ikki farqi bor:

**1. Ko'rinish tanlovi YO'Q — har doim chiziqli.** Bu javonlarda qavat
tushunchasi yo'q, shuning uchun `sanitizeExpressSlots` mijoz `grid`
yuborsa ham `linear` ga keltiradi va sozlamalarda rejim tanlovi
ko'rsatilmaydi. Bo'lmagan tanlovni ko'rsatish odamni chalg'itardi.

**2. Joyni «tezkor uchun» belgilash mumkin** (`express: ['A','B']`).
Belgilangan joy TAQIQ EMAS: oddiy buyurtmani ham o'sha yerga qo'yish
mumkin, shunchaki taklif qilinmaydi. Aksincha ham — tezkor buyurtma
boshqa joyga qo'yilaveradi. Taqiq qo'yilsa «joy bor, lekin ishlatolmaysan»
degan holat chiqardi.

**Tezkor VA shoshilinch — ikkalasi ham.** `order_type = 'express'` yoki
`is_urgent = true` bo'lsa tezkor joy taklif qilinadi: ikkalasi ham «bu
tezroq chiqishi kerak» degani va shoshilinch standart buyurtma quritishni
kutib qolmasligi kerak. Bu — CLAUDE.md dagi «tezkor ≠ shoshilinch»
qoidasining ATAYLAB qilingan birlashtirilgan nuqtasi: bu yerda gap
muddat yoki navbat emas, JISMONIY joy haqida.

**Quritishda taklif tartibi** (`QueueItemCard`):
1. buyumning o'z joyi (oyna qayta ochilganda yo'qolmasin);
2. buyurtmaning boshqa buyumi quriyotgan joy (`orderDryingLocation`) —
   buyumlar birga tursin;
3. tezkor/shoshilinch bo'lsa — `suggestExpressSlot`, ya'ni tezkor
   joylardan **ENG BO'SHI**. Birinchisini berish hamma buyumni A ga
   yig'ib, B–C ni bo'sh qoldirardi.

**Sexdagi joyda 2-qadam YO'Q** — joy BUYURTMA darajasida
(`orders.intake_location`), ya'ni «boshqa buyum qayerda» degan savol
ma'nosiz. Yagona taklif tezkor joydan keladi.

**Bandlik jismoniy holat bo'yicha.** Quritishda faqat `washed`: buyum
quritishga yuvish yakunida qo'yiladi va qadoqlash boshlanganda olinadi.
Sexdagi joyda `queued` va `washing`: qabul qilinmagani hali joyga
qo'yilmagan, yuvilgani esa quritishga ko'chgan. Sexdagi joy buyurtma
darajasida bo'lsa ham bandlik BUYUM bo'yicha sanaladi — javonda turgani
gilamlar, buyurtma emas.

**Sxemadan tashqaridagi tezkor belgisi SAQLANMAYDI** — joylar soni
kamaytirilsa «F» hech qachon ko'rinmaydi, sozlamada esa nimadir bor deb
o'ylatib turardi. Joyning O'ZIDAGI eski yozuvlar esa tegilmaydi (buyum
jismonan o'sha yerda).

### Ombor joylari — CHIZIQLI, tezkor belgisisiz (MUHIM)

Ombor joyi (`companies.warehouse_locations`) ham chiziqli (A, B, C …),
lekin **«tezkor uchun» belgisi YO'Q va bu ataylab**: tezkorlik ishning
TEZLIGI haqida, ombor esa buyum ish tugagach mijoz kelguncha yotadigan
joy — u yerda tezlik tushunchasi qolmagan.

Shuning uchun taklif ham faqat bitta manbadan: buyum ombordan chiqib
QAYTGAN bo'lsa `previous_warehouse_location`. U ham majburiy emas —
eski joy band bo'lishi mumkin.

**Bandlik JISMONIY holat bo'yicha:** joy yozilgan va buyum hali sexdan
chiqarilmagan (`workshop_released_at IS NULL`) — «Omborda» bo'limi bilan
BIR XIL qoida. Yetkazish rejalashtirilgani buyumni javondan olmaydi,
shuning uchun holat bo'yicha filtrlash noto'g'ri bo'lardi.

Sozlamalarda uchala chiziqli javon bitta komponentdan chiziladi
(`LinearSlotsCard`), omborda `withExpress={false}`.

Sozlamalar UI: «Sozlamalar → Ish qoidalari → Sexdagi joy / Quritish
joylari / Ombor joylari».

**Ombor izlari yetkazish REJALASHTIRILGANDA tozalanmaydi (MUHIM).**
Operator mijoz bilan vaqt kelishganda gilam hali JAVONDA turadi — uni
keyinroq sexdagi odam borib oladi. Ilgari `assignDeliveryDriver`
`warehouse_location` ni o'sha yerda o'chirardi va «Sexdan berish»
navbatidagi buyurtmada javon raqami YO'Q bo'lardi: buyumni olib kelishi
kerak bo'lgan odam qayerdan izlashni bilmasdi. Tozalash faqat buyum
JISMONAN chiqqanda — `clearedStorageFields()`
(`common/utils/order-storage.util.ts`): sexdan berib yuborilganda
(`workshopReleasedAt`) va mijoz o'zi olib ketganda.

**Olib berish sanasi BITTA — reja taxminni almashtiradi (MUHIM).**
Ombor kartasida ikki sana uchrashadi: `expected_retrieval_at` — omborga
qo'yishda kiritilgan TAXMIN («mijoz bir hafta ichida oladi»), va
`delivery_scheduled_at` — mijoz bilan KELISHILGAN aniq vaqt. Taxmin
reja paydo bo'lgach ham o'chirilmaydi (kiritilgan qaror tarixda qolsin),
shuning uchun ilgari kartada bir-biriga zid ikki muddat turardi:
«Olib berish: 12-sentabr» yozuvi yonida haydovchi 10-sentabrga
rejalashtirilgan bo'lardi va ombor xodimi qaysi biriga ishonishini
bilmasdi. Muddat chiplari («Kechikkan/Bugun/Kelgusi») va ro'yxat tartibi
ham eskirgan taxminga qarardi.

Qaror BITTA joyda: `frontend/src/modules/orders/utils/warehouse-retrieval.ts`
→ `resolveRetrievalDate` (web va mobil ulashadi) va uning SQL aksi
`order-query.service.ts` → `effectiveRetrievalSql`
(`COALESCE(delivery_scheduled_at, expected_retrieval_at)`). Filtr, sonlar
va tartib SHU ifoda ustida ishlaydi. Eskirgan taxmin YO'QOLMAYDI — u
so'nik iz bo'lib qoladi («Taxminiy edi: …»), jismoniy joylar
ro'yxatidagidek: sana surilgani ko'rinsin, lekin amaldagi sana bilan teng
huquqda turmasin.

Shuning uchun ombor navbati javobida `deliveryScheduledAt` va
`deliveryDriverName` ham qaytadi — ular bo'lmasa frontenddagi qaror o'lik
shox bo'lib qolardi (maydon har doim bo'sh kelib, taxmin ko'rinardi).
Rejalashtirish oynasi taxmin bilan to'ldiriladi (operator mijoz bilan
aynan shu sana haqida gaplashadi), lekin majburlanmaydi.
Guard: `modules/orders/utils/warehouse-retrieval.spec.ts`.

### Haydovchi bo'limlari — «Mashinada» IKKALA oqimda ham (MUHIM)

Haydovchi bir reysda bir nechta buyurtmani yuklaydi, shuning uchun
«yuklangan» va «hali yuklanmagan» bitta ro'yxatda turmasligi kerak —
odam har kartani ochib o'qimaguncha nima qilishini bilmaydi (aynan
ombordagi `pending_storage` ↔ `in_storage` ajratmasi bilan bir xil
sabab).

- **Olib kelish:** `pool → assigned → en_route → in_van → picked_up`.
  Chegara — `pickup_in_van_at` (haydovchi «Mashinaga oldim»).
- **Yetkazish:** `pool → assigned → in_van → en_route → delivered`.
  Chegara — `workshop_released_at` (dual topshirish yopilgan payt).

**Tab tartibi ataylab boshqacha:** olib kelishda gilam yo'lning
OXIRIDA (mijozda) yuklanadi, yetkazishda esa BOSHIDA (sexdan olinadi).

«Menda» = sexdan hali OLINMAGAN (javonga borish kerak), «Mashinada» =
OLINGAN (mijozga haydash kerak). «Yetkazishni boshlash» tugmasi faqat
«Mashinada» da. Guardlar: `modules/orders/delivery-in-van.spec.ts`
(backend), `pages/tasks/pickup-handover.spec.ts` (frontend).

### Sexga TOPSHIRISH ham ikki tomonlama (MUHIM)

Haydovchi «Sexga topshirish» bosgani bilan mas'uliyat O'TMAYDI — gilam
hali mashinada yoki sex eshigida bo'lishi mumkin. Shuning uchun
buyurtma `pending_intake` ga o'tadi-yu, haydovchining **«Mashinada»**
ro'yxatida qoladi («qabul tasdiqlashi kutilmoqda» belgisi bilan) va u
topshirishni **bekor qila oladi**
(`POST /orders/:id/complete-pickup/undo` → `PICKUP_HANDOVER_UNDONE`).
Uzilish faqat `confirmIntake` da. Ilgari tugma bosilishi bilan
buyurtma faqat o'qiladigan «Topshirildi» tarixiga tushar, xato bosilsa
gilam tizimda hech kimda qolmasdi.

- «Topshirildi» bo'limi endi = sex QABUL QILGAN. Tasdiqlanmagani u
  yerdan ataylab chiqarib tashlanadi, aks holda buyurtma ikkala
  bo'limda ham ko'rinardi.
- Bekor qilish faqat sex ish boshlamagan bo'lsa: hamma buyum hali
  `pending_intake` bo'lishi shart (biror buyum qabul qilingan yoki
  «kelmadi» deb belgilangan bo'lsa — yo'q).
- `picked_up_at` tozalanadi, ya'ni **va'da muddati ham yo'qoladi** —
  buyum qo'lga tekkani bekor qilinmoqda.

Guardlar: `modules/orders/pickup-handover.spec.ts` (backend),
`pages/tasks/pickup-handover.spec.ts` (frontend + mobil).

### Yetkazishdan QAYTGAN buyum (MUHIM)

**1. Qaytarish ham IKKI TOMONLAMA.** Sexdan chiqishda ikki tomon
tasdiqlaydi (`workshop_dispatch_staff_at` + `workshop_dispatch_driver_at`),
qaytishda ham shunday: haydovchi «qaytardim» bosganda `return_handed_at`
yoziladi, lekin **haydovchi biriktirilgan qoladi** — gilam hali mashinada
bo'lishi mumkin. Vazifa uning «yo'lda» ro'yxatida «sex tasdiqlashini
kutmoqda» bo'lib turadi va u **bekor qila oladi**
(`POST /orders/:id/return-to-storage/undo` → `RETURN_HANDOVER_UNDONE`).
Uzilish faqat `confirmIntake` da. Ilgari «qaytardim» bosilishi bilan
buyurtma haydovchidan uzilardi va gilam tizimda hech kimda bo'lmay
qolardi.

**2. Qayerdan chiqqan bo'lsa o'sha yerga qaytadi.** Qabulda odatiy taqdir
buyumning KELIB CHIQISHIGA qarab taklif qilinadi:

| Qayerdan | Odatiy taqdir | Joy |
|---|---|---|
| Ombordan (`previous_warehouse_location` to'lgan) | «Omborga qo'yish» | qabulda **OMBOR joyi so'raladi**, oldingi joy taklif qilinadi |
| Qadoqlashdan | «Qayta yetkazish» | qabulda **javon qayta so'raladi**, oldingi javon taklif qilinadi |

**Joy o'sha taqdirning joyi bo'lsin.** «Omborga qo'yish» tanlansa ombor
joyi so'raladi (sexdagi joy EMAS — ilgari shu chiqib, tanlov bilan savol
bir-biriga to'g'ri kelmasdi). Joy kiritilsa buyum DARROV omborga
joylashadi (`IN_STORAGE`, `STORAGE_CONFIRMED`): qabul qiluvchi gilamni
qo'lida ushlab turibdi va qaysi javonga qo'yishini biladi, boshqa odam
keyin kiritishini kutish ortiqcha qadam. Bo'sh qoldirilsa (sozlamada
o'chirilgan/ixtiyoriy) eski yo'l: «omborga qo'yish kutilmoqda».

**«Sexdagi joy» faqat «Qayta yuvishga» da** — boshqa taqdirlarda buyum
sexda qolmaydi. Ko'rinmaydigan majburiy maydon tugmani o'chirib
qo'ymasligi uchun majburiylik ham shu qoidaga ergashadi — **frontendda
ham, BACKENDDA ham**: `confirmIntake` da `needsIntakeLocation` shu
qoidani takrorlaydi. Ilgari backend uni har doim majburiy qilardi va
«omborga qo'yish» da ekranda mavjud bo'lmagan maydon uchun xato
chiqarardi.

**Yakuniy taqdir BIR MARTA hisoblanadi** (`finalDisposition`): admin
tanlovi > haydovchi tanlovi > standart (ombor). U uch joyda takrorlangan
edi — ajralib ketsa qaysi shox ishlashi noaniq bo'lardi.

`warehouse_location` sexdan berishda tozalanadi (buyum u yerda yo'q),
shuning uchun oxirgi joy `previous_warehouse_location` da ESLAB QOLINADI
(`releasedStorageFields`). Xotira faqat BIR qadamga: qabul tasdiqlanganda
tozalanadi — «ombor» taqdirida esa joy yozilgunicha (`confirmStorage`)
turadi. Aks holda keyingi safar qadoqlashdan chiqqan buyum ham «ombordan
kelgan» bo'lib ko'rinardi.

**3. Eski joy BAND bo'lishi mumkin** — shuning uchun joy majburlanmaydi,
«oldingi joyga / yangi joy» tanlovi beriladi. Qayta yetkazishda javon
QAYTA yoziladi: buyum mashinaga chiqib qaytgan, eski javonda turmaydi.

Guardlar: `modules/orders/return-handover.spec.ts` (backend),
`pages/tasks/return-flow.spec.ts` (frontend).

**BUYUM QAYERLARDAN O'TGANI KO'RINIB TURADI (MUHIM).**
`collectItemPhysicalLocations` HAMMA joyni qaytaradi — sexdagi joy,
quritish joyi va javon — va faqat JORIYSINI `current: true` bilan
belgilaydi. Ilgari u joriy bosqichga mos joydan boshqasini butunlay
tashlab yuborardi: gilam qadoqlangach «sexdagi joy» va «quritishdagi
joy» yo'qolib, buyum qayerlardan o'tgani jadvaldan bilinmasdi.

Ekranda joriy joy nuqta bilan belgilanadi va to'q rangda, o'tganlari
so'nik (`PhysicalLocationList`). Hammasini bir xil ko'rsatish
ro'yxatni o'qib bo'lmaydigan qilib qo'yardi.

**Lekin ISH JOYI kartasida faqat JORIY joy (MUHIM).** «Tayyor
buyurtmalar», ombor va haydovchi kartalarida odamning yagona savoli —
«gilamni qayerdan olaman?». Uchta joy bir qatorda («Sexdagi qabul joyi:
A1 · Quritish joyi: 2-qator · Qadoqlash javoni: A2») javobni ko'mib
tashlaydi: qaysi biri haqiqiy ekani faqat belgidan bilinardi, jadvalda
esa belgi ham yo'q. Shuning uchun kartalar
`currentItemPhysicalLocations` ni ishlatadi (`ReadyOrderItemsSummary`),
buyurtma tafsiloti va buyum sahifasi esa avvalgidek HAMMASINI —
u yerda savol boshqacha: «buyum qayerlardan o'tgan?».

**Ombordagi buyumda hech bir joy JORIY emas** — u qadoqlash javonidan
olinib ombor javoniga ko'chirilgan, ya'ni eski javonga yuborib
bo'lmaydi. `packaging_rack` ro'yxatda qoladi (iz sifatida), lekin
`current` bo'lmaydi. Ombor joyining o'zi buyurtma darajasida, alohida
qator bo'lib chiqadi.
Guard: `modules/orders/utils/warehouse-location.spec.ts`.

**Ombordaligining belgisi — `stored_at`, JOY EMAS (MUHIM).** Ombor joyi
maydoni korxona sozlamasida o'chirilgan bo'lishi mumkin va o'shanda joy
bo'sh bo'ladi-yu, gilam baribir javonda turadi. Faqat joyga qarasak
bunday korxonada eskirgan QADOQLASH javoni «joriy» bo'lib ko'rinardi —
buyumni izlagan odam allaqachon bo'shatilgan katakka yuborilardi.
Backenddagi ombor doirasi (`applyWarehouseScope`) ham shu ustunga
qaraydi. Frontendda qaror BITTA joyda: `isOrderInWarehouse`
(`modules/orders/utils/order-physical-state.ts`), `collectItemPhysical
Locations` esa `orderStoredAt` ni qabul qilib shuni chaqiradi.

### «BUYURTMA HOZIR QAYERDA» — statusdan ALOHIDA o'q (MUHIM)

`status` keyingi QADAMNI aytadi, gilam jismonan qayerda turganini esa
aytmaydi — va aytishi ham mumkin emas: bitta `ready_for_delivery` ostida
uch xil jismoniy holat bor (javonda / omborda / sexdan chiqarilgan), va
ombordagi buyurtmada yetkazish rejalashtirilgan ham, rejasiz ham
bo'ladi. Reja buyumni javondan OLMAYDI.

Foydalanuvchi buni «chalkashlik» deb ko'rsatgan edi va u haqli: ekranda
faqat badge turardi, ombor joyi esa HECH QAYERDA chizilmasdi. Xatoning
ildizi — `collectOrderPhysicalLocations` + `OrderPhysicalLocationList`
juftligi: ombor qatori uchun yozilgan, lekin hech qayerda CHAQIRILMAGAN
kod. Buyum qatorlari «omborga ko'chgan» deb ataylab so'nar, o'rniga
chiqishi kerak bo'lgan qator esa yo'q edi. Ikkalasi o'chirildi.

**Yagona manba:** `frontend/src/modules/orders/utils/order-physical-state.ts`
→ `resolveOrderPhysicalState(order)` (web va mobil ulashadi). Qaytaradi:
`place` (`warehouse` | `packaging_rack` | `released`), `locations` va
`deliveryPlanned`. `null` — javob buyurtma darajasida YO'Q: joyida
yuvish, yopilgan buyurtma yoki sex ishi davom etayotgan bosqich (u yerda
joy BUYUM darajasida bo'ladi va jadvalda ko'rsatiladi).

- `locations` BO'SH bo'lishi normal (joy maydoni o'chirilgan) — ekranda
 «joy belgilanmagan» deyiladi. «Gilam sexda» degan yolg'on taassurotdan
 yaxshi.
- Javonda bir nechta joy bo'lishi mumkin — HAMMASI qaytadi. Faqat
 bittasini ko'rsatish buyurtmaning yarmi qayerdaligini yashirardi.
- `packaging` holatidagi buyum javonda SANALMAYDI (buyum hali
 qadoqlovchining qo'lida) — backenddagi `RACK_PLACED_STATUSES` bilan
 bir xil qoida.
- Qaysi izoh chiqishi ham shu faylda (`physicalStateHintKey`), ekranda
 emas: aks holda web va mobil bitta buyurtmani boshqacha o'qirdi.
- Matnda ROL NOMLANMAYDI — sexdan kim berishi `WAREHOUSE_DISPATCH`
 sozlamasidan keladi.

**Matn BUYURTMA nomidan yoziladi** («Buyurtma omborda»), buyum nomidan
emas: javob buyurtma darajasida, bitta buyurtmada esa bir nechta buyum
bo'ladi (buyum darajasidagi joylar buyum JADVALIDA chiqadi). Ilgari
qator «Buyum hozir — Omborda: A» deb yozilar va foydalanuvchi buni
xato deb ko'rsatgan edi. Guard i18n blokida «buyum / буюм / предмет /
item» so'zini rad etadi.

Ekranda: web'da status badge'i ostidagi qator (`OrderPhysicalStateLine`),
mobilda holat kartasi ostidagi `Callout`.

**Joy — matnga qo'shilmaydi, alohida CHIP** (`A`, `A1`, `A2`): sarlavhaga
«: A» bo'lib qo'shilganda ko'z uni matndan ajratmasdi, buyurtma bir necha
javonda turganda esa vergul bilan sanalgan ro'yxat o'qilmas edi.
Qator UMUMAN BO'YALMAYDI (oddiy karta, rang faqat ikonka o'ramida va
chipda) — sahifada allaqachon qizil «shoshilinch» banneri bor, ikkinchi
bo'yalgan blok u bilan diqqat uchun kurashardi. Mobilda ham shu sababdan
ohang `warning` EMAS: buyurtmaning omborda turishi normal ish holati,
sariq banner esa uni muammo qilib ko'rsatardi.

Buyurtma tafsilotida bundan
tashqari OMBOR BLOKI bor: joy, omborga qo'yish sababi va taxminiy olib
berish sanasi. Taxminiy sana faqat REJA yo'q bo'lganda alohida qator —
reja paydo bo'lgach «Yetkazish vaqti» qatorining so'nik izohiga tushadi
(`resolveRetrievalDate`), aks holda ekranda bir-biriga zid ikki muddat
turardi.

Guard: `modules/orders/utils/order-physical-state.spec.ts` — mantiqni ham,
ikkala tafsilot ekrani qatorni chizishini ham, o'lik ombor komponenti
qaytib kelmaganini ham tekshiradi.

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

## Ish haqi davri — KUN chegarasi va tashib ketish (MUHIM)

**Chegara — BIZNES KUNI (Toshkent), lahza emas.** Yagona manba:
`common/utils/date-range.util.ts` → `businessDayEdge`, uni `parsePeriod`
chaqiradi. Hisobotlardagi `resolveDateRange` ham shu ikki helper ustida
(`startOfBusinessDay` / `endOfBusinessDay`) — ikkalasi bitta qoidaga
bo'ysunadi.

**Mijoz KALENDAR KUNINI yuboradi** (`2026-09-19`), `…T00:00:00` /
`…T23:59:59` satrini EMAS. Ilgari shunday satr yuborilar, jarayon esa UTC da
ishlagani uchun (`timezone.setup.ts`) chegara Toshkent yarim tuniga emas,
ERTALABKI 05:00 ga tushardi. Oqibati to'rt joyda ko'rinardi: davr boshidagi
00:00–05:00 ish kirmasdi, davr oxiridan keyingi 00:00–05:00 ish kirib ketardi,
SALARY chiqimi (`spentAt = to`) bir kun keyinga yozilardi va ekranda oxirgi
kun bir kun oldinga surilib ko'rinardi. Guardlar:
`common/utils/business-day-edge.spec.ts` (backend) va
`modules/payroll/period-boundary.spec.ts` (frontend — butun `frontend/src` da
shu shakl qaytib kelmaganini tekshiradi).

**Davr sanasi ekranda ham, qog'ozda ham ANIQ** — «Bugun/Ertaga» emas
(`useFormatDate().formatDateAbsolute`). Nisbiy nom o'qilgan kunga bog'liq:
imzolanadigan ro'yxatda «Davr: 1 sentabr — Ertaga» bo'lib chop etilgan qog'oz
ertasiga qaysi kun haqida ekanini ayta olmaydi. Guard:
`lib/format-date.absolute.spec.ts`.

### Yopilgandan KEYIN tushgan haq yo'qolmaydi

**O'zgaruvchi haq (m²/foiz) buyurtma YOPILGAN paytga bog'lanadi**
(`ord.completedAt`), ish qilingan paytga emas: summa faqat o'shanda aniq
bo'ladi. Shuning uchun yopish preview'ida (`includePaid = false`) so'rovda
PASTKI CHEGARA ATAYLAB YO'Q — faqat `paidAt IS NULL` va
`completedAt <= to`. Ya'ni qachondir o'tib ketgan, hali to'lanmagan ish
keyingi yopishda o'zi tushadi. Uchala manbada ham shunday: yuvish/qadoqlash
(`work_log.paidAt`), haydovchi (`pickup/deliveryPayrollId`), operator
(`operatorPayrollId`). Bu ustunlarni yangi shox yozsang ham tekshir —
ularsiz ish ikki marta to'lanadi.

`includePaid = true` (ko'rish/hisobot) esa aksincha, qat'iy oyna:
`completedAt BETWEEN from AND to`.

**Yakunlanmagan buyurtma yopishga kirmaydi va bu KO'RSATILADI** —
`getPendingCompletionStats` yopish ekranida «N ta buyurtmada ish bor, lekin
hali yetkazilmagan» deb ogohlantiradi. Ogohlantirishni olib tashlama: aks
holda odam yopgach haq qayerga ketganini bilmay qoladi.

**Kunlik asosiy haq esa KUN bo'yicha va faqat BIR MARTA.** U buyurtma
yopilishidan mustaqil (`collectDailyActivityDays` — yuvuvchida
`work_log.completedAt`, haydovchida `pickedUpAt`/`deliveredAt`, operatorda
`createdAt`), lekin `markDay` allaqachon yopilgan davr kunlarini o'tkazib
yuboradi (`isBusinessDayCovered`) — ikki marta to'lamaslik uchun. Oqibati:
kun yopilgandan KEYIN o'sha kunga birinchi ish yozuvi tushsa, o'sha kunning
kunlik bazasi olinmay qoladi. Shu sababdan davr kun OXIRIDA yopiladi.

### Xodim hisobi JONLI — yopish qoldiqni o'zgartirmaydi (MUHIM)

Qoldiq = **tasdiqlangan + to'planmoqda + cho'ntak chiqim − berilgan**:

```
accrued  payroll_entries (FINALIZED) + payroll_adjustments
pending  computeEmployeePay(yopilmagan oyna, includePaid = false)
```

**`pending` — formulaning TO'LA a'zosi, ko'rsatkich emas**
(`payroll-math.ts` → `computeAccountBalance`). Ilgari qoldiq faqat
YOPILGAN davrlardan yig'ilar, jarima esa (qayta yuvish, kechish, qo'lda)
hodisa kunida darhol ayirilardi — ya'ni **minus bugun, plyus oy
oxirida**. Kunlik ishlab kunlik oladigan xodimda bu ochiq yolg'on
berardi: bugun ishladi-yu qoldiq 0 bo'lar, jarima olgan bo'lsa MANFIY
chiqib «xodim qarzdor» deb turardi — holbuki kassir unga pul berishi
kerak edi. Sahifada buning uzr banneri turardi («Avval hisoblang, keyin
to'lang»).

**Yopish endi qoldiqni O'ZGARTIRMAYDI** — u faqat `pending` ni `accrued`
ga ko'chiradi (buxgalteriya muhri). Shuning uchun kassir yopishni
kutmasdan istalgan kuni to'lay oladi va `employee_payments` ning avans
mexanizmi oy oxirida o'zi hisob-kitob qiladi.

**Oyna — `resolveOpenPeriod`:** oxirgi yopilgan **DAVR** ertasidan
bugungacha — keyingi yopish aynan shu oraliqni muhrlaydi, ya'ni
yopilgandan keyin qoldiq sakrab o'zgarmaydi. Hech narsa yopilmagan
bo'lsa **O'TGAN oy boshidan** (joriy oy boshidan emas): aks holda har
oyning 1-kuni, avtomatik yopish o'tgan oyni muhrlaguncha, o'tgan oyning
asosiy maoshi qoldiqdan jimgina tushib qolardi. Undan uzoqqa ataylab
bormaydi — tizimga ulanishdan oldingi oylarning maoshi allaqachon
tashqarida to'langan pul. Yakka (`worker`) yopishlar oynani
qisqartirmaydi va `isBusinessDayCovered` filtridan o'tadi.

Ro'yxat va tafsilot BIR XIL oynadan oladi (`pendingByWorker`) — ikki
joyda ikki oyna bo'lsa qoldiqlar bir-biriga to'g'ri kelmasdi. Tafsilotdagi
ochiq formula ham `pending` ni ko'rsatadi (faqat noldan farqli bo'lsa),
aks holda hadlarni qo'shgan odam qoldiqdan boshqa son olardi.

Guard: `modules/payroll/live-balance.spec.ts`.

**Ekranda — OYLIK KO'CHIRMA, buxgalteriya atamasi EMAS (MUHIM).** Xodim
hisobi (web, xodimning o'z sahifasi, mobil) bank ko'chirmasi modelida:
tepada bitta raqam («Bu xodimga beriladi»), ostida oy bo'yicha KUNMA-KUN
qatorlar va har kun oxiridagi qoldiq. Ilgari bitta hisob uch xil
ko'rinishda turardi — hamma vaqt uchun jamlangan kvitansiya, to'rtta tab
(jurnal / mukofotlar / jarimalar / cho'ntak chiqimlari) va «Avans»,
«Hisob-kitob», «Mukofot berildi», «Ish haqi yopildi» turlari bilan
jurnal; foydalanuvchi «hamma narsa chalkashib ketyapti» deb ko'rsatgan.
Jamlangan summalar vaqt o'tgan sari tekshirib bo'lmas bo'lib o'sardi,
kunlik ish esa jurnalda UMUMAN yo'q edi — qoldiq har kuni o'sardi-yu,
nega o'sgani yozilmasdi (Uber/Wolt daromad ekrani shu savolga javob).

Ekranda faqat BESH so'z: **Ish** (kun qatori: o'sha kuni yopilgan
buyurtmalar + kunlik tarif; oklad alohida «Oylik maosh» qatori),
**Mukofot**, **Jarima**, **Xarajat qaytariladi**, **Berildi**. Avans,
hisob-kitob va xarajat qaytarish — kassir uchun bitta harakat, shuning
uchun hammasi «Berildi» turida (filtr ham bitta). Lekin qator SARLAVHASI
pul nima uchun berilganini aytadi: «Avans» va «Xarajat qaytarildi»
(`rows.reimbursement`) — ilgari xarajat qaytarish «Berildi» bo'lib,
sababi ostida kichik harfli izoh bo'lib turardi. Avans alohida tushuncha emas: qoldiqdan ko'p
berilsa qoldiq minusga o'tadi. Naqd berilgan mukofot BITTA qator
(`paidOut`, qoldiqqa ta'siri 0) — ilgari ikki qator bir-birini bekor
qilardi. Oyni muhrlash ko'chirmada qator bo'lmaydi.

**Yagona manba:** backend `modules/payroll/account-statement.ts`
(`buildAccountStatement`, `reconcileEvents`) va
`PayrollService.getStatement` (`GET /payroll/accounts/:id/statement`,
`GET /payroll/me/statement`, `?month=YYYY-MM`); web/mobil oynasi
`frontend/src/modules/payroll/account-statement.ts`, ekranlar
`AccountStatementView` (web) va `AccountStatementList` (mobil).

**INVARIANT: oy boshi + qatorlar = oy oxiri, joriy oyda oy oxiri =
xodim qoldig'i — so'mma-so'm.** Buning uchun oy boshi TO'G'RIDAN
hisoblanmaydi: `balance − Σ(oy boshidan keyingi barcha qatorlar)`.
Hisob va ko'chirma bitta joydan o'qiydi (`loadAccountCore`).
- Ish kunlarga `computeEmployeePay(..., { collectDays: true })` bilan
  bo'linadi (`dayWork`): o'zgaruvchi haq buyurtma YOPILGAN kunga,
  kunlik tarif ishlangan kunga. Oynadan oldin yopilgan, lekin hali
  to'lanmagan ish oyna BOSHIGA yoziladi.
- Muhrlangan oy kunlari qayta hisoblanadi, jami esa varaqadagi summaga
  tenglashtiriladi — farq alohida «Oylik varaqadagi tuzatish» qatori
  (`reconcileEvents`). Farqni yashirish ko'chirmani qoldiqdan jimgina
  ajratib yuborardi.
- Eng eski oy — xodim qo'shilgan oy YOKI eng eski yozuv (`firstMonth`).

**«Nimadan daromad keldi?» — buyurtma va ISH TURI bilan.** «Ish haqi»
qatori ostida har bir yopilgan buyurtma: raqami, xodim nima qilgani va
summasi — «#3 · Yuvish: Ko'rpacha yuvish 2 dona · Qadoqlash: Gilam yuvish
12 m² — 46 000» (`orderRefs[].lines`: `WorkLine` = rol + xizmat + birlik +
o'lcham; `groupWorkLines` ish oqimi tartibida). Faqat «Ish · 18 m² · 2 dona»
yozilganda xodim yuvdimi, qadoqladimi — bilinmasdi (foydalanuvchi shuni
ko'rsatgan). «Kutilmoqda» kartasi ham xuddi shu `lines` bilan.

**«Ish haqi» qatori YIG'ILGAN** (`openWorkDays`): yopiq holda faqat
«Ish haqi | N ta buyurtma yopildi | summa ⌄»; bosilsa ichki panelda
buyurtmalar (raqam belgisi · qilingan ish · summa) va pastida «Qanday
hisoblandi» (to'liq jadval oynasi). Ochiq ro'yxat kunlarni cho'zib,
hisob tarixini o'qib bo'lmas qilardi. Ajratgich hamma joyda «|».

**Kunlik maosh va ish haqi — IKKI qator** (`daily` tepada, `work` ostida). Kunlik
tarif ishlagan KUN uchun, ish haqi yopilgan BUYURTMALAR uchun: ular bitta
«Ish haqi · 3 ta buyurtma yopildi» qatoriga qo'shilganda kunlik maosh
go'yo buyurtmadan kelgandek ko'rinardi (foydalanuvchi shuni ko'rsatgan).
Jamida ikkalasi alohida: «Asosiy maosh» (`totals.salary` = oylik ulushlari
+ kunlik) va «Ish haqi» (`totals.earned`). Ish haqi qatorida har buyurtma
faqat QILINGAN ISH va summa bilan («#2 · Yuvish: Gilam yuvish 6 m² —
15 000»); formula, ulush, o'lcham va sana — «Batafsil» oynasida
(foydalanuvchi bitta kartaga yig'ishni ham, qatorda formulani ham rad
etgan: «kunlik maosh tepada, pastda qilgan ishi — shunisi yaxshi edi»).

**Oylik maosh — kunlarga bo'linadi, ekranda BITTA blok.** Backend okladni
kunlik ulushlarga bo'ladi (`earningEvents`, qoldiq oxirgi kunga — yig'indi
bo'lakka AYNAN teng), shuning uchun «Kun oxirida» qoldig'i to'g'ri. Ekran
ulushlarni `salaryBlocks` bilan oy boshidagi bitta blokka yig'adi va
kunlardan chiqaradi (`daysWithoutSalary`). Ilgari bo'lak oxirgi kunga
tushardi: «Bugun: Oylik maosh +416 667» go'yo bugun shuncha pul
tushgandek ko'rinardi. Jamida oylik alohida (`totals.salary`),
«Ish haqi» (`totals.earned`) — oyliksiz.

**«Yakunlanishi kutilmoqda» — qilingan, lekin buyurtmasi YOPILMAGAN ish**
(`pendingWorkOf`, faqat joriy oyda). O'zgaruvchi haq buyurtma yopilgan
kuni tushadi, shuning uchun yuvuvchi bugun 5 ta gilam yuvib ko'chirmada
hech narsa ko'rmasdi. Karta buyurtma raqami, holati, o'lchami va taxminiy
summani ko'rsatadi, lekin QOLDIQQA KIRMAYDI (Uber/Wolt «pending»):
buyurtma summasi o'zgarishi yoki buyum qaytishi mumkin. Qoidalar
hisob-kitob bilan bir xil: `resolveRates` + `logMeasureAndEarn`,
to'lanmagan ish, operatorning minimal summa sharti.

**Hisob sahifasi — qoldiq + IKKI TAB.** Bitta ekranda ma'lumot ko'payib
ketgan edi (qoldiq, tarif kartasi, kutilayotgan ish, ko'chirma). Endi:
qoldiq kartasi har doim tepada va uning ostida bir qatorlik xulosa —
maosh turi belgisi + «Pul beriladi: …» (+ «Batafsil») — «qanday maoshda
ishlaydi» tab almashtirmasdan ko'rinsin; so'ng tablar (`?tab=`):
«Hisob tarixi» (odatiy — kutilayotgan ish + oy bo'yicha harakatlar) va
«Maosh sharti» (to'liq tarif kartasi). Ikki tab telefonda ham yonma-yon.
Ekranda «ko'chirma» so'zi YO'Q — bank atamasi, sex rahbari uni ishlatmaydi
(foydalanuvchi «nega ko'chirma?» deb so'ragan); kodda nom qolgan.

**Tafsilot SAHIFANING O'ZIDA — yig'iladi, oyna YO'Q (qoida).** Qatori
ko'p bo'lgan bloklar («Ish haqi» qatori, «Yakunlanishi kutilmoqda» kartasi)
yopiq turadi: sarlavhada son va summa, bosilganda o'sha yerda jadval
ochiladi (`WorkOrderCards`). Oyna faqat AMAL uchun (to'lov, jarima, tahrir):
u ma'lumotni kontekstdan uzib, sahifa ustida sahifa ochardi. Ilgari
«Qanday hisoblandi» oynasi (`WorkPayDialog`) bor edi — o'chirildi.
- Jadval: Buyurtma | Ish (tur, xizmat, buyum, vaqt, ulush) | O'lcham |
  Hisob («6 m² × 2 500», «280 000 × 5%») | Ish haqi; pastida jami.
  «O'lcham» faqat sex ishida (`hasShop`) — haydovchi/operatorda yo'q.
  «Kutilmoqda» da buyurtma raqami ostida HOLATI (nega hali yopilmagan).
- Mijoz ismi/telefoni YO'Q — foydalanuvchi: «haydovchiga mijoz
  ism-familiya nimaga kerak, buyurtma raqami, puli va qanday hisoblangani
  yetadi». `WorkOrderContext` da mijoz yo'q.
- Ochiq qatorda hover YO'Q — qator ichidagi jadval bilan birga bo'yalib,
  qora mavzuda hammasi qo'shilib ketardi.
Guard: `pay-terms.spec.ts` (oyna qaytib kelmasin, mijoz yo'q).

**Hisob tarixidagi HAR qator ham shunday** (`openRows`, `rowText` →
`summary` + `details`). Yopiq holda: nom, BITTA qisqa izoh, summa va ⌄;
ochilganda ikonkali kichik kartochkalar (`DETAIL_ICON`) — «Turi / Izoh / Bergan», «Toifa / Holati»,
«Asl yozuv / Sabab / Bekor qildi». Ilgari hammasi «Avans | oylikdan ushlab
qolinadi | Avans berdim | Bergan: …» bo'lib bitta satrga tiqilardi —
foydalanuvchi «parametri ko'p joylar» deb ko'rsatgan. Aytadigan qo'shimcha
narsasi bo'lmagan qator (masalan faqat izohli jarima) ochilmaydi.

**Tarif izohi xodimning HAQIQIY shartini aytadi** (`CompensationPlanCard`
→ `roleHintKey`): «faqat ish» xodimga `roleHint*WorkOnly` («asosiy maosh
yo'q; daromad faqat …»). Ilgari izoh rolning umumiy imkoniyatini
yozardi va maoshsiz haydovchiga «asosiy maosh + foiz» deyilardi.

**«Maosh sharti» — hisob sahifasida, qoldiqdan keyin.** Web'da bu xodim
sahifasidagi AYNAN o'sha tarif kartasi (`CompensationPlanCard`, o'rami
`AccountPlanCard`): asosiy oylik/kunlik, ish bo'yicha tarif yoki foiz,
izohlar va xizmat tariflari jadvali — ikki sahifada ikki xil ko'rinish
chalg'itardi (foydalanuvchi aynan shuni so'ragan). Sarlavha ostida «Pul
beriladi: oyda bir marta · keyingisi 5 oktabr · maosh turiga qarab» —
server hisoblaydi (`getStatement` → `payout`), chunki xodim korxona to'lov
sozlamasini o'qiy olmaydi. Rahbarda «Sozlash» → `CompensationPlanDialog`;
saqlanganda hisob ham yangilanadi (tarif qoldiqqa ta'sir qiladi).
Mobilda katta karta «tarjima qilinmaydi» (`mobile/AGENTS.md`): u yerda
ixcham matn — `modules/payroll/pay-terms.ts` (`payTermsLines`,
`payoutLine`). Guard: `modules/payroll/pay-terms.spec.ts`.

**Hisob tepasi — qoldiq + UCH KARTOCHKA.** Chapda qoldiq («5 oktabr kuni
beriladi»), o'ngda «Maosh turi», «To'lov jadvali» («Har hafta ·
dushanba»), «Keyingi to'lov» (`HeroFact`). Ilgari ular bitta kulrang
qatorga tizilgan edi va foydalanuvchi «xunuk» deb ko'rsatgan. Jadval
nomi uchun server `payout.weekday` / `dayOfMonth` ni ham qaytaradi —
xodim korxona sozlamasini o'zi o'qiy olmaydi.

**Katta raqam — HOZIRGI qoldiq, oy raqamlari — faqat tanlangan oy.**
Ikkalasi bitta kartada turganda foydalanuvchi «bu faqat shu oynikimi yoki
hisobidagi pulmi?» deb so'ragan. Shuning uchun katta raqam yolg'iz turadi
(«Hisobidagi pul — bugungi holat»; «barcha oylar bo'yicha» degan qo'shimcha chalkashtirardi — bu shunchaki qoldiq), oy raqamlari
esa ko'chirma kartasida, oy almashtirgich ostida TENGLAMA bo'lib:
oy boshida + ishlab topdi + … − berildi = oy oxirida / hozir.

**Ro'yxat va xodim sahifasi — BITTA DAVR QOIDASI.** «Xodim hisoblari»
ustunlari ilgari jimgina «hamma vaqt» jamlanar, xodim sahifasi esa bitta
oyni ko'rsatardi; foydalanuvchi «jarimalar tizim ochilgandan beri
ko'rinadimi?» deb so'ragan. Endi ikkalasida bir xil tanlagich
(`PeriodSwitcher`: ‹ oy › | «Hammasi», `?month=YYYY-MM|all`):
- «Beriladi» — HAR DOIM bugungi qoldiq; qolgan hamma raqam tanlangan davrniki.
- Qator TENGLAMA: oy boshida + ishlab topdi + mukofot − jarima + xarajat −
  berildi = oy oxirida (`periodColumns`; bekor qilingani o'z ustunidan
  ayriladi). O'tgan oyda oxirgi ustun «Oy oxirida», ostida «Bugun: …».
- «Jami» qatorida faqat HARAKATLAR — qoldiqlar yig'indisi tepadagi
  «Xodimlarga beriladi» kartasidan farq qilib chalkashtirardi.
- Xodim sahifasida «Hammasi» — har oy bitta qator (`summarizeMonths`),
  oyni bosish o'sha oyning kunlarini ochadi.
Hisob BITTA: `ledgerEvents` + `earningEventsFor` (hodisalar) va
`summarizePeriod` (formula) — `getStatement` ham, `getAccounts` ham shu
yerdan; ro'yxat hamma xodimni bir yo'la hisoblaydi (`periodSummaries`).
«Bugun to'lanadi» davr hisobini chaqirmaydi (`withPeriod: false`).
Telefonda ro'yxat — karta (jadval «Beriladi» ni ekrandan chiqarardi).
Guardlar: backend `account-statement.spec.ts`, frontend
`modules/payroll/period-summary.spec.ts`.

**Oy bo'limi — KARTOCHKALAR, chip qatori emas.** Oy tanlagichi ostida
ikonkali kartochkalar: oy boshida + ish haqi + mukofot − jarima + xarajat
− berildi = hozir / oy oxirida (`MonthTile`). Kartochka bosilsa ro'yxat
shu tur bo'yicha filtrlanadi, sarlavhada «Filtr: Jarima ✕». Ilgari
tenglama mayda kulrang tasma edi, oltita filtr chipi esa (ikkinchi
«Hammasi» bilan) sarlavhani siqardi. Davr tanlagichidagi tugma endi
«Barcha oylar». Kun sarlavhasida kun natijasi va kun oxiridagi qoldiq.

**Telefonda:** summa sarlavha qatorida, izoh to'liq kenglikda, amallar
«⋯» menyusida (ilgari ikki ikonka izohni 5–6 qatorga siqib qo'yardi);
filtrlar bitta suriladigan qator; «Orqaga» faqat keng ekranda.

Kunlik tafsilot oynasi («Batafsil») ATAYLAB yo'q: qatorning o'zi hammasini
aytadi (m², dona, buyurtma, kunlik haq), eski oyna esa «Yopish summasi»
kabi yopish atamalari bilan qatorni takrorlardi. Ro'yxat sahifasidagi
ustunlar (`EmployeeAccountsPage`) ham shu so'zlar bilan. Kvitansiyada
tiyin yo'q: oklad butun so'mga yaxlitlanadi (`prorateMonthlyBase`).
Kunlik xodimning `workDays` i — HAQ TO'LANGAN kunlar, ish yozuvi bor
barcha kunlar emas.

Guardlar: `modules/payroll/account-statement.spec.ts` (backend —
invariant, naqd mukofot, tuzatish qatori) va
`frontend/src/modules/payroll/account-statement.spec.ts` (filtrlar,
qoldiqqa ta'sir backend bilan bir xilligi, web/mobil ko'chirmani
chizishi va eski kvitansiya/tablar qaytib kelmagani).

### ISH DAVRI — asosiy maosh vaqt o'qida (MUHIM)

**Asosiy maosh xodimning ISH DAVRI ichida hisoblanadi:**
`users.created_at` dan `users.terminated_at` gacha (ikkalasi ham kiradi).
Qaror bitta joyda — `computeEmployeePay` ning baza sikli
(`key >= joinedKey && (leftKey === null || key <= leftKey)`).

Boshi: oy o'rtasida kelgan xodim butun oy okladini olardi, 17-sentabrda
ulangan korxonaga esa avtomatik muhrlash AVGUST uchun to'liq oklad yozib
qo'ygan edi — tizimda bo'lmagan oy puli.

Oxiri: ilgari yagona signal `is_active` bool edi va uning SANASI yo'q
edi. Shu sababli bir xil ma'lumot ikki ekranda ikki xil javob berardi:
- **muhrlash** nofaol xodimni ro'yxatdan chiqarmasdi
  (`workerIdsForPayGroup` `is_active` ni filtrlamaydi, `forceInclude` esa
  `computeEmployeePay` dagi tekshiruvni chetlab o'tardi) — martda ketgan
  oylikchi sentabr varaqasida ham TO'LIQ oklad olar, qoldig'i o'sib
  «Bugun to'lanadi» da abadiy turardi;
- **jonli qoldiq** esa aksincha, xodimni butunlay o'tkazib yuborar va
  1–25 sentabr ISHLAGAN kunlari ham darhol yo'qolar, oy muhrlanganda
  qaytib kelardi — qoldiq sakrardi.

`terminated_at` `is_active` bilan birga yoziladi (`UsersService.update`),
qayta faollashtirilganda TOZALANADI. `is_active` endi faqat «tizimga
kira oladimi» degan savolga javob beradi.

**O'zgaruvchi haq bunga BO'YSUNMAYDI va bu ataylab:** buyurtma xodim
ketganidan keyin yopilishi mumkin, lekin ishni O'SHA xodim qilgan.
Migratsiya: `1792130000000-UserTerminatedAt` (mavjud nofaol xodimlarga
sana `updated_at` dan qo'yiladi — busiz ular oklad olib turaverardi).
Guard: `modules/payroll/employment-period.spec.ts`.

### Ish haqi o'zgarishining YAGONA eshigi (MUHIM)

Xodimning pulga tegadigan sozlamasi FAQAT
`PayrollService.updateCompensationPlan` orqali o'zgaradi. Faqat o'sha
yerda uchala majburiy ish bajariladi: **tarif tarixi** yoziladi
(`recordBaseRateChange`), **domain audit** ga tushadi va **to'lanmagan
ish haqi** saqlanadi (`settleUnpaidWorkPay`).

Ilgari yana ikkita yo'l bor edi va ikkalasi ham jimgina noto'g'ri
ishlardi:

1. **`PATCH /users/:id` dagi `monthlySalary`** (`syncPlanBase`) —
   `compensation_plans.base_monthly` ni to'g'ridan-to'g'ri yozardi.
   Tarixi bor xodimda o'zgarish UMUMAN ishlamasdi (hisob timeline'dagi
   eski qiymatni olardi), tarixi yo'q xodimda esa butun ochiq oynaga
   RETROAKTIV tushardi. Maydon `UpdateUserDto` dan olib tashlandi —
   web'da allaqachon yo'q edi, lekin mobil/eski mijoz/to'g'ridan-to'g'ri
   so'rov shu yo'ldan kirardi. `syncPlanBase` faqat `create` da qoladi
   (bo'sh reja yaratadi).
2. **ROL o'zgarishi** — `resolveRates` ish tariflari yo'q rolda
   (`hasWorkRates`) `workRatesEnabled: false` qaytaradi, ya'ni yuvuvchini
   kassirga o'tkazganda to'lanmagan o'zgaruvchi haq qoldiqdan jimgina
   tushib ketardi. Endi `UsersService.update` `settleUnpaidWorkPay` ni
   chaqiradi — **saqlashdan OLDIN**: settle xodimning ESKI roli bazada
   turganda ishlashi shart, aks holda `resolveRates` allaqachon
   `false` qaytarib, settle 0 so'm topardi.

`UsersModule` shu sababli `PayrollModule` ni import qiladi (aylanma
bog'lanish yo'q: `PayrollModule` `UsersModule` ni import qilmaydi, u
`User` ni repozitoriy sifatida oladi).
Guard: `modules/users/pay-change-entry-point.spec.ts`.

**`settleUnpaidWorkPay` yozgan PAYTNI qaytaradi.** Ilgari
`updateCompensationPlan` ikkinchi `new Date()` yozar va `planRepo.save`
uni tranzaksiyadagi qiymat ustiga bosardi — ikki lahza orasida yopilgan
buyurtma na settle'ga, na keyingi hisobga tushardi. To'lanadigan haq
bo'lmasa ham payt QO'YILADI: tarif keyin qayta yoqilsa oradagi
buyurtmalar «hech qachon hisoblanmagan» bo'lib turmasin.

### Tarif o'zgarishi EKRANDA ko'rinadi (MUHIM)

Bazada har yozuv faqat O'ZINI biladi («kunlik 100 000, 24-sentabrdan»),
odamning savoli esa boshqacha: **nimadan nimaga va qachondan.** Ilgari
javob faqat rahbarning TAHRIR OYNASIDA, xom ro'yxat bo'lib turardi
(«24.09.2026 · Kunlik 100 000») — maosh TURI o'zgargani ham, yangi tarif
qaysi kundan ishlashi ham hech qayerda aytilmasdi. Foydalanuvchi buni
«o'zgardi, lekin qanaqa qilib o'zgargani haqida hech narsa yo'q» deb
ko'rsatgan.

**Yagona manba:** `frontend/src/modules/payroll/base-rate-history.ts` —
`describeRateChanges` (qo'shni ikki yozuvni SOLISHTIRADI: `from` → `to`),
`currentRateSince` va `upcomingRateChange`. Fayl UI import qilmaydi
(ulashilgan qatlam qoidasi), ko'rinish esa BITTA komponentda —
`components/payroll/BaseRateHistoryBlock.tsx`.

Uch joyda AYNAN o'sha blok chiziladi: tarif kartasi
(`CompensationPlanCard` → xodim sahifasi, hisobdagi «Maosh sharti»,
`/my-pay`) va tahrir oynasi. Ikki ko'rinish bo'lsa ular ajralib ketardi.

- **Summa ostida «24-sentabrdan amal qiladi»** — summa yolg'iz turganda
  «bu qachondan beri shunaqa?» degan savol javobsiz qolardi.
- **Tarix bloki YIG'ILGAN** (CLAUDE.md: «Tafsilot sahifaning o'zida,
  oyna YO'Q»). Yopiq holda sarlavhada oxirgi o'zgarish sanasi turadi,
  ya'ni ochmasdan ham javob ko'rinadi.
- **KELAJAKDAGI o'zgarish alohida banner** (`upcomingRateChange`):
  rahbar oldindan kelishilgan oshirishni kiritib qo'yishi mumkin va u
  kartada «amaldagi» bo'lib ko'rinsa, xodim bugun ko'proq oladi deb
  o'ylardi. `currentRateSince` shu sababdan bugundan keyingi yozuvlarni
  tashlab yuboradi.
- **Xodim O'ZI ham ko'radi** — `GET /payroll/me/base-rates`. Maoshi
  o'zgargan odamning birinchi savoli aynan shu, lekin eski endpoint
  (`plans/:workerId/base-rates`) faqat rahbar/kassirga ochiq edi.
- `1970-01-01` — SANA emas, «boshidan beri» belgisi (`isInitialBaseRate`).

Guard: `modules/payroll/base-rate-history.spec.ts` — mantiqni ham,
uchala ekran shu blokni chizishini ham tekshiradi.

### Maosh TURI o'zgarganda sana qisilmaydi (MUHIM)

`normalizeBaseEffectiveFrom(wageType, dayKey, prevWageType)` amal qilish
sanasini faqat **oklad SUMMASI** o'zgarganda (oylik → oylik) oy boshiga
keltiradi. Haq TURI o'zgarsa (kunlik ↔ oylik ↔ faqat ish) kun AYNAN
saqlanadi.

Ilgari kalit faqat YANGI turga qarab qisilardi: 23-sentabrda kunlik
xodimni oylikka o'tkazsangiz kalit `2026-09-01` bo'lar va 1–22 sentabrda
KUNLIK ishlab topilgan haq tarixdan tushib qolardi — odam ishlab bo'lgan
puli bitta tugma bilan yo'qolardi. `computeBaseSegments` aralash turdagi
oyni allaqachon qo'llaydi (1–22 kunlik + 23–30 oklad ulushi), ya'ni
qisishning hojati yo'q edi.

Oyna ham shunga ergashadi (`CompensationPlanDialog` → `askMonth`): tur
o'zgarayotgan bo'lsa «shu oy / keyingi oy» o'rniga KUN so'raladi va izoh
`effectiveSwitchHint` bo'ladi.

### Oylar AVTOMATIK muhrlanadi — QO'LDA YOPISH YO'Q (MUHIM)

Qoldiq jonli bo'lgach yopish kassir uchun HECH NARSA qilmaydi — pul
«Berdim» bilan beriladi. Uning faqat ikki ishi qolgan, ikkalasi ham
buxgalteriya: **oylik varaqani muhrlash** (`payroll_entries`, keyin
o'zgarmaydi, chop etiladi) va **ish haqini oy xarajatiga yozish**
(SALARY — moliya hisobotidagi `profit = tushum − xarajat` busiz ish
haqisiz, ya'ni oshirib chiqardi). Foydalanuvchi avval «pul darhol
tushsa, yopish nima qiladi?», keyin «qo'lda yopish ortiqcha» deb haqli
ravishda ko'rsatgan: shuning uchun qo'lda yopish BUTUNLAY olib
tashlandi — endpoint (`POST /payroll/finalize`), `PAYROLL_CLOSE` amali,
sozlamadagi o'chirgichlar, web «Qo'lda yopish» bo'limi va mobil
`/payroll/close` ekrani. Migratsiya `1792070000000-RemoveManualPayrollClose`.

**`PayrollCloseScheduler`** (payroll modulida) har soat, korxonaning
kunlik eslatma soatidan keyin, **oxirgi muhrdan keyingi har bir TUGAGAN
oyni** muhrlaydi (`monthsToSeal`) va rahbarga «Oylik varaqa tayyor»
yuboradi (`payroll_closed_auto`).

**Har guruh O'Z TARIXI bo'yicha muhrlanadi (MUHIM).** Oxirgi muhr sanasi
`PayrollService.lastSealedDayKey(companyId, payGroup)` dan olinadi
(guruhsiz eski hujjat hammasini qamraydi — `collidingPayGroups` bilan bir
xil qoida), claim kaliti ham guruhni o'z ichiga oladi
(`payrollSeal:<guruh>:<oy>:<kun>`). Ilgari bitta `MAX(period_to)`
olinar va uch guruh bitta kalit ostida yopilardi: bir guruh yiqilsa
(tranzaksiya xatosi, uzilish) ertasi kuni `monthsToSeal` allaqachon
KEYINGI oydan boshlanar va o'sha guruhning oyi HECH QACHON muhrlanmasdi.
`hasSomethingToClose` ham endi o'sha guruh doirasida tekshiradi — guruhsiz
`preview` butun korxonani sanab, bo'sh guruhni ham «yopadigan narsa bor»
deb ko'rsatardi.

**Ochiq oyna ENG ORQADA qolgan guruh bo'yicha ochiladi.**
`resolveOpenPeriod` `SEALED_PAY_GROUPS` bo'yicha MIN oladi, MAX emas:
aks holda yuqoridagi holatda o'sha kunlar na `accrued` da, na `pending`
da qolar — pul ikki hujjat orasidagi yoriqqa tushardi. Oynani
kengaytirish XAVFSIZ: `computeEmployeePay` har xodimning muhrlangan
kunlarini `isBusinessDayCovered` bilan o'zi chiqarib tashlaydi,
o'zgaruvchi haqda esa pastki chegara umuman yo'q.

Qolgan tafsilotlar:
- hech narsa muhrlanmagan bo'lsa — faqat o'tgan oy (tizimga ulanishdan
  oldingi oylar ochilmaydi);
- oxirgi eski yopish oy o'rtasida tugagan bo'lsa — avval o'sha oyning
  QOLDIG'I bitta guruhsiz hujjat bilan (`partial`), aks holda o'sha
  kunlarning asosiy haqi hech qachon muhrlanmas edi;
- joriy oy hech qachon; bir yo'la eng ko'pi 12 oy;
- claim kaliti `payrollSeal:<oy>:<kun>` — o'tmasa ertasi kuni yana
  urinadi (faqat log: pul berish to'xtamaydi, rahbardan hech narsa
  talab qilinmaydi).

**Kassa kuni qulfi muhrlashni TO'SMAYDI.** `finalize` ilgari
`periodLock.assertOpen(to)` ni tekshirardi, «Kunlik yopish» esa SALARY ni
umuman sanamaydi («kassadan chiqim emas»). Kassani har kuni yopadigan
korxonada oy oxiri doim qulflangan bo'lib, oyni muhrlash HECH QACHON
o'tmasdi.

**Varaqani BEKOR QILISH YO'Q — tuzatish mukofot/jarima bilan.** Ilgari
rahbar oxirgi oyni bekor qila olardi va oy ertasi kuni qayta
muhrlanardi. Foydalanuvchi: «pul allaqachon berilgan bo'ladi — buni
nima qizig'i bor?» — va u haqli: qoldiq jonli, berilgan pul joyida
qoladi, bekor qilishdan faqat FARQ qolardi. Farqni mukofot/jarima
aniqroq yozadi (izohi bilan, darhol, varaqa va hisobotga tegmasdan).
Ekranda esa bekor qilingan qatorlar o'rnida hech narsa ko'rinmay
chalkashtirardi. Olib tashlandi: `POST /payroll/:id/void`, `voidOne`,
web tugma va oyna, mobil varaq. Eski `VOIDED` hujjatlar tarixda
o'qiladi (ro'yxatda faqat «Holat» filtri bilan — odatiysi amaldagilar).

**Nega avtomatik** (sanoat tajribasi): hamma tizimda HISOBLASH va PUL
BERISH alohida (1C: «Начисление» ↔ «Ведомость»; Cleanet: qoldiq ↔
«Berdim»). Gusto AutoPilot va QuickBooks Auto Payroll yopishni o'zi
bajaradi; QuickBooks o'zgaruvchan haqni avtomatlashtirmaydi, chunki u
yerda yopish pulni BANKDAN o'tkazadi — bizda odam nazorati «Berdim» da.
1C da «Начисление» qo'lda, chunki u SOLIQ hisoblaydi — Cleanet
hisoblamaydi.

- **Yopadigan narsa yo'q oy — jim** (`hasSomethingToClose` — `preview`).
- **DRAFT saqlanmaydi:** snapshot darhol eskirardi (`includePaid = false`
  da pastki chegara yo'q). `PayrollStatus.DRAFT` enumda qoladi.
- **`TenantContext.run` ichida**, har guruh alohida, aktyor — korxona
  rahbari, xarajat izohida «· avtomatik».

**Sahifa `/payroll` — «Oylik varaqalar»**: faqat ARXIV (muhrlangan oylar,
chop etish). Pul bo'yicha ish ekranlari ikkita:
«Bugun to'lanadi» va «Xodim hisoblari».

Guard: `modules/payroll/payroll-close-scheduler.spec.ts` — oy tanlash,
qo'lda yopish va varaqani bekor qilish qaytib kelmagani, qulf
tekshirilmasligi.

### Mukofot va jarima — BITTA daftar (MUHIM)

Har qanday mukofot va jarima `payroll_adjustments` ga qator bo'lib
tushadi va qoldiqdan DARHOL ta'sir qiladi — yopishni kutmaydi:

| Manba | Qachon yoziladi |
|---|---|
| Qo'lda mukofot / jarima | kassir yozganda |
| Qayta yuvish | buyum qaytarilganda (`RewashPenaltyService`) |
| Kechish rad etilganda | rad etilganda (`waiver-requests.service.ts`) |
| Yo'qotish ishi | tovon/jarima yozilganda |

**O'CHIRISH yoki BEKOR QILISH — yagona qoida** (`payroll/adjustment-removal.ts`):

| Holat | Amal |
|---|---|
| Qo'lda yozilgan, oyi muhrlanMAGAN | «O'chirish» — «xato yozdim» |
| Oy muhrlangan | «Bekor qilish» (sabab majburiy) |
| TIZIM yozgan (qayta yuvish, kechish radi, to'lov farqi, `loss_case_id`) | faqat «Bekor qilish» |

Bekor qilingan yozuv O'CHMAYDI (`cancelled_at`, `cancelled_by_id`,
`cancel_reason`): o'z kunida chizilgan bo'lib qoladi, qoldiqqa esa
BEKOR QILINGAN kunda qaytadi (ko'chirmada `cancellation` qatori) —
o'tgan oy ko'chirmasi va imzolangan varaqa o'zgarmaydi. Ilgari yagona
cheklov kassa kuni qulfi edi: kassani har kuni yopmaydigan korxonada
jarima abadiy o'chirilar, tizim jarimasi esa manbasidan (yo'qotish ishi)
izsiz uzilardi. Model — 1C «сторно» / Gusto «void».
- Bekor qilingan yozuv HECH BIR yig'indiga kirmaydi: `a.cancelled_at IS
  NULL` — hisob, ro'yxat, jarimalar sahifasi, yo'qotish ishi, hisobot,
  daftar (`deriveFromAdjustment`). Yangi yig'indi yozsang shu shartni qo'sh.
- Kassa kuni qulfi faqat NAQD berilgan mukofotda (jarima kassa harakati
  emas). Naqd mukofot bekor qilinsa to'lov QOLADI — pul haqiqatan
  chiqqan, xodim uni qaytaradi.
- Qaysi tugma chiqishini SERVER aytadi (ko'chirma qatorida `removal`),
  ekran shartni o'zi hisoblamaydi. Yo'qotish sahifasida jarima ham
  faqat bekor qilinadi.
Guardlar: `payroll/adjustment-removal.spec.ts`,
`payroll/account-statement.spec.ts` (o'tgan oy o'zgarmasligi).

Yangi mukofot yoki jarima turi yozsang SHU jadvalga yoz. Yopish paytida
hisoblanadigan ikkinchi yo'l OCHMA: u jarimani xato qilingan kundan
uch hafta keyin ko'rsatardi va kassirga ikkita lug'at yasardi.

**Ish tariflari O'CHIRILSA, to'lanmagan haq hisobga YOZILADI.** Xodim
«faqat asosiy maosh»ga o'tkazilganda o'zgaruvchi haq (stavka/foiz)
qayta hisoblanmay qoladi — qoldiq jonli bo'lgani uchun o'sha pul
jimgina tushib ketardi (ekranda «avval ochiq davrni yoping» deb
yozilardi, holbuki qo'lda yopish YO'Q). Endi saqlashdan oldin
`settleWorkPayBeforeRatesOff` to'lanmagan summani hisobga ALOHIDA qator
qilib yozadi (mukofot bilan bir xil yo'l: SALARY chiqim + adjustment +
defter) va `compensation_plans.work_settled_at` ga paytni qo'yadi.
`isWorkSettled` o'sha paytgacha yopilgan buyurtmalarni uch manbada ham
(ish yozuvi, haydovchi, operator) o'tkazib yuboradi — tarif keyin qayta
yoqilsa ish ikki marta to'lanmasin. Migratsiya
`1792120000000-WorkSettledAt`. Guard:
`payroll/work-rates-off-settle.spec.ts`.

**Tarif tarixidagi `1970-01-01` — SANA EMAS**, «boshidan beri» degan
belgi (`recordBaseRateChange` birinchi yozuvni shunday yaratadi).
Ekranda u «Boshlang'ich» deb ko'rsatiladi, aks holda «1 yanvar 1970»
bo'lib chiqardi.

**`compensation_plans.pending_bonus` O'CHIRILDI** — mukofotning ikkinchi
yo'li edi va yopilguncha kutardi. Birorta ekranda ko'rsatilmagan, ya'ni
unga faqat xom API bilan yetib borilardi. Migratsiya
`1792030000000-DropPendingBonus` noldan farqli qiymatni oddiy mukofotga
aylantiradi (xarajat + defter + adjustment), keyin ustunni tashlaydi —
va'da qilingan pul izsiz yo'qolmasin.
Guard: `payroll/live-balance.spec.ts`.

**`staff_liabilities` ning OCHIQ shoxi ATAYLAB qoldirilgan.** Bugun
kechish jarimasi darhol `payroll_adjustments` ga yoziladi va yozuv
`SETTLED` bo'lib yaraladi, ya'ni yangi `OPEN` qator umuman paydo
bo'lmaydi. Lekin `1788910000000-BackfillWaiverPenaltyToAccount` faqat
`penalty_type = 'waiver_rejected'` ni ko'chirgan, shuning uchun eski
bazada boshqa turdagi ochiq qator qolgan bo'lishi mumkin. Shoxni
o'chirish o'sha jarimalarni jimgina yo'q qilardi — u bo'sh bazada
bittagina indeksli so'rov, narxi yo'q.

### To'lov RITMI — FAQAT maosh turidan, xodimga sozlanmaydi (MUHIM)

Ish haqida uch tushuncha bor; ularni aralashtirmang:

| Tushuncha | Nimani hal qiladi | Qayerda |
|---|---|---|
| **Maosh turi** (`wage_type`) | qancha ishlab topadi | `compensation_plans` |
| **To'lov ritmi** | pul qachon beriladi | maosh turidan HISOBLANADI |
| **Hisob davri** | buxgalteriya qachon yozadi | `payrolls` (muhrlash) |

| Maosh turi | Pul qachon |
|---|---|
| Kunlik | istalgan kuni — har kuni yoki 2–3 kunligi birdan |
| Oylik (va oylik + ish) | oyda bir marta, korxona to'lov kunida (`payout_day`). Undan OLDIN berilgan pul — **AVANS** |
| Faqat ish (dona/foiz) | KORXONA sozlamasi — `payroll_settings.work_only_payout_rhythm`; yangi korxonada **haftada bir marta, dushanba** (migratsiya `1792100000000-WorkOnlyPayoutWeeklyDefault`, mavjud korxona tanlovi tegilmaydi) |

**Xodimga qo'lda ritm tanlovi OLIB TASHLANDI.** Ilgari reja oynasida
«Odatdagidek / Har kuni / Haftada …» turardi: oylikchiga «Har kuni»
qo'yish mumkin edi. Foydalanuvchi: «oylik xodimga kunlik pul
berolmayman-ku — avans berishim mumkin, lekin bu ishlagan puli emas».
Endi oynada tanlov yo'q — «To'lov jadvali» bloki: jadval nomi
(«Har hafta · dushanba», «Oyda bir marta · har oyning 5-sanasi»),
qisqa izoh va «Keyingi to'lov» sanasi (`compensationPlan.schedule.*`).
«Alohida sozlanmaydi» kabi texnik gap ekranda YO'Q; DTO'da `payoutRhythm` yo'q (so'rovda
kelsa 400), `compensation_plans.payout_rhythm` ustuni O'QILMAYDI
(migratsiya `1792090000000-PayoutRhythmFromWageType` tozalagan; undan
oldingi `1792050000000-PayoutRhythmByWageType` `on_demand` ni tozalagan).

**Avans qoidasi SERVERDA ham bor (MUHIM).** Ilgari u faqat web
oynasining ichida yozilgan edi: mobil ekran uchala turni doim
ko'rsatar va odatiysi «Avans» edi, server esa `dto.type` ni umuman
tekshirmasdi — kunlik xodimga `advance` yozilib ketardi. Endi uch
qatlam ham bitta qoidada:
- server — `assertPaymentTypeAllowed` (yaratishda ham, TAHRIRDA ham:
  aks holda «Ish haqi» ni keyin «Avans» ga aylantirib qo'yish mumkin
  bo'lardi);
- ekranlar — `modules/payroll/payment-kinds.ts` → `allowedPaymentKinds`
  (web va mobil ulashadi; taqiqlangan turni ko'rsatish kassirni tugma
  bosib xato oynasiga tushirardi);
- ko'chirma — `isAdvancePayout(row)` endi FAQAT yozuvga qaraydi. Ilgari
  joriy `payout.salaried` ham tekshirilar va tarix joriy sozlamaga qarab
  qayta o'qilardi: xodim oylikdan kunlikka o'tkazilsa, o'tgan oylardagi
  «Avans» qatorlari jimgina oddiy «Berildi» ga aylanardi.

Guardlar: `modules/payroll/payment-record.spec.ts` (backend),
`modules/payroll/payment-kinds.spec.ts` (frontend + mobil).

**Pul berish nazorat jurnaliga tushadi.** `updatePayment` va
`deletePayment` yozilar edi-yu, `recordPayment` yozilmasdi — ya'ni eng
muhim hodisa (pulning kassadan chiqqani) auditda yo'q edi.

**Xarajat qaytarish taqsimoti to'lov TURIGA bo'ysunadi.**
`ExpenseReimbursementService.reallocate` ilgari turni umuman ko'rmas va
FIFO faqat sana bo'yicha ketardi: kassir «Ish haqi 500 000» deb bergan
pul eng eski cho'ntak chiqimini «qaytarilgan» qilib qo'yar, keyin
ataylab yozilgan qaytarish esa qaytaradigan narsa topmasdi — oyna
kassirdan savol so'rab, javobini tashlab yuborardi. Endi
`reimbursement` turidagilar BIRINCHI taqsimlanadi. Boshqa turdagilar
ham taqsimlanaveradi va bu ataylab: qoldiq bitta qozon, ortiqcha
berilgan pul cho'ntak chiqimini ham qoplaydi — ularni butunlay chiqarib
tashlansa, yetarlicha pul olgan xodimda chiqim abadiy «Qaytarilmagan»
bo'lib turardi.

**Avans — FAQAT oklad (oylik) xodimda.** «Faqat ish» xodimning ham
to'lov kuni bor (har dushanba), lekin qoldig'i ISHLAB TOPILGAN pul —
uni erta berish avans emas, shuning uchun unga faqat «Ish haqi» chiqadi
(server `payout.salaried` qaytaradi, qaror `hasAdvance` da). Ilgari
ritm bo'yicha qaralardi va oyliksiz xodimga «Avans | Oylik» chiqardi. To'lov oynasi
(`RecordEmployeePaymentDialog`, `payout` prop) tanlovni xodimga qarab
quradi: oylikchida «Avans | Oylik» (to'lov kuni emas — avans, izoh bilan;
to'lov kunida — oylik), kunlikda faqat «Ish haqi»; qaytariladigan xarajat
bo'lsa «Xarajatni qaytarish». «Hisob-kitob» so'zi ekranda yo'q.
Hisob tarixida avans qatori «Avans · oylikdan ushlab qolinadi»
(`isAdvancePayout` — web va mobil bitta funksiya). Oylikchi hisobining
tepasida «5 oktabr kuni beriladi» — oy o'rtasida pul «hozir beriladi»
bo'lib turmaydi. Qoldiq matematikasi o'zgarmagan: avans qoldiqdan
ayiriladi.

**Ritm hech narsani qayta hisoblamaydi** — qoldiq jonli, ritm faqat
«Bugun to'lanadi» ro'yxatini tuzadi. «Bugun to'lanadi» — ESLATMA,
cheklov emas.

**Yagona manba:** `common/utils/payout-rhythm.util.ts` →
`resolvePayoutRhythm` (amaldagi ritm) va `isPayoutDue` (shu kunmi);
web/mobil ko'zgusi `frontend/src/modules/payroll/payout-rhythm.ts`.
Serverda maosh turi `resolveRates` dan olinadi — hisob-kitob bilan bir
manba. Qaror KALENDAR kuni (`YYYY-MM-DD`) ustida — `new Date()` dan hafta
kuni olinsa mintaqa javobni o'zgartirardi.

- «Oyda ikki marta» (`semi_monthly`) OLIB TASHLANDI: oylikchiga pul oyda
  BIR marta, undan oldingisi — avans (alohida tushuncha, ritm emas). Enum
  qiymati qoladi, o'qishda «oyda bir marta»; migratsiya
  `1792110000000-DropSemiMonthlyPayout` sozlamani `monthly` ga o'tkazgan.
- `monthly` — 31 tanlansa qisqa oyda oxirgi kunga qisiladi.
- Jadval KUNI korxonada (`payout_weekday` / `payout_day`).

**Sahifa `/payroll/payday`** — kassirning kunlik ish joyi: ro'yxat,
summa va «Berdim». Hech narsa hisoblamaydi va yopishni talab qilmaydi.
Qoldig'i musbat bo'lmagan xodim ro'yxatga kirmaydi.

**Ro'yxat faqat BUGUNNI bilmaydi — KECHIKKANI ham (MUHIM).** Ilgari u
faqat `isPayoutDue` bo'yicha tuzilardi, ya'ni eslatma BIR KUNLIK edi:
kassir 5-oktabrda to'lay olmay qolsa, 6-oktabrda ro'yxat bo'sh bo'lar va
to'lanmagan oylik hech qayerda ko'rinmasdi. Endi qator ikki sababdan
chiqadi:
- `due` — bugun to'lov kuni;
- `overdue` — oldingi to'lov kuni (`previousPayoutDay`) o'tib ketgan va
  o'shandan beri pul BERILMAGAN (`MAX(employee_payments.paid_at)`).
  Kechikkanlar TEPADA turadi va sanasi bilan belgilanadi.

**Kunlik ritmda kechikish tushunchasi YO'Q va bu ataylab:** u yerda har
kun to'lov kuni, ya'ni «o'tkazib yuborildi» degan holat bo'lmaydi
(`previousPayoutDay` kunlikda `null` qaytaradi). Xodim o'sha to'lov
kunidan KEYIN qo'shilgan bo'lsa ham kechikkan sanalmaydi — u paytda hali
ishlamagan.

**Summa BITTA raqam, lekin ikki narsadan iborat (MUHIM).** 5-oktabrda
oylikchida bu sentabr okladi VA 1–5 oktabr uchun to'planib ulgurgani.
Ilgari ajratadigan hech narsa yo'q edi va kassir «sentabr uchun
to'ladim» deb o'ylab, oktabr ulushini ham berib yuborardi. Endi qator
ostida so'nik iz: «Shundan X — 30-sentabrdan keyin ishlab topilgan»
(`periodEnd`, `earnedSincePeriodEnd`).

Davr oxiri ritmdan — `payoutPeriodEndDay`: **oylikda o'tgan oy oxiri**
(oylik «o'tgan oy uchun» beriladi, to'lov kuni esa keyingi oy ichida
turadi), **haftalikda kecha**, kunlikda `null`. Hisob
`withPayoutPeriodSplit` da, `includePaid = true` bilan — bu yerda
QAT'IY oyna kerak va oyna oxirgi muhrdan keyin yotgani uchun u yerda
to'langan ish yo'q.

Guardlar: `common/utils/payout-rhythm.spec.ts` va
`common/utils/payout-overdue.spec.ts` (backend),
`modules/payroll/payout-rhythm.spec.ts` (frontend — ko'zgu, reja
oynasida tanlov yo'qligi, avans qoidasi, to'lov oynasi va kechikkan
belgisi ekranda chizilishi).

### Hisob narxi — takroriy yukni oshirma (MUHIM)

`computeEmployeePay` bitta chaqiruvda o'nlab so'rov yuboradi. Ko'chirma
esa uni HAR MUHRLANGAN VARAQA uchun qaytadan chaqirardi va «Hammasi»
davrida bu 12 oy × 3 guruh = **36 ta to'liq qayta hisob** bo'lardi.
Sahifa vaqt o'tgani sari sekinlashar, hech qachon tezlashmasdi.

Uchta qoida:
1. **Guruhlash DAVR bo'yicha, varaqa bo'yicha emas** (`earningEventsFor`
   → `byPeriod`). Bir oy uchta hujjat bilan muhrlanadi, lekin ularning
   `[from, to]` oralig'i AYNAN bir xil va xodim bir vaqtda faqat BITTA
   guruhda bo'ladi — bitta hisob uchalasiga yetadi.
2. **Korxona yuki bir marta** — `loadPayContext` (sozlama, xodimlar,
   rejalar, tarif tarixi) `PayComputeContext` bo'lib uzatiladi. Yangi
   takroriy chaqiruv yozsang shu ctx'ni uzat.
3. **Bir xil so'rovni ikki marta yuborma** — `computeEmployeePay` ilgari
   `users` va `allUsers` uchun bir xil so'rovni ikki marta yuborardi;
   endi ro'yxat bir marta o'qilib xotirada filtrlanadi.

Guard: `modules/payroll/pay-compute-cost.spec.ts`.

## Ichki tartib-qoidalar — MAZMUN, sozlama emas (MUHIM)

`/rules` — korxonaning ichki tartib-qoidalari va xodim vazifalari. Xodim
o'z vazifasini shu yerdan o'qiydi, AI yordamchi esa savolga aynan shu
korxonaning qoidasi bilan javob beradi.

**Nega JSONB emas, alohida jadval.** `field_rules` / `timing_rules` — bir
necha o'nlab bayt sozlama, qo'llanma esa o'nlab kilobayt matn. `companies`
qatori deyarli har so'rovda o'qiladi (tenant konteksti, `/companies/branding`),
shuning uchun matn `company_rule_sections` jadvalida.

**Shablon KODDA, bazaga seed QILINMAYDI:**
`backend/src/common/rules/default-rulebook.ts` → `DEFAULT_RULEBOOK`.
Model `action_permissions` bilan bir xil — «kalit yo'q = default»:

- tegilmagan korxonada jadval BO'SH, o'qishda shablon qaytadi;
- korxona bo'limni tahrirlasa FAQAT o'sha bo'lim jadvalga tushadi;
- «Shablonga qaytarish» = override qatorini o'chirish, boshqa hech narsa emas;
- shablon yaxshilansa, tegilmagan bo'limlar hamma korxonada yangilanadi.

Birlashtirish bitta joyda: `common/rules/rulebook.ts` → `resolveRulebook`.
Yangi o'qish nuqtasi yozsang shu funksiyani chaqir, jadvalni o'zing
o'qib merge qilma.

**Bo'sh ustun = «shablonnikini ol».** Override qatorida `title`/`body`/`roles`
`null` bo'lishi mumkin. Shuning uchun bo'limni shunchaki YUQORIGA SURISH
uning matnini muzlatib qo'ymaydi (`loadOrCreateRow` matnni ATAYLAB
ko'chirmaydi) va tekshiruvlar XOM ustun emas, HAQIQIY qiymat ustida
yoziladi.

**Kimga ko'rinishi ikki manbadan.** Shablon bo'limi `roles` (aniq rollar)
yoki `action` (sozlanadigan amal) bilan yo'naltiriladi. Ikkinchisi muhim:
«Sexga qabul» qoidasini kim o'qishi kerakligi korxonaga bog'liq
(`INTAKE_CONFIRM`), shuning uchun rol shablonga qotirilmaydi. Korxona
`roles` bergan bo'lsa u shablon auditoriyasini ALMASHTIRADI (qo'shilmaydi).

**Shablon matnida sozlanadigan amalning ROL NOMINI yozma.** «Qadoqlovchi
omborga qo'yadi» korxonaning yarmida yolg'on. Bunday bo'lim ikkinchi
shaxsda («siz») yoziladi. ISTISNO: bo'lim AYNAN o'sha rolga atalgan
bo'lsa (`roles: [WASHER]`) nomlash mumkin — u yerda gap rolning o'z,
sozlanmaydigan ishi haqida ketadi («buyumning asosiy yuvuvchisi»).

**Matn TIZIMNING O'Z atamasi bilan yoziladi.** Ekranda «Kechish» bo'lsa,
qoidada ham «kechish» — «kechirim» emas. Xodim qoidani o'qib tugmani
ekrandan darhol topishi kerak; yaqin ma'noli boshqa so'z uni izlashga
majbur qiladi va qoidani ishonchsiz qilib qo'yadi. Sahifa va tugma
nomlari `«...»` ichida beriladi.

Har qoida oqibatini ham aytadi («belgilang» yetarli emas: ish haqi, KPI,
jarima, mijozga aytilgan muddat).

**Guard:** `common/rules/default-rulebook.spec.ts` uchta xatoni tutadi —
(a) sozlanadigan amal bajaruvchisining rol nomi matnda; (b) tizimda
mavjud bo'lmagan atama (`kechirim` → `kechish` xaritasi); (c) `«...»`
ichidagi sahifa/tugma nomi `uz-latn.ts` da yo'q, yoki `UI_TERMS`
ro'yxatiga qo'shilmagan. Uchinchisi ikki tomonlama: interfeysdagi nom
o'zgarsa ham, shablonga qayd etilmagan yangi nom yozilsa ham qizil.

**Matn formati — cheklangan markdown, WYSIWYG EMAS va bu ATAYLAB.**
`mobile/` `frontend/src/modules/*` ni AYNAN o'sha fayllar bilan ishlatadi;
`contentEditable` ga asoslangan muharrir React Native'da umuman
ishlamaydi, ya'ni mobil xodim qoidalarni o'qiy olmasdi. Foydalanuvchi
HTML'i esa XSS yuzasi. Parser — `frontend/src/modules/rules/utils/rule-text.ts`
(`## ` sarlavha, `- ` ro'yxat, `1. ` qadamlar, `**qalin**`), web va mobil
faqat uslub qo'yadi. Fayl UI import qilmaydi; guard: `rule-text.spec.ts`.

**Modul o'chirilishi mumkin:** `companies.internal_rules_enabled`, default
**`true`** — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB qilingan
istisno (`quality_call_enabled` bilan bir xil sabab): modul faqat matn
KO'RSATADI, birorta oqimni o'zgartirmaydi. O'chirilsa menyu bandi yo'qoladi
(`NavFlags.internalRules`), marshrutni sahifaning o'zi yopadi, AI esa
qoidalardan iqtibos keltirmaydi. Matn O'CHMAYDI.

**Ruxsat:** `COMPANY_ACTIONS.RULES_EDIT` — sozlanadigan amal (default faqat
rahbar, sozlamada menejerga berish mumkin). To'rtala ulash qoidasi shunga
ham taalluqli. O'QISH — hamma rolda.

**Bildirishnoma AVTOMATIK emas.** Rahbar matnni bir necha marta tahrirlaydi;
har saqlashda butun jamoaga xabar ketsa, xabarnoma qiymatini yo'qotardi.
Shuning uchun alohida amal — `POST /rules/announce` («Xodimlarga xabar
berish»), mavzusi `rules`.

**Mobilda faqat O'QISH va bu ataylab:** qo'llanma uzun matn, uni telefonda
yozish amalda ishlamaydi. Rahbar kompyuterda yozadi, xodim ish joyida
telefonda o'qiydi.

**AI yordamchi — bilim bazasining UCHINCHI qatlami.**
`ai-assistant/company-rules-retriever.service.ts` alohida turadi va
`KnowledgeRetrieverService` ga QO'SHILMAYDI: u yerdagi embedding keshi
butun jarayon uchun bitta va statik korpusga moslangan, aralashtirilsa bir
korxonaning qoidasi boshqasining javobiga tushib ketardi. Kesh kaliti —
`companyId + rules_version` (nashr raqami har tahrirda o'sadi). Qoidalar
promptga tushgan javob KESHLANMAYDI — 15 daqiqalik javob keshi eski
qoidani ko'rsatib turardi.

**Qoidalar ish TARTIBINI belgilaydi, RUXSATNI emas.** Korxona matnga
«kassir buyurtmani o'chira oladi» deb yozsa ham, ruxsat har doim
`action_permissions` dan keladi — promptda ham shunday yozilgan. Aks holda
qo'llanma matni himoya qatlamini aylanib o'tadigan yo'lga aylanardi.

Tahrir SAHIFANING o'zida (`/rules`), sozlamalarda emas: qo'llanmani tor
sozlamalar ustunida tahrirlab, keyin boshqa ekranda o'qib ko'rish ikki
nusxa ekran yasagan bo'lardi. Sozlamalarda faqat o'chirgich va tahrir
huquqi: «Sozlamalar → Ish qoidalari → Ichki tartib-qoidalar».

O'zgarishlar `domain_audit_logs` ga tushadi (`entity_type = 'company_rules'`,
`diffFields` shaklida).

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

### Buyurtmalar ro'yxati — UCH O'Q (MUHIM)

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

### Yo'qotish — HOLAT emas, ISH (MUHIM)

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

## Bosqich vaqtlari — JURNALDAN tiklanadi (MUHIM)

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
