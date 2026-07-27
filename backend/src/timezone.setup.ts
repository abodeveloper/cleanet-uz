/**
 * Vaqt mintaqasi determinizmi.
 *
 * `created_at`/`updated_at` ustunlari PostgreSQL'da `timestamp without time zone`
 * turida (TypeORM @CreateDateColumn/@UpdateDateColumn standarti). Ular `now()`
 * orqali UTC devor soati sifatida saqlanadi. Lekin `pg` drayveri bunday qiymatni
 * Node jarayonining MAHALLIY mintaqasida o'qiydi — agar server Asia/Tashkent'da
 * ishlasa, vaqt 5 soatga siljib, noto'g'ri instant qaytadi.
 *
 * Buni ikki yo'l bilan barqarorlashtiramiz:
 *  1) Butun jarayonni UTC'ga mixlaymiz.
 *  2) `timestamp without time zone` (OID 1114) qiymatlarini aniq UTC deb parse qilamiz.
 *
 * Bu fayl main.ts'da ENG BIRINCHI import qilinishi kerak (DB ulanishidan oldin).
 */
process.env.TZ = 'UTC';

const PG_TIMESTAMP_WITHOUT_TZ_OID = 1114;

// `pg` uchun TypeScript deklaratsiyasi yo'q — runtime'da ishlatamiz.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pg = require('pg') as {
  types: {
    setTypeParser: (
      oid: number,
      parser: (value: string | null) => Date | null,
    ) => void;
  };
};

pg.types.setTypeParser(
  PG_TIMESTAMP_WITHOUT_TZ_OID,
  (value: string | null): Date | null =>
    value === null ? null : new Date(`${value.replace(' ', 'T')}Z`),
);
