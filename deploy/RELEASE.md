# Cleanet — production relizi (runbook)

Bu fayl **har safar** yangi versiya chiqarilganda bajariladigan tartib.
Serverni **birinchi marta** tayyorlash (server sotib olish, DNS, Docker,
faervol, birinchi ishga tushirish) — alohida: [`README.md`](./README.md).

Ikkalasini aralashtirmang: README bir marta o'qiladi, bu fayl har relizda.

---

## 0. Qisqa versiya (tajribali odam uchun)

```bash
# Lokalda — guardlar
cd backend  && npm test && npm run build
cd ../frontend && npm run build
cd ../mobile && npm run check
git status --porcelain          # BO'SH bo'lsin
git push

# Serverda
cd /opt/cleanet-uz/deploy && ./backup.sh
cd /opt/cleanet-uz && git pull
cd deploy && docker compose up -d --build && docker compose logs -f backend
```

Qolgan bo'limlar — nima uchun shunday va nima buzilishi mumkinligi haqida.

---

## 1. Reliz oldidan — LOKALDA

### 1.1. Guardlarni ishlating

Loyihada drift-guardlar bor: bilim bazasi, sahifa lug'ati, bildirishnoma
matnlari, migratsiya enum'lari, jismoniy joylar mantiqi. Ular **build'ga
ulangan** — ya'ni serverda `docker compose build` paytida ham ishlaydi va
sinxronlik buzilgan bo'lsa **image umuman yig'ilmaydi**. Serverda bilib
olishdan ko'ra lokalda bilgan yaxshi:

| Buyruq | Qayerda | Nimani tutadi |
|---|---|---|
| `npm test` | `backend/` | Barcha unit va drift-guardlar (`.int.spec` chetlanadi) |
| `npm run build` | `backend/` | `prebuild` → AI sinxronlik guardlari + kompilyatsiya |
| `npm run build` | `frontend/` | i18n kalitlari + `vitest run` + `tsc -b` + Vite build |
| `npm run check` | `mobile/` | i18n guard + TypeScript |
| `npm run test:int` | `backend/` | Integratsion testlar — **alohida bazada** (`TEST_DB_NAME`), jonli bazaga tegmaydi |

`test:int` ixtiyoriy, lekin buyurtma hayot sikli yoki pul oqimiga
tegilgan relizda **majburiy** deb qarang.

### 1.2. Migratsiyalarni tekshiring

```bash
cd backend
git log --name-only origin/master..HEAD -- src/migrations | grep -E '^src/migrations' | sort -u
```

Har yangi migratsiya uchun:

- **Yangi enum qiymati** bormi? U migratsiyaga `ALTER TYPE … ADD VALUE
  IF NOT EXISTS` bo'lib yozilgan bo'lsin. Lokalda `DB_SYNCHRONIZE=true`
  bo'lgani uchun buni unutish ishlab chiqishda **umuman sezilmaydi**, jonli
  bazada esa hodisa yozilishi INSERT bosqichida yiqiladi va butun tranzaksiya
  orqaga qaytadi — ya'ni AMAL bajarilmaydi.
  Guard: `src/migrations/migration-enum-sync.spec.ts` (u `npm test` ichida).
- **`down()` da enum qiymati o'chirilmasin** — Postgres'da enum qiymatini
  olib tashlash mavjud qatorlarni o'qilmas qilib qo'yadi.
- **Yangi enum qiymatini SHU MIGRATSIYA ichida ishlatmang** (`UPDATE ... SET
  x = 'yangi_qiymat'` yoki `WHERE x = 'yangi_qiymat'`). Postgres yangi enum
  qiymatini u qo'shilgan tranzaksiya commit bo'lmaguncha ishlatishga yo'l
  qo'ymaydi ("unsafe use of new value ... New enum values must be committed
  before they can be used") — `migration:run` endi har migratsiyani ALOHIDA
  tranzaksiyada bajarsa ham (`-t each` — `backend/docker-entrypoint.sh` va
  `package.json`da), bu faqat MIGRATSIYALAR ORASIDAGI holatni tuzatadi;
  BITTA migratsiya faylining ICHIDA bu muammoni hal qilmaydi. Agar shart bo'lsa, ADD VALUE'dan
  keyin `await queryRunner.query('COMMIT'); await queryRunner.query('BEGIN')`
  bilan tranzaksiyani qayta oching (namuna:
  `src/migrations/1791930000000-CompensationWageTypeNone.ts`), yoki ikkita
  alohida migratsiyaga bo'ling.
