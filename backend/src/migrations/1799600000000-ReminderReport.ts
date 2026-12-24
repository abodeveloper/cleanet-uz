import type { MigrationInterface, QueryRunner } from 'typeorm';

/** «Har kuni soat 19 da bugungi tushumni yubor» — eslatma o'rniga raqam. */
export class ReminderReport1799600000000 implements MigrationInterface {
  name = 'ReminderReport1799600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "assistant_reminders" ADD COLUMN IF NOT EXISTS "report" varchar(24)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "assistant_reminders" DROP COLUMN IF EXISTS "report"`,
    );
  }
}
