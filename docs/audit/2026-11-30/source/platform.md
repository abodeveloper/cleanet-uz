# Platforma, fayl yuklash, xizmat katalogi

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Demo avatarlar — chizilgan, surat EMAS

Demo korxona xodimlariga profil rasmi `modules/seed/demo-avatars.ts` dan
CHIZILADI (ismdan kelib chiqadigan SVG, har safar bir xil) va
`/uploads/demo-avatars` ga yoziladi. Haqiqiy odam surati ishlatilmaydi.
Seed (`seedDemoAvatars`) faqat rasmi YO'Q xodimga qo'yadi — qo'lda
yuklangan rasm almashtirilmaydi, rahbarga tegilmaydi. Mavjud bazaga
qo'yish: `npm run db:seed-avatars`. Bu YUZ IZI EMAS — yuz orqali kirish va
davomat uchun haqiqiy yuz alohida kiritiladi.

## Fayl yuklash — foydalanuvchi SO'ROVDAN olinadi

Multer callbacklari (`destination`, `filename`, `fileFilter`) fayl oqimi
hodisasidan chaqiriladi va u yerda `TenantContext` (AsyncLocalStorage)
ko'rinmasligi mumkin: so'rov tanasi sarlavhalardan KEYIN kelsa (proksi
ortida, ya'ni serverda doim) kontekst bo'sh bo'ladi. Shu sababdan serverda
profil rasmi «Foydalanuvchi aniqlanmadi», logo esa «Korxona aniqlanmadi»
bilan rad etilardi — lokalda tana sarlavhalar bilan birga kelgani uchun
xato umuman sezilmasdi. Callback ichida kim yuklayotgani `req.user` dan
olinadi (`uploads.controller.ts` → `uploader(req)`); handler ichida
kontekst odatdagidek ishlaydi. Guard: `modules/uploads/upload-context.spec.ts`.

Web'da profil rasmi yuklashdan oldin brauzerda kichraytiriladi
(`lib/resize-image.ts`): telefon surati 2 MB chegaradan katta bo'ladi.

## Platforma (super admin) tomoni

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

**Korxonani o'chirish — bog'lanish TARTIBIDA va bitta tranzaksiyada.**
Tenant jadvallari orasida `RESTRICT` bog'lanishlar bor (`orders → customers`,
`order_items → services`, `money_transfers → money_places`), shuning uchun
tozalash tartibi sxemadan hisoblanadi: `company-purge-order.ts` →
`orderTablesForPurge` (bola otadan oldin). Ilgari tartib tasodifiy edi va
buyurtmasi bor korxona umuman o'chmasdi, jurnalda esa «o'chirildi» yozuvi
qolardi — audit endi tranzaksiya ICHIDA. «Bo'sh korxona» ta'rifi ham
kengaygan: buyurtmasiz, lekin pul izi bor korxona (`OTHER_BUSINESS_TABLES` —
kassa o'tkazmasi, oylik, obuna to'lovi …) darrov o'chirilmaydi. Yangi
`RESTRICT` bog'lanish qo'shsang hech narsa qilish shart emas; yangi PUL
jadvali qo'shsang uni shu ro'yxatga yoz. Guard:
`modules/companies/company-purge.int.spec.ts` (haqiqiy baza — mock bu
xatoni ko'rmaydi).

**Demo korxona — `companies.is_demo`.** Ko'rsatish/sinov uchun ochilgan
korxona ichida buyurtma va to'lov to'planadi, lekin u haqiqiy mijoz emas;
belgisiz uni o'chirish uchun arxivda 365 kun kutish kerak edi. Belgi
korxona ochishda yoki keyin korxona sahifasida qo'yiladi («Demo deb
belgilash»). YAGONA oqibati: `isPurgeEligible` uni darrov o'tkazadi — nom
tasdig'i baribir so'raladi. Himoya — obuna to'lovi: to'lagan korxonaga
belgi qo'yilmaydi (`assertCanBeDemo`), belgi qo'yilgandan keyin to'lagan
bo'lsa esa belgi kuchini yo'qotadi (`hasPaidInvoice`). Platforma
statistikasiga ta'sir QILMAYDI — demo korxona hozircha sonlarda sanaladi.

