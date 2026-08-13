# SmartWash ERP - SaaS B2B Loyihasi Arxitekturasi va Qoidalari

## 1. Loyiha haqida (Project Overview)
Ushbu loyiha gilam va parda yuvish korxonalarini to'liq avtomatlashtirish uchun mo'ljallangan B2B SaaS (Software as a Service) tizimidir. Tizim bitta server va bitta ma'lumotlar bazasida yuzlab turli korxonalarga (Multi-tenant arxitekturasi) xavfsiz xizmat ko'rsatishiga mo'ljallangan.

## 2. Texnologik Stek (Tech Stack)
- **Backend:** NestJS, TypeScript, TypeORM, PostgreSQL.
- **Frontend (Web):** React, Vite, TypeScript, Tailwind CSS, Shadcn UI, Zustand.
- **Mobile (App):** Hozircha ishlatilmaydi — barcha rollar (operator, haydovchi, sex yuvuvchi, joyida yuvuvchi, qadoqlovchi) web interfeys orqali ishlaydi.
- **Qo'shimcha vositalar:** JWT (Auth), Swagger (API Docs), Bcrypt (Parollar), Docker (DB uchun).

## 3. Asosiy Arxitektura va Xavfsizlik Qoidalari (Core Rules)
- **Multi-Tenancy (Shared Schema):** Barcha ma'lumotlar bitta bazada saqlanadi. Har bir jadvalda qat'iy `company_id` (UUID) ustuni bo'lishi shart.
- **Data Isolation:** NestJS/TypeORM da yozilgan har bir API so'rovi faqat tokendan olingan joriy `company_id` ga tegishli ma'lumotlarni qaytarishi kerak.
- **Clean Code & SOLID:** Kodlar modulli, qisqa va takrorlanmas (DRY) bo'lishi kerak.
- **Til (i18n):** Interfeys matnlari va API xatolik (Error) xabarlari qat'iyan O'zbek tilida yozilsin.

## 4. Foydalanuvchi Rollari (RBAC)
1. `SUPER_ADMIN`: SaaS startap egasi.
2. `COMPANY_ADMIN`: Korxona rahbari.
3. `OPERATOR`: Buyurtma qabul qiladi, yetkazish vaqtini belgilaydi, haydovchilarni tayinlaydi, to'lov va yopish.
4. `DRIVER`: Olib ketish va yetkazib berish vazifalarini bajaradi, mijozda xizmat miqdorini kiritadi.
5. `WASHER`: Sexda o'lcham oladi, yuvish jarayonini boshqaradi.
6. `ON_SITE_WASHER`: Joyida (mijoz manzilida) yuvish — sex oqimidan alohida.
7. `PACKAGER`: Qadoqlash yoki qayta yuvishga yuborish.

## 5. Asosiy Jadvallar
- **Order:** `fulfillment_mode` (`workshop` | `on_site`), `driver_id` (olib ketish), `delivery_driver_id` (yetkazish), `on_site_washer_id` (joyida), `on_site_scheduled_at`, `on_site_note`, `priority` (normal/express), `delivery_scheduled_at`, `delivery_notes`, `status`, moliyaviy maydonlar.
- **OrderItem:** `short_id`, `item_status`, `worker_id`, `packager_id`, `rack_number`, `evidence_url`.
- **Service:** `washer_rate`, `packager_rate`, `on_site_washer_rate` (joyida ish haqi; 0 bo‘lsa `washer_rate` fallback).

## 6. To'liq Ish Oqimi (Lifecycle v3)

### Bosqich 1 — Operator: buyurtma yaratish
- Operator `/orders/new` da buyurtma yaratadi (`PENDING`).
- Kiritiladi: mijoz, izoh, **prioritet** (oddiy/tezkor), ixtiyoriy **olib ketish haydovchisi**.
- Buyumlar bu bosqichda kiritilmaydi.
- Haydovchi biriktirilmasa — barcha haydovchilarga ko'rinadi; biriktirilsa — faqat shu haydovchiga.

### Bosqich 2 — Haydovchi: mijozdan olib kelish
- `/tasks` → «Olib ketish» bo'limida buyurtma ko'rinadi.
- Tayinlanmagan buyurtmani haydovchi **oladi** (`claim`).
- **Yo'ldaman** deb tasdiqlaydi → `IN_TRANSIT`.
- Mijozda xizmatlar miqdorini kiritadi (masalan: gilam 2 ta, parda 4 ta) → buyumlar `QUEUED` holatida sex navbatiga tushadi.
- Ixtiyoriy: haydovchi o'lchamni mijozda oladi yoki sexga olib keladi.

