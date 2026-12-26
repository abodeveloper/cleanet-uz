import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI operatorga: suhbatdan yig'ilgan qoralama va qisqa mazmun (`ai_brief`),
 * mijoz aytgan ANIQ kun va soat. `preferred_when` («bugun / ertaga») murojaat
 * ochilgan kunga nisbatan edi: uch kundan keyin yozilgan «ertaga» o'tib ketgan
 * bo'lib ko'rinardi.
 */
export class LeadAiBrief1800100000000 implements MigrationInterface {
  name = 'LeadAiBrief1800100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests"
         ADD COLUMN IF NOT EXISTS "ai_brief" jsonb,
         ADD COLUMN IF NOT EXISTS "preferred_on" date,
         ADD COLUMN IF NOT EXISTS "preferred_time" varchar(5)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests"
         DROP COLUMN IF EXISTS "ai_brief",
         DROP COLUMN IF EXISTS "preferred_on",
         DROP COLUMN IF EXISTS "preferred_time"`,
    );
  }
}
