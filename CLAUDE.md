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
- `OrderLifecycleStatus`, `UserRole`, `OrderFulfillmentMode`, `ExpenseStatus`,
  `ExpensePaidBy`, `PaymentMethod` — yangi kodni tushuntir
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

## Buyruqlar (backend/)
- `npm run start:dev` — ishga tushirish
- `npm test` — testlar (`.int.spec` chetlanadi)
- `npm run test:ai-sync` — AI sinxronlik guardlari (bilim bazasi + sahifa lug'ati)
- `npm run test:knowledge` — faqat bilim bazasi guardi
- `npm run migration:run` — migratsiyalar