### Bosqich 3 — Yuvuvchi
- `/tasks` navbatida `queued` buyumlar ko'rinadi.
- Yuvishni boshlaganda o'lcham kiritiladi → `WASHING` → tugagach `WASHED`.

### Bosqich 4 — Qadoqlovchi
- Navbatda `washed` buyumlar ko'rinadi.
- `WASHED → PACKAGED` (+ javon raqami) yoki **qayta yuvish** (`WASHING` ga qaytarish).

### Bosqich 5 — Operator: yetkazishni rejalashtirish
- Barcha buyumlar `packaged` bo'lgach, `/tasks` da operator uchun «Tayyor buyurtmalar» navbatida ko'rinadi.
- Operator mijoz bilan gaplashib **yetkazish vaqti** va izohni kiritadi.
- Ixtiyoriy yetkazish haydovchisi tayinlanadi (yoki barcha haydovchilarga ochiq qoldiriladi).
- **API:** `PATCH /orders/:id/delivery-driver`
- Buyumlar `READY_FOR_DELIVERY` holatiga o'tadi.

### Bosqich 6 — Haydovchi: mijozga yetkazish
- `/tasks` → «Yetkazib berish» bo'limida buyurtma paydo bo'ladi.
- `READY_FOR_DELIVERY → OUT_FOR_DELIVERY → COMPLETED`.

### Bosqich 7 — Operator: buyurtmani yopish
- Buyurtma `out_for_delivery` va barcha buyumlar `completed` bo'lganda to'lov qabul qilinadi va buyurtma yopiladi.

### Parallel oqim — Joyida yuvish (`fulfillment_mode=on_site`)
Sex / haydovchi / qadoqlash zanjiriga **aralashmaydi** (driver tasks, work queue, ops board, operator-ready faqat `workshop`).

1. Operator `/orders/new` da **Joyida** tanlaydi (`PENDING`). Ixtiyoriy: `on_site_washer_id`, `on_site_scheduled_at` (vaqt), `on_site_note` (izoh). Sex maydonlari (haydovchi/yetkazish) yashirinadi.
2. Joyida yuvuvchi `/tasks` da: ochiq navbat → `claim` → yo‘lda (`confirm-en-route` → `IN_TRANSIT`) → ishni boshlash (xizmat/o‘lcham; **har qator** uchun ixtiyoriy `leadWasherId` + yordamchilar → `WASHING`) → tugatish (`COMPLETED`, ixtiyoriy to‘lov).
3. Bir nechta yuvuvchi **buyum darajasida** (`order_item_washers`): qator lead + `join-wash` / `PUT .../items/:id/washers`; buyurtma lead barcha buyumlarni ham boshqara oladi. Ulush foizi buyum bo‘yicha (work log `on_site_washer`).
4. Operator buyurtmada yuvuvchini tayinlaydi/o‘zgartiradi: `PATCH /orders/:id/on-site-washer`.
5. Naqd: haydovchi kabi `PENDING` handover → `/my-cash`. Ish haqi: `on_site_washer_rate` + work logs.

**API:** `GET /orders/my-tasks?phase=on_site&stage=...`, `POST .../on-site/claim|confirm-en-route|start-work|join|complete`, `PATCH/DELETE/PUT .../on-site/washers`.

## 7. Inline UI modeli (v3)
Barcha jarayon amallari **`/tasks`** sahifasida rol bo'yicha ko'rinadi. Alohida `/workflow` skaner sahifasi **yo'q** (`/workflow` → `/tasks` ga yo'naltiriladi).

| Rol | `/tasks` bo'limi | Amallar |
|-----|------------------|---------|
| Driver | Olib ketish / Yetkazib berish | claim, yo'lda, qabul qilish, yetkazish |
| Washer | Navbat | o'lchash, yuvish boshlash/tugatish |
| Packager | Navbat | qadoqlash, qayta yuvish |
| On-site washer | Joyida (ochiq / mening) | claim, yo'lda, ishni boshlash, tugatish (+ Telegram: navbat / claim / yo'lda / tugatish yoki deep-link `/tasks`) |
| Operator | Tayyor buyurtmalar | yetkazish vaqti, haydovchi tayinlash |

