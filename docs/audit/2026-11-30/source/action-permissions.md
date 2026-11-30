# Korxona sozlaydigan amal huquqlari

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Korxona sozlaydigan amal huquqlari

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

**Menejer — NAZORAT, huquqlari sakkiz o'chirgichda** (`MANAGER_PERMISSION_GROUPS`,
«Sozlamalar → Ish qoidalari → Menejer huquqlari», foydalanuvchi bilan kelishilgan,
2026-11-09). Ko'rish doim ochiq, har YOZISH amali standartda o'chiq va lavozim
bo'yicha yoqiladi. Sex ishi (yuvish/qadoqlash) va pul amallari umuman yo'q.
- `@ManagerGate(action)` (`requires-action.decorator.ts`) `@Roles` yonida turadi va
  FAQAT menejerni tekshiradi — operator va boshqalar o'zgarmaydi. Controllerda
  `ActionPermissionGuard` bo'lishi shart. Beshta amal (`manager_*`) katalogda, qolgan
  to'qqiztasi mavjud amallar (qabul, ombor, shoshilinch …): ularda boshqa rollar «Kim nima
  qiladi» LAVOZIM kartalarida (`ActionPermissionMatrix`; amal × rol jadvali «juda sodda» deb
  rad etilgan; menejer kartasi ATAYLAB yo'q), menejer FAQAT «Menejer huquqlari» kartasida.
- Ekran: `managerMay` (`role-access.ts`), tugmalar — `useManagerAccess()`.
- Maosh o'chiq bo'lsa summa serverdan chiqmaydi (`stripStaffPay`, «Xodimlar» hisoboti).
- Yangi yozish endpointi menejerga ochilsa `@ManagerGate` qo'y yoki sababi bilan
  `NOT_GATED` ga yoz. Guard: `common/permissions/manager-permissions.spec.ts` (hamma
  controllerni o'qiydi), frontend `action-permissions-sync.spec.ts` (guruhlar bir xil).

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
