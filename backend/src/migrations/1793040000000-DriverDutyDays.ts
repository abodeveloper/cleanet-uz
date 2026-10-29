import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `driver_duty_days` — haydovchining ish kuni («Ishni boshlash» →
 * «Ishni tugatish»). Avtomatik taqsimlash faqat ish kunini boshlaganlarga
 * buyurtma beradi. Haydovchiga kuniga bitta qator.
 */
export class DriverDutyDays1793040000000 implements MigrationInterface {
  name = 'DriverDutyDays1793040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "driver_duty_days" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "work_date" date NOT NULL,
        "started_at" timestamptz NOT NULL,
        "start_source" varchar(16) NOT NULL,
        "ended_at" timestamptz,
        "end_source" varchar(16),
        CONSTRAINT "PK_driver_duty_days" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_driver_duty_days_day" ON "driver_duty_days" ("user_id", "work_date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "driver_duty_days"`);
  }
}
