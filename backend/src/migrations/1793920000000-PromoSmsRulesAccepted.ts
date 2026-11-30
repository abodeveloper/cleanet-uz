import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rahbar SMS xabarnoma qoidalarini qabul qilgani (kim, qachon, qaysi tahrir) —
 * reklama mazmuni uchun korxona javob beradi (O'RQ-776, 49-modda); qabul
 * qilinmaguncha jo'natma ochilmaydi.
 */
export class PromoSmsRulesAccepted1793920000000 implements MigrationInterface {
  name = 'PromoSmsRulesAccepted1793920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "promo_sms_rules_accepted_at" timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "promo_sms_rules_accepted_by" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "promo_sms_rules_version" varchar(16)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "promo_sms_rules_version"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "promo_sms_rules_accepted_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "promo_sms_rules_accepted_at"`,
    );
  }
}
