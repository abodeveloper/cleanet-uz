import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * To'lov guruhi (pay group) — oklad oladiganlar va kunlik/«faqat ish»
 * xodimlar alohida yopiladi.
 *
 * Sabab: oklad OY birligida o'lchanadi va faqat oy chegarasida to'g'ri
 * mutanosiblanadi. Ikkalasi bitta yopishda bo'lganda okladchi oy o'rtasida
 * «yarim oylik» bilan qolar, uzun davrda esa bir oy pulini yo'qotardi.
 *
 * Ustun NULLABLE: mavjud yopishlarda guruh tanlanmagan (hamma xodim bitta
 * hujjatda edi). Eski yozuvlar o'qilaveradi, faqat yangi yopishlar guruh
 * bilan yoziladi.
 */
export class PayrollPayGroup1792000000000 implements MigrationInterface {
  name = 'PayrollPayGroup1792000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."payrolls_pay_group_enum" AS ENUM('monthly', 'work');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      ALTER TABLE "payrolls"
        ADD COLUMN IF NOT EXISTS "pay_group" "public"."payrolls_pay_group_enum"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payrolls" DROP COLUMN IF EXISTS "pay_group"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."payrolls_pay_group_enum"`);
  }
}
