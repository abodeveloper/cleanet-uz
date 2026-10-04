import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sex ishi (yuvish, qadoqlash, joyida yuvish) ish haqi ISH TUGAGAN kuni
 * hisobga tushadi — buyurtma yakunlanishini kutmaydi. Qayta yuvishga
 * qaytsa o'sha summa avtomatik jarima bo'lib ayiriladi.
 *
 * - `staff_penalty_type_enum` ga `rewash_pay_back` (tizim yozuvi);
 * - `order_item_work_logs.pay_reversal_adjustment_id` — qaytarilgan ishning
 *   teskari yozuvi. Hisob QAYTARILGAN yozuvni faqat shu bog'lanish bilan
 *   oladi (eski qaytarilganlar hech qachon hisobga tushmagan).
 *
 * Haydovchi foizi va operator komissiyasi o'zgarmaydi — buyurtma summasidan,
 * yakunlanganda (soxta buyurtma ochib bekor qilish firibgarligi yo'q).
 */
export class WorkPayOnWorkDone1792220000000 implements MigrationInterface {
  name = 'WorkPayOnWorkDone1792220000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."staff_penalty_type_enum" ADD VALUE IF NOT EXISTS 'rewash_pay_back'`,
    );
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
      ADD COLUMN IF NOT EXISTS "pay_reversal_adjustment_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "order_item_work_logs"
          ADD CONSTRAINT "FK_work_log_pay_reversal_adjustment"
          FOREIGN KEY ("pay_reversal_adjustment_id")
          REFERENCES "payroll_adjustments"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
      DROP CONSTRAINT IF EXISTS "FK_work_log_pay_reversal_adjustment"
    `);
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
      DROP COLUMN IF EXISTS "pay_reversal_adjustment_id"
    `);
    // Enum qiymati o'chirilmaydi — mavjud qatorlar o'qilmas bo'lib qolardi.
  }
}
