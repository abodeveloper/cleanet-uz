import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona SMS hisobi rejimi (`companies.sms_billing`): `at_cost` — hamma SMS
 * (xizmat ham) korxona balansidan Eskiz tannarxida, oylik chegarasiz.
 * `sms_messages.cost` — shu rejimda bitta SMS'ning haqiqiy narxi.
 * Matn ustun (enum emas) — yangi rejim qo'shilsa ALTER TYPE kerak bo'lmaydi.
 */
export class SmsBillingAtCost1793910000000 implements MigrationInterface {
  name = 'SmsBillingAtCost1793910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sms_billing" varchar(16) NOT NULL DEFAULT 'included'`,
    );
    await queryRunner.query(
      `ALTER TABLE "sms_messages" ADD COLUMN IF NOT EXISTS "cost" numeric(12,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sms_messages" DROP COLUMN IF EXISTS "cost"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "sms_billing"`,
    );
  }
}