**Rahbar telefoni serverda kanonik shaklga keltiriladi** (`+998XXXXXXXXX`,
`common/utils/login-phone.util.ts`): login aynan mos satrni qidiradi, ya'ni
boshqacha yozilgan raqam ikkinchi foydalanuvchi bo'lib ketardi. Korxona
ochilishi ham jurnalga tushadi (`note: 'create'`).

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

## Buyurtma ochishda manzil — Kabinet uslubida (2026-11-22)

`OrderAddressBlock` (`components/orders/address`, «Buyurtma ochish» →
manzil kartasi; `CustomerLocationPicker` boshqa ekranlarda qoladi): tepada
mijoz Kabinetda saqlagan manzillar (`GET /customers/:id/addresses`, bir
bosishda — nuqta `office`, aniq), tanlangan manzil kartasi (kichik OSM
plitkasi, nuqta holati, «Xaritada o'zgartirish»), podyezd · qavat ·
xonadon · mo'ljal ALOHIDA maydonlarda, pastda «Haydovchi ko'radi: …».
Bazaga avvalgidek BITTA `address_details` matni (`composeAddressDetails` ↔
`parseAddressDetails`, `modules/customers/address-details.ts`); Kabinet/bot
yozgan to'liq matn (« · » bilan) `splitFullAddress` bilan ko'cha va
tafsilotga ajraladi (ilgari hammasi «Manzil» maydonida, «Mo'ljal» bo'sh edi).
Xaritada belgilash — `MapPickDialog`: nuqta markazda qotgan, xarita
suriladi, nom o'zi yangilanadi (uy raqami ko'cha bilan), qidiruv tepada;
koordinata va texnik yozuv yo'q; tanlangan nuqta `map` (taxminiy).

## Xizmat ≠ buyum, tayyor shablonlar, tarjimalar (2026-11-22)

`services.item_name` («Gilam») — BUYUM, mijoz ko'radi: Kabinet («Nimani
yuvamiz?», narxlar, buyurtma qatorlari), bot ro'yxatlari, chek («Gilam ·
3 ta»), yorliq. `services.name` («Gilam yuvish») — XIZMAT: narx, hisobot,
ish haqi tariflari, xodim ro'yxatlari, operator ko'radigan so'rov.
`services.item_kind` (`carpet|quilt|curtain|sofa|other`) — rasm shundan
(ilgari nomdan taxmin, «Palos» adashardi). Qoida BITTA faylda —
`common/settings/service-catalog.ts` (`serviceItemName`, `serviceItemKind`,
`localizedService`); maydon bo'sh eski xizmatda — nomdan taxmin. Migratsiya
`1793670000000` mavjudlarni to'ldiradi. Yangi «mijozga xizmat nomi» joyi
yozsang `localizedService(...).itemName` dan ol, `service.name` dan emas.
**Tarjimalar** — `services.translations` (`{ru:{name,itemName,description},
en:{…}}`, `sanitizeServiceTranslations`): bo'sh — o'zbekchasi; o'zbek kirill
va yangi alifbo YO'Q — avtomatik o'giriladi (Kabinet javobi oxirida). Faqat
mijoz yo'lida (Kabinet tili, bot uz/ru); xodim interfeysi va chop etish
o'zbekcha nomda. **Tarjima kiritilmagan bo'lsa — lug'at** (`ITEM_DICTIONARY`,
`dictionaryItemName`: Gilam → Ковёр/Carpet, Palos, Ko'rpacha, Parda, Divan …),
lug'atda yo'q nom o'zbekcha qoladi; migratsiya `1793680000000` mavjud
xizmatlarga lug'atdan yozadi. Birliklar ham tilda (`м`, `м²`, `кг`). **Shablonlar** — `SERVICE_TEMPLATES` (`GET
/services/templates` — korxonada yo'qlari, `POST /services/from-templates`
— har biri oddiy `create`): nom, buyum, tur, birlik, tavsif va ru/en tayyor;
narx va xodim haqi ATAYLAB yo'q, tavsifda va'da/muddat/chegirma/usul yo'q
(guard `service-catalog.spec.ts`). UI: «Xizmatlar» → «Shablondan qo'shish»
(`ServiceTemplatesDialog`: belgilash → narx va haq; haqsiz qator sariq,
«Ishga tayyorlik» to'sig'i aytiladi), formada «Buyum nomi», «Buyum turi» va
yig'iladigan «Boshqa tillarda».
