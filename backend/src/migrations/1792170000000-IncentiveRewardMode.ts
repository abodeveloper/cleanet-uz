import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat hisoblash usuli — pog'ona-pog'ona (default), butun kun bitta
 * narxda yoki faqat oshgan qismi. Versiyada (pulga ta'sir qiladi) va kun
 * natijasida (muzlatilgan) saqlanadi.
 */
export class IncentiveRewardMode1792170000000 implements MigrationInterface {
  name = 'IncentiveRewardMode1792170000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "incentive_reward_mode_enum" AS ENUM ('bracket', 'flat', 'excess');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await queryRunner.query(
      `ALTER TABLE "incentive_rule_versions" ADD COLUMN IF NOT EXISTS "reward_mode" "incentive_reward_mode_enum" NOT NULL DEFAULT 'flat'`,
    );
    await queryRunner.query(
      `ALTER TABLE "incentive_days" ADD COLUMN IF NOT EXISTS "reward_mode" "incentive_reward_mode_enum" NOT NULL DEFAULT 'flat'`,
    );
    await queryRunner.query(
      `ALTER TABLE "incentive_days" ADD COLUMN IF NOT EXISTS "pool" numeric(14,2) NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "incentive_days" DROP COLUMN IF EXISTS "pool"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incentive_days" DROP COLUMN IF EXISTS "reward_mode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incentive_rule_versions" DROP COLUMN IF EXISTS "reward_mode"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "incentive_reward_mode_enum"`);
  }
}
