import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Chiqimni rahbar KEYIN ko'rib chiqadi (`docs/agents/money/cash-model.md`, 3-qoida).
 * Kassa hisobiga ta'sir qilmaydi: pul bergan odam yozganda chiqim darhol
 * kassadan chiqadi, rahbar esa «To'g'ri / Xato yozuv / Asossiz sarf» deydi.
 *
 * Mavjud tasdiqlangan chiqimlar «ko'rib chiqilgan» deb belgilanadi — ularni
 * rahbar oldindan tasdiqlagan, ro'yxat eski yozuvlar bilan to'lib ketmasin.
 */
export class ExpenseCheck1792510000000 implements MigrationInterface {
  name = 'ExpenseCheck1792510000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS checked_at timestamptz NULL`);
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS checked_by_id uuid NULL`);
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS check_result varchar(20) NULL`);
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS check_note text NULL`);
    // Yopilgan kunni TUZATISH (4-qoida): kechroq yozilgan chiqim/oylik shu
    // yopishga bog'lanadi va naqdga tegmaydi; yopilgan kundagi xato chiqim
    // bekor qilinsa — `voided_close_id`.
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS cash_close_id uuid NULL`);
    await queryRunner.query(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS voided_close_id uuid NULL`);
    await queryRunner.query(`ALTER TABLE employee_payments ADD COLUMN IF NOT EXISTS cash_close_id uuid NULL`);
    await queryRunner.query(
      `UPDATE expenses
          SET checked_at = COALESCE(reviewed_at, created_at),
              checked_by_id = reviewed_by_id,
              check_result = 'ok'
        WHERE status = 'approved' AND checked_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employee_payments DROP COLUMN IF EXISTS cash_close_id`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS voided_close_id`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS cash_close_id`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS check_note`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS check_result`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS checked_by_id`);
    await queryRunner.query(`ALTER TABLE expenses DROP COLUMN IF EXISTS checked_at`);
  }
}
