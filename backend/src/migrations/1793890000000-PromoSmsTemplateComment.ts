import type { MigrationInterface, QueryRunner } from 'typeorm';

/** SMS xabarnoma matni — moderatorga izoh (o'zgaruvchan qismlar). */
export class PromoSmsTemplateComment1793890000000 implements MigrationInterface {
  name = 'PromoSmsTemplateComment1793890000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "promo_sms_templates" ADD COLUMN IF NOT EXISTS "comment" varchar(500)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "promo_sms_templates" DROP COLUMN IF EXISTS "comment"`);
  }
}
