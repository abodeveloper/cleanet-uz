-- Development: BARCHA ish ma'lumotlarini tozalash.
-- Keyin `SeedService.seed()` demo ma'lumotlarni qaytadan yaratadi
-- (`npm run db:reset`).
--
-- Jadvallar ro'yxati QO'LDA yozilmaydi: ilgari bu yerda faqat buyurtma,
-- mijoz, xodim va korxonalar o'chirilar, yangi jadvallar esa (daftar,
-- chiqimlar, ish haqi, kassalar, bildirishnomalar…) unutilib, har
-- tozalashda egasiz qatorlar bo'lib yig'ilib borardi. Endi `public`
-- sxemadagi HAR jadval tozalanadi, faqat quyidagilar saqlanadi:
--   migrations         — sxema tarixi;
--   platform_settings  — bot tokeni, API kalitlari, Click/SMS sozlamalari
--                        (ularni qayta kiritish kerak bo'lmasin).

DO $$
DECLARE
  tables text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
    INTO tables
    FROM pg_tables
   WHERE schemaname = 'public'
     AND tablename NOT IN ('migrations', 'typeorm_metadata', 'platform_settings');

  IF tables IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || tables || ' RESTART IDENTITY CASCADE';
  END IF;
END $$;
