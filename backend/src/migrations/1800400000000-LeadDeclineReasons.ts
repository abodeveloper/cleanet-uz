import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Voz kechish sabablari korxona bo'yicha (egasi, 2026-12-27). Bo'sh — bugungi olti sabab. */
export class LeadDeclineReasons1800400000000 implements MigrationInterface {
  name = 'LeadDeclineReasons1800400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "lead_decline_reasons" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "lead_decline_reasons"`,
    );
  }
}