**APIlar:**
- `GET /orders/my-tasks?phase=pickup|delivery` — haydovchi vazifalari
- `GET /orders/my-tasks?phase=on_site` — joyida yuvuvchi vazifalari (`stage=pool|assigned|en_route|working|done`)
- `POST /orders/:id/claim`, `confirm-en-route`, `pickup-items`, `start-delivery`, `complete-delivery`
- `POST /orders/:id/on-site/claim|confirm-en-route|start-work|join|complete`, `PATCH /orders/:id/on-site-washer`
- `PATCH/DELETE/PUT /orders/:id/on-site/washers` — joyida jamoa (tasdiq / olib tashlash / ulush)
- `GET /orders/items/queue` — yuvuvchi (`queued`) yoki qadoqlovchi (`washed`)
- `PATCH /orders/items/:itemId/measure-and-wash`, `complete-wash`, `package`
- `POST /orders/items/:itemId/rewash`
- `GET /orders/operator-ready` — qadoqlangan buyurtmalar
- `GET /orders/tasks/summary` — `pickupTasks`, `deliveryTasks`, `queueItems`, `onSiteTasks`

## 8. Statuslar
```
PENDING → IN_TRANSIT → QUEUED → WASHING → WASHED → PACKAGED → READY_FOR_DELIVERY → OUT_FOR_DELIVERY → COMPLETED
```

| Rol | Ruxsat etilgan o'tishlar |
|-----|--------------------------|
| Driver (pickup) | claim, `pending→in_transit`, mijozda buyum qabul (`in_transit→queued`) |
| Washer | `queued→washing` (o'lcham bilan), `washing→washed` |
| Packager | `washed→packaged`, qayta yuvish (`→washing`) |
| Driver (delivery) | `ready_for_delivery→out_for_delivery`, `out_for_delivery→completed` |
| On-site washer | `pending→in_transit→washing→completed` (sex statuslarini o‘tkazib yuboradi) |
| Operator | buyurtma yaratish, yetkazish rejalashtirish, to'lov va yopish |

## 9. Edge Cases
- **Tezkor buyurtma:** `priority=express` — haydovchi navbatida yuqoriroq ko'rinadi.
- **Haydovchi biriktirilmasa:** barcha haydovchilar ko'radi, birinchi `claim` qilgan oladi.
- **Joyida yuvuvchi biriktirilmasa:** ochiq navbat — birinchi `claim` oladi.
- **Qayta yuvish:** `washed` dan `washing` ga qaytarish.
- **Split order:** Qisman yetkazib berish — tayyor buyumlar sub-buyurtmaga ajratiladi.
- **Qarz:** Qisman to'lov `Customer.debt_balance` ga yoziladi.
- **Ombor (Sklad):** Mijoz buyurtmani hozir olmasa (masalan ta'mir tufayli), buyum javondan skladga vaqtincha o'tkaziladi. Holatlar `PENDING_STORAGE` (omborga qo'yish kutilmoqda) va `IN_STORAGE` (skladda) — chiziqli oqimda emas, "hold". Operator/haydovchi omborga qo'yishni **boshlaydi** (`request-storage` / `return-to-storage`), qadoqlovchi jismonan joylashtirib joyni kiritadi va **tasdiqlaydi** (`confirm-storage`). Skladdan chiqarish = yetkazishni qayta rejalashtirish (`delivery-driver`). `expected_retrieval_at` (kutilayotgan olib berish sanasi) faqat ma'lumot sifatida saqlanadi va Ombor kartasida ko'rsatiladi — alohida eslatma/qo'ng'iroq yaratilmaydi. Sahifa: `/warehouse`.

## 10. Web Sahifalar
| Sahifa | Rollar | Vazifa |
|--------|--------|--------|
| `/orders/new` | Operator, Admin | Buyurtma: Sex yoki Joyida; joyida — `on_site_washer_id` / `on_site_scheduled_at` / `on_site_note` |
| `/orders/:id` | Operator, Admin | Yetkazish, to'lov, split, tarix |
| `/warehouse` | Operator, Admin, Qadoqlovchi | Ombor: skladga joylashtirish, chiqarish, ma'lumot yangilash |
| `/tasks` | Barcha ishlab chiqarish rollari | Inline jarayon amallari |
| `/reports` | Admin, Operator | Operatsion hisobotlar — filtrlarda `fulfillmentMode` (Sex / Joyida) ajratiladi |

## 11. Telegram bot (xodim)
Platforma botida xodim bog‘langach rol bo‘yicha menyu ochiladi.
- **Joyida yuvuvchi:** «Ochiq navbat» / «Mening vazifalarim»; amallar: claim, yo‘lda, tugatish; ishni boshlash (o‘lcham) — web `/tasks` deep-link (`FRONTEND_URL/tasks`).
- **Lokatsiya:** operator, admin, haydovchi, joyida yuvuvchi.
