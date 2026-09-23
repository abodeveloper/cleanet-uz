import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodimning ISH DAVRI — vaqt o'qida.
 *
 * Ilgari yagona signal `is_active` bool edi va «qachondan beri nofaol»
 * degan savolga javob yo'q edi. Oqibati ikki tomonga ham xato berardi:
 *
 * - Muhrlash (`finalize`) nofaol xodimni ro'yxatdan CHIQARMAS edi
 *   (`workerIdsForPayGroup` `is_active` ni filtrlamaydi), ya'ni martda
 *   ketgan oylikchi sentabr varaqasida ham TO'LIQ oklad olardi —
 *   qoldig'i o'sib, «Bugun to'lanadi» ro'yxatida abadiy turardi.
 * - Jonli qoldiq esa aksincha: `computeEmployeePay` nofaol xodimni
 *   butunlay o'tkazib yuborar va 1–25 sentabr ISHLAGAN kunlari ham
 *   darhol yo'qolardi, keyin oy muhrlanganda qaytib kelardi.
 *
 * Endi chegara SANA: asosiy haq `created_at` dan `terminated_at` gacha
 * hisoblanadi, `is_active` esa faqat tizimga kira olish-olmasligini
 * bildiradi.
 *
 * Mavjud nofaol xodimlarga sana `updated_at` dan qo'yiladi — bu ularning
 * oxirgi o'zgargan payti, ya'ni amalda nofaol qilingan paytga eng yaqin
 * ma'lumot. Busiz migratsiyadan keyin ham ular oklad olib turaverardi.
 */
export class UserTerminatedAt1792130000000 implements MigrationInterface {
  name = 'UserTerminatedAt1792130000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "terminated_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `UPDATE "users"
          SET "terminated_at" = COALESCE("updated_at", "created_at")
        WHERE "is_active" = false
          AND "terminated_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "terminated_at"`,
    );
  }
}
