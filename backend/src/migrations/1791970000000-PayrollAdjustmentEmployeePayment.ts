import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Naqd berilgan mukofotning XODIM to'lovi uchun alohida ustun.
 *
 * Ilgari `payroll_adjustments.payment_id` ikkita boshqa-boshqa jadvalga
 * ishora qilardi: Click/terminal farqi jarimasida — `payments` (mijoz
 * to'lovi), naqd berilgan bonusda — `employee_payments` (xodimga
 * berilgan pul). Bitta ustun ikkala jadvalga tashqi kalit bo'la
 * olmaydi, shuning uchun «Naqd berildi» belgilangan mukofot tashqi
 * kalit xatosi bilan UMUMAN saqlanmasdi (FK mavjud bo'lgan bazada), FK
 * qo'yilmagan bazada esa ustun ikki ma'noli bo'lib qolar va o'chirish
 * yo'li noto'g'ri jadvaldan qidirardi.
 *
 * Endi mijoz to'lovi `payment_id` da, xodim to'lovi `employee_payment_id`
 * da. Eski yozuvlar KO'CHIRILADI — `payment_id` qiymati
 * `employee_payments` da topilsa yangi ustunga o'tadi.
 */
export class PayrollAdjustmentEmployeePayment1791970000000
  implements MigrationInterface
{
  name = 'PayrollAdjustmentEmployeePayment1791970000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        ADD COLUMN IF NOT EXISTS "employee_payment_id" uuid
    `);

    // Ko'chirish: qiymat qaysi jadvalda borligiga qarab. Taxmin qilinmaydi
    // (bonus/jarima turiga emas, HAQIQIY qatorga qaraladi) — aks holda
    // mavjud bo'lmagan yozuvga ishora ko'chib ketardi.
    await queryRunner.query(`
      UPDATE "payroll_adjustments" a
      SET "employee_payment_id" = a."payment_id",
          "payment_id" = NULL
      WHERE a."payment_id" IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM "employee_payments" ep WHERE ep."id" = a."payment_id"
        )
    `);

    // Lokal bazada `DB_SYNCHRONIZE` `payment_id` ga `payments` bo'yicha FK
    // qo'yib yuborgan bo'lishi mumkin — u ko'chirishdan keyin to'g'ri
    // qoladi, shuning uchun tegilmaydi.
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "payroll_adjustments"
          ADD CONSTRAINT "fk_payroll_adjustments_employee_payment"
          FOREIGN KEY ("employee_payment_id")
          REFERENCES "employee_payments"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "payroll_adjustments"
      SET "payment_id" = "employee_payment_id"
      WHERE "employee_payment_id" IS NOT NULL
        AND "payment_id" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP CONSTRAINT IF EXISTS "fk_payroll_adjustments_employee_payment"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP COLUMN IF EXISTS "employee_payment_id"
    `);
  }
}
