# Migratsiyalar (TypeORM)

Sxema o'zgarishlari endi **migratsiyalar** orqali boshqariladi — `synchronize` yoki
qo'lda `sql/` fayllar orqali emas. Har bir o'zgarish versiyalanadi va `migrations`
jadvalida qaysi migratsiya qo'llanilgani kuzatiladi.

CLI DataSource: [`src/data-source.ts`](../data-source.ts). U `.env` dan ulanadi.

## Buyruqlar

```bash
# Entity o'zgarishidan yangi migratsiya generatsiya qilish (DB bilan farqni topadi)
npm run migration:generate -- src/migrations/OzgarishNomi

# Bo'sh migratsiya (qo'lda yozish uchun — data backfill va h.k.)
npm run migration:create src/migrations/OzgarishNomi

# Kutilayotgan migratsiyalarni qo'llash
npm run migration:run

# Oxirgi migratsiyani orqaga qaytarish
npm run migration:revert

# Holatni ko'rish ([X] = qo'llangan, [ ] = kutilmoqda)
npm run migration:show
```

## Ish oqimi (yangi o'zgarish)

1. Entity(lar)ni tahrirlang.
2. `npm run migration:generate -- src/migrations/Nom` — SQL avtomatik chiqadi.
3. Chiqqan faylni **ko'rib chiqing** (ba'zan generator ortiqcha yoki noto'g'ri
   qadam qo'shadi; ayniqsa enum/index o'zgarishlarida).
4. `npm run migration:run` bilan lokalda sinang.
5. Deploy vaqtida CI/CD `npm run migration:run` ni chaqiradi.

## Muhim qoidalar

- **Production:** `DB_SYNCHRONIZE=false` bo'lishi SHART. Sxema faqat
  `migration:run` orqali o'zgaradi. `synchronize: true` productionда
  ma'lumotni yo'qotishi mumkin.
- Migratsiyalar ilova ishga tushganda **avtomatik ishlamaydi** — deploy
  bosqichida ataylab chaqiriladi (nazorat uchun).
- Bir marta qo'llangan va push qilingan migratsiyani tahrirlamang — yangi
  migratsiya yozing.
- **Ma'lumot to'ldirish (backfill) ham migratsiyada — servis ichida EMAS.**
  Eski yozuvlarni tuzatish `onModuleInit()` ga yozilsa, u har ishga tushishda
  qayta bajariladi: butun jadval bo'ylab og'ir UPDATE, tenant filtrisiz,
  bir nechta nusxa ko'tarilsa parallel. `NOT EXISTS` bilan idempotent
  qilingani buni oqlamaydi — narx baribir har restartda to'lanadi.
  Namuna: `LegacyDataBackfills1789500000000`.
- **Indeks yaratsangiz entity'ga ham `@Index('AYNAN_SHU_NOM', [...])`
  qo'shing.** Aks holda `migration:generate` uni "ortiqcha" deb bilib
  o'chirish migratsiyasini chiqaradi. Nom migratsiyadagi bilan bir xil
  bo'lishi shart. Qisman indeks — `{ where: '"ustun" IS NOT NULL' }`.

## Mavjud (production) bazaga birinchi marta joriy qilish

`InitialSchema` — hozirgi to'liq sxemaning "baseline" surati. Jadvallar
ALLAQACHON mavjud bo'lgan bazada uni QAYTA ishlatib bo'lmaydi (xato beradi).
Buning o'rniga uni "qo'llangan" deb belgilang:

```sql
-- Faqat mavjud bazada, BIR MARTA. Timestamp = migratsiya fayl nomidagi raqam.
CREATE TABLE IF NOT EXISTS migrations (
  id SERIAL PRIMARY KEY,
  "timestamp" bigint NOT NULL,
  name character varying NOT NULL
);
INSERT INTO migrations ("timestamp", name)
VALUES (1784653839479, 'InitialSchema1784653839479');
```

Shundan keyin faqat KEYINGI migratsiyalar `migration:run` da qo'llanadi.

Yangi (bo'sh) bazada esa hech narsa kerak emas — `npm run migration:run`
baseline'ni to'liq quradi (`uuid-ossp` kengaytmasi ham yaratiladi).

## Eski `sql/` papkasi

`backend/sql/*.sql` — migratsiyagacha bo'lgan qo'lda skriptlar. Ular
`InitialSchema` ichida allaqachon mujassam. Tarix uchun saqlanadi, lekin yangi
o'zgarishlar u yerga YOZILMAYDI — migratsiya ishlatiladi.
