import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ish tarifi o'zgarishlari — «qachondan amal qiladi» va «kimga ta'sir
 * qildi». Ilgari yangi tarif saqlangan zahoti amal qilardi va xodimga
 * xabar bormasdi (`PayRateChange` entity izohi).
 */
export class PayRateChanges1792140000000 implements MigrationInterface {
  name = 'PayRateChanges1792140000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "pay_rate_changes_source_enum" AS ENUM ('service_rates', 'settings', 'plan');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "pay_rate_changes_status_enum" AS ENUM ('scheduled', 'applied', 'cancelled');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "pay_rate_changes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "source" "pay_rate_changes_source_enum" NOT NULL,
        "worker_id" uuid,
        "status" "pay_rate_changes_status_enum" NOT NULL DEFAULT 'scheduled',
        "effective_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "patch" jsonb NOT NULL,
        "field_changes" jsonb NOT NULL DEFAULT '[]',
        "worker_changes" jsonb NOT NULL DEFAULT '{}',
        "created_by_id" uuid,
        "applied_at" TIMESTAMP WITH TIME ZONE,
        "cancelled_at" TIMESTAMP WITH TIME ZONE,
        "cancelled_by_id" uuid,
        "last_error" text,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pay_rate_changes" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pay_rate_changes_company_status_effective" ON "pay_rate_changes" ("company_id", "status", "effective_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "pay_rate_changes"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "pay_rate_changes_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "pay_rate_changes_source_enum"`);
  }
}
