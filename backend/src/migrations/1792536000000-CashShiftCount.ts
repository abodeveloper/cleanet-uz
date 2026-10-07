import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Smena topshirish (kassa-model.md, 6-qoida): bitta qutida navbat bilan
 * ishlaydigan kassirlar uchun kun o'rtasidagi sanoq. Farq topshirgan
 * kassirga yoziladi — kunni kechqurun yopgan odamga emas.
 */
export class CashShiftCount1792536000000 implements MigrationInterface {
  name = 'CashShiftCount1792536000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_ref_type_enum" ADD VALUE IF NOT EXISTS 'cash_shift'`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."cash_shift_status_enum"
          AS ENUM ('pending', 'accepted', 'rejected', 'cancelled');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS cash_shift_counts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        place_id uuid NOT NULL REFERENCES money_places(id) ON DELETE RESTRICT,
        counted_at timestamptz NOT NULL,
        counted_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
        expected_cash numeric(14,2) NOT NULL,
        counted_cash numeric(14,2) NOT NULL,
        difference numeric(14,2) NOT NULL,
        note text NULL,
        status "public"."cash_shift_status_enum" NOT NULL DEFAULT 'pending',
        resolved_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
        resolved_at timestamptz NULL,
        resolve_note text NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_cash_shift_counts_place"
         ON cash_shift_counts (company_id, place_id, counted_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS cash_shift_counts`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."cash_shift_status_enum"`);
    // Enum qiymati o'chirilmaydi: mavjud daftar qatorlari o'qilmay qolardi.
  }
}