- Katta jadvalga indeks qo'shilayotgan bo'lsa, migratsiya qancha
  davom etishini chamalang: entrypoint migratsiyani server ko'tarilishidan
  OLDIN bajaradi, ya'ni o'sha vaqt — **to'xtash vaqti**.

### 1.3. `git status` toza bo'lsin

Serverga kod `git pull` bilan boradi, ya'ni **commit qilinmagan hech narsa
chiqmaydi**. Migratsiya commit qilinmay qolsa, kod yangi ustunni so'raydi-yu
bazada u bo'lmaydi — ilova ishga tushadi va so'rovlarda yiqiladi.

```bash
git status --porcelain     # bo'sh bo'lsin
git push
```

### 1.4. Nimalar o'zgarganini bir marta o'qing

```bash
git log --oneline <oxirgi_reliz_tegi>..HEAD
```

Uchta savolga javob toping — ular reliz xavfini belgilaydi:

1. **Migratsiya bormi?** → to'xtash vaqti va zaxira majburiy.
2. **Env'ga yangi kalit qo'shildimi?** → `deploy/.env` ni yangilash kerak
   (pastdagi 5-bo'lim), aks holda ilova ko'tariladi-yu funksiya o'lik qoladi.
3. **Tashqi integratsiya shartnomasi o'zgardimi?** (Telegram, Click,
   telefoniya webhook yo'llari) → kabinetdagi URL'ni ham yangilash kerak.

---

## 2. Reliz — SERVERDA

### 2.1. Zaxira. Har safar. Istisnosiz

```bash
cd /opt/cleanet-uz/deploy
./backup.sh
```

Skript bazani (`pg_dump --format=custom`) va yuklangan fayllarni
(`uploads`, `storage`) `/var/backups/cleanet` ga oladi.

> **Serverning o'zidagi zaxira — zaxira emas.** Reliz oldidagi nusxani
> boshqa joyga ham ko'chiring: `scp root@SERVER:/var/backups/cleanet/db_*.dump .`

### 2.2. Kodni yangilash va qurish

```bash
cd /opt/cleanet-uz
git pull
cd deploy
docker compose up -d --build
```

Nima bo'ladi:

1. `backend` va `web` image'lari qayta quriladi (frontend build 4 GB RAM'da
   swap talab qiladi — README'dagi 2 GB swap shuning uchun).
2. Backend konteyneri ko'tarilishida `docker-entrypoint.sh` avval
   **migratsiyalarni** bajaradi, keyin serverni ishga tushiradi.
   `DB_SYNCHRONIZE` production'da `false` — sxema FAQAT migratsiya orqali
   o'zgaradi.
3. Postgres qayta qurilmaydi; baza, yuklangan fayllar va TLS sertifikatlari
   Docker volume'larda qoladi.

### 2.3. Kuzating

```bash
docker compose logs -f backend
```

Ko'rishingiz kerak: `→ Migratsiyalar bajarilmoqda…` → migratsiya nomlari →
`→ Server ishga tushmoqda (port 3000)…` → Nest marshrutlari.

Migratsiya yiqilsa konteyner ko'tarilmaydi va **eski kod ham ishlamaydi** —
bu ataylab: yarim ko'chgan sxema bilan ishlagandan ko'ra to'xtab turgan
yaxshi. Darhol 4-bo'limga o'ting.

### 2.4. Holatni tasdiqlang

```bash
docker compose ps                 # hammasi Up / healthy
curl -sI https://app.SIZNING.uz | head -1     # 200
curl -s  https://api.SIZNING.uz/companies/branding -o /dev/null -w '%{http_code}\n'  # 401 — normal, server javob beryapti
```

---

## 3. Relizdan keyingi smoke-test (10 daqiqa)

Avtomatik testlar tutmaydigan narsa — integratsiyalar va reverse proxy.
Har relizda shu ro'yxatdan o'ting:

- [ ] **Login** — web'da kirish, sahifa yangilanganda ichkarida qolish.
- [ ] **Buyurtma** — yangi buyurtma yaratish, buyum qo'shish, holat o'zgartirish.
- [ ] **To'lov** — naqd to'lov qabul qilish, kassaga topshirish.
- [ ] **Bildirishnoma (SSE)** — ikkinchi brauzerda boshqa rol bilan kiring;
      birinchisida amal qiling, ikkinchisida qo'ng'iroq belgisi jonli
      yangilanishi kerak. Yangilanmasa — Caddy oqimni uzayotgan bo'ladi.
- [ ] **Fayl yuklash** — avatar yoki dalil rasmi yuklang, keyin uni ochib
      ko'ring (`/uploads/...` Caddy orqali backendga ketadi).
- [ ] **Mobil** — telefonda kiring, ro'yxat ochiling, push kelishini tekshiring.
- [ ] **AI yordamchi** — bitta savol bering (Gemini kaliti tirikligini
      ko'rsatadi).
- [ ] **Hodisa navbati** — Super admin → **Hodisa navbati** (`/platform/outbox`):
      `failed` qatorlar paydo bo'lmaganini tekshiring.
- [ ] **Migratsiya ro'yxati** — `docker compose exec backend node
      node_modules/typeorm/cli.js migration:show -d dist/src/data-source.js`
      (hammasida `[X]` bo'lsin).

---

## 4. Ortga qaytarish (rollback)

Qaror daraxti oddiy: **migratsiya bo'lganmi?**

### 4.1. Migratsiyasiz reliz — faqat kodni qaytaring

```bash
cd /opt/cleanet-uz
git log --oneline -5           # oldingi ishlagan commit'ni toping
git checkout <commit>
cd deploy && docker compose up -d --build
```

Eng tez va eng xavfsiz yo'l.

### 4.2. Migratsiyali reliz

Migratsiyani orqaga qaytarish **oxirgi chora**, chunki `down()` ma'lumot
yo'qotishi mumkin va enum qiymatlari qaytarib olinmaydi (ataylab).

```bash
cd /opt/cleanet-uz/deploy
docker compose exec backend node node_modules/typeorm/cli.js \
  migration:revert -d dist/src/data-source.js -t each   # BITTA oxirgi migratsiya
```

Keyin kodni ham eski commit'ga qaytaring (4.1).

### 4.3. Bazani zaxiradan tiklash

Faqat ma'lumot buzilganda. **Reliz paytidagi hamma yangi yozuv yo'qoladi.**

```bash
cd /opt/cleanet-uz/deploy
docker compose stop backend
docker compose exec -T postgres pg_restore -U cleanet -d cleanet_erp --clean \
  < /var/backups/cleanet/db_2026-09-17_0200.dump
docker compose start backend
```

---

## 5. Sozlamalar: env ↔ panel

Bu loyihada sozlamalar **ikki joyda** va chegara aniq:

| Qayerda | Nima | Nega |
|---|---|---|
| `deploy/.env` | Domen, baza, `JWT_SECRET`, CORS, `PUBLIC_API_BASE_URL` | Ilova ko'tarilishi uchun kerak — bazadan o'qib bo'lmaydi |
| Super admin → **Sozlamalar** | Telegram, Eskiz SMS, Click, Gemini | Ish davomida almashadi; o'zgartirish uchun serverga kirish shart emas |

**Env'dagi integratsiya kalitlari faqat ZAXIRA.** Panelda qiymat bo'lsa
o'sha ustun turadi. Yangi serverni ko'targanda kalitlarni env'ga emas,
**panelga** yozing — aks holda ikki manba paydo bo'ladi va qaysi biri
ishlayotgani noaniq qoladi.

`.env` o'zgartirilsa qayta qurish shart emas, qayta ishga tushirish yetadi:

```bash
docker compose up -d           # o'zgargan env'ni konteynerga uzatadi
```

---

## 6. Integratsiyalarni ulash (birinchi relizdan keyin bir marta)

Hammasining asosi — **`PUBLIC_API_BASE_URL`** (`https://api.SIZNING.uz`).
Tashqi xizmatlar webhook'ni shu manzilga uradi; noto'g'ri bo'lsa
integratsiya jim qoladi, xato esa faqat o'sha xizmatning kabinetida
ko'rinadi.

| Xizmat | Qayerda sozlanadi | Kabinetga beriladigan URL |
|---|---|---|
| Telegram (xodim + mijoz boti) | Sozlamalar → Platforma → Bot | Avtomatik ro'yxatdan o'tadi — qo'lda kiritilmaydi |
| Click — **platforma obunasi** | Sozlamalar → Click | `https://api.SIZNING.uz/click/webhook` (Prepare va Complete — **bitta** URL) |
| Click — **korxona onlayn to'lovi** | Korxona → Sozlamalar → Click | O'sha `…/click/webhook` |
| Eskiz.uz SMS (parol tiklash OTP) | Sozlamalar → SMS | Webhook yo'q; API email + **API paroli** (web kabinet parolidan farq qiladi) |
| Telefoniya | Korxona → Sozlamalar → Telefoniya | `https://api.SIZNING.uz/telephony/webhook/<token>` — token korxonani aniqlaydi, uni **oshkor qilmang** |
| Gemini (AI yordamchi) | Sozlamalar → Platforma | Webhook yo'q |

Click kabineti Prepare/Complete URL'ni saqlashdan oldin sinov so'rovi
yuboradi; telefoniya (Zadarma) esa URL'ni `GET` bilan tekshiradi. Ikkalasi
ham javob olmasa manzilni **saqlamaydi** — DNS va sertifikat tayyor
bo'lgandan keyin ulang.

---

## 7. Birinchi super admin

Production'da demo ma'lumot yaratilmaydi (`SEED_DATA=false`), shuning uchun
platforma egasi bir marta qo'lda yaratiladi:

```bash
docker compose exec \
  -e SUPER_ADMIN_PHONE=+998901234567 \
  -e SUPER_ADMIN_PASSWORD='juda-kuchli-parol' \
  -e SUPER_ADMIN_NAME='Ism Familiya' \
  backend node dist/src/scripts/create-super-admin.js
```

Qayta ishlatish xavfsiz: shu telefon bilan foydalanuvchi bor bo'lsa hech
narsa o'zgarmaydi (parol ham).

---

## 8. Mobil ilova relizi

Mobil ilova serverga chiqmaydi — u do'konlarga chiqadi va **backend bilan
bir vaqtda yangilanmaydi**. Shuning uchun:

> Backend shartnomasini buzadigan o'zgarish kiritsangiz, foydalanuvchining
> telefonida hali **eski** ilova turadi. Eski mijozni sindirmang.

```bash
cd mobile
npm run check            # i18n + TypeScript
npm run bundle:check     # bundle haqiqatan yig'ilishini tekshiradi
EXPO_PUBLIC_API_URL=https://api.SIZNING.uz eas build --platform android
```

Ikkita nozik joy:

- **`EXPO_PUBLIC_API_URL` majburiy.** Berilmasa ilova Metro xostiga, undan
  ham topmasa `127.0.0.1:3000` ga ulanmoqchi bo'ladi — ya'ni do'kondagi
  build hech qayerga ulanmaydi.
- **Push uchun EAS `projectId` kerak.** U `app.json` da yo'q, `eas init`
  qo'shadi. Bo'lmasa ilova ishlaydi, lekin push token olinmaydi va
  bildirishnoma jim qoladi.

`api.` subdomeni aynan shuning uchun bor: mobil ilova `/api` prefiksisiz,
to'g'ridan-to'g'ri ildizga uradi.

---

## 9. Kundalik ishlash va kuzatuv

```bash
docker compose ps                        # holat
docker compose logs -f backend           # backend loglari
docker compose logs --since 1h backend | grep -i error
docker stats                             # resurs sarfi
df -h                                    # disk (rasm + qo'ng'iroq yozuvlari o'sadi)
```

Nimaga qarash kerak:

- **Super admin → Hodisa navbati** (`/platform/outbox`) — bildirishnoma yoki
  sifat qo'ng'irog'i yetib bormasa **birinchi qaraydigan joy**: holat,
  urinishlar soni va oxirgi xato ko'rinadi, sababni tuzatgach o'sha yerdan
  qayta urinishga qo'yiladi.
- **Zaxira jurnali** — `/var/log/cleanet-backup.log`. Cron jimgina
  o'lishi mumkin, tekshirmasangiz buni yo'qotish kunida bilasiz.
- **Disk** — 80% dan oshsa Volume qo'shing yoki yozuvlar saqlash muddatini
  qisqartiring.

---

## 10. Xavfsizlik — relizda buzilmasligi kerak bo'lgan qoidalar

| Qoida | Tekshirish |
|---|---|
| `DB_SYNCHRONIZE=false` | `docker compose config \| grep SYNCHRONIZE` — compose uni qattiq yozadi, `.env` bilan bekor qilmang |
| `SEED_DATA=false` | Demo korxona va `admin123` paroli jonli bazaga tushmasin |
| `JWT_SECRET` — namuna emas | `openssl rand -hex 32`. Namuna qiymat production'da rad etiladi; **o'zgartirilsa hamma tizimdan chiqib ketadi** |
| `CORS_ORIGINS` — faqat o'z domeningiz | Dev/LAN originlari `NODE_ENV=production` da avtomatik ochilmaydi |
| Postgres tashqariga chiqmaydi | Compose'da `ports:` yo'q, `ufw` da faqat 22/80/443 |
| `.env` git'ga tushmagan | `git status` da ko'rinmasin |

**Bitta ochiq savol — Swagger.** `/api/docs` hozir shartsiz yoqilgan, ya'ni
`https://api.SIZNING.uz/api/docs` internetdan ochiladi. U ma'lumot
chiqarmaydi (hamma endpoint himoyalangan), lekin butun API xaritasini
ko'rsatadi. Yopish kerak bo'lsa — `backend/src/main.ts` da
`SwaggerModule.setup` ni `NODE_ENV !== 'production'` sharti ostiga oling
yoki Caddy'da `/api/docs` ni bloklang. Reliz oldidan qaror qabul qiling.

---

## 11. Zaxira — bir marta sozlanadi, keyin unutiladi

```bash
crontab -e
0 2 * * * /opt/cleanet-uz/deploy/backup.sh >> /var/log/cleanet-backup.log 2>&1
```

14 kun saqlanadi. Provayder snapshot'ini ham yoqing — server butunlay
yo'qolsa `backup.sh` ham u bilan ketadi.

---

## 12. Tez-tez uchraydigan muammolar

| Belgi | Sabab / yechim |
|---|---|
| Konteyner ko'tarilmayapti, logda migratsiya xatosi | Migratsiya yiqilgan — 4-bo'lim. Ilova ataylab ishga tushmaydi |
| `502 Bad Gateway` | Backend yiqilgan yoki hali ko'tarilmagan — `docker compose logs backend` |
| Sertifikat xatosi | DNS serverga qaramayapti — `dig +short app.SIZNING.uz` |
| Login ishlamaydi, konsolda CORS | `.env` dagi `CORS_ORIGINS` domeni noto'g'ri |
| Hamma tizimdan chiqib ketdi | `JWT_SECRET` o'zgartirilgan — eski qiymatni qaytaring |
| Telegram/Click/telefoniya jim | `PUBLIC_API_BASE_URL` yoki kabinetdagi webhook URL — 6-bo'lim |
| Bildirishnoma jonli kelmaydi | SSE oqimi uzilgan; backend loglari va brauzer Network → `notifications/stream` |
| Build RAM yetmay to'xtadi | Swap yo'q yoki kichik — README, 2-qadam |
| Ekranda xom kalit (`notif.something`) ko'rindi | i18n guardi chetlab o'tilgan — to'rtala tilga kalit qo'shing va qayta chiqaring |

---

## 13. Bir nusxadan ortiq backend — hozircha YO'Q

Backend ichida cron vazifalar bor: hodisa navbati, obuna tekshiruvi,
bildirishnoma eslatmalari, telefoniya yozuvlarini ko'chirish, jurnal
tozalash. Ikkinchi nusxa qo'shilsa **cron'lar ikki marta ishlaydi** —
bildirishnomalar takrorlanadi, obuna ikki marta hisoblanadi.

Gorizontal kengaytirish kerak bo'lganda cron'lar alohida bitta konteynerga
ajratilishi shart. 150 korxonagacha bu masala turmaydi (README, 11-bo'lim).
