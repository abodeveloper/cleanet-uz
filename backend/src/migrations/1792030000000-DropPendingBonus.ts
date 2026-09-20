import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `compensation_plans.pending_bonus` olib tashlanadi — mukofotning
 * IKKINCHI yo'li edi.
 *
 * Nega ortiqcha: mukofot `payroll_adjustments` orqali yoziladi va
 * qoldiqqa DARHOL tushadi, `pending_bonus` esa davr yopilguncha kutar va
 * yopishda nolga tushardi. Bir xil ma'noli ikki yo'l, ikki xil
 * xatti-harakat. Birorta ekranda (web ham, mobil ham) bu maydon
 * ko'rsatilmagan — unga faqat xom API chaqiruvi bilan yetib borilardi.
 *
 * PUL YO'QOLMAYDI: noldan farqli qiymat oddiy mukofotga aylantiriladi —
 * xarajat (SALARY) + defter yozuvi + `payroll_adjustments` qatori, ya'ni
 * `recordAdjustment` yaratadigan narsaning AYNAN o'zi. Shundan keyingina
 * ustun tashlanadi. Faqat qatorni o'chirib yuborish xodimga va'da
 * qilingan mukofotni izsiz yo'qotardi.
 *
 * Defter yo'nalishi `LedgerService.deriveFromExpense` dan (SALARY):
 * `salary_expense` DEBIT, `employee_payable` KREDIT.
 */
export class DropPendingBonus1792030000000 implements MigrationInterface {
  name = 'DropPendingBonus1792030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn: Array<{ exists: boolean }> = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'compensation_plans'
          AND column_name = 'pending_bonus'
      ) AS exists
    `);
    if (!hasColumn[0]?.exists) return;

    const rows: Array<{
      company_id: string;
      worker_id: string;
      pending_bonus: string;
    }> = await queryRunner.query(`
      SELECT company_id, worker_id, pending_bonus
      FROM compensation_plans
      WHERE pending_bonus IS NOT NULL
        AND CAST(pending_bonus AS numeric) > 0
    `);

    for (const row of rows) {
      const note = 'Mukofot (eski «kutilayotgan mukofot»dan)';

      const expense: Array<{ id: string }> = await queryRunner.query(
        `
        INSERT INTO expenses (
          id, company_id, created_at, updated_at,
          amount, category, note, spent_at, status
        ) VALUES (
          uuid_generate_v4(), $1::uuid, NOW(), NOW(),
          $2::numeric, 'salary', $3, NOW(), 'approved'
        )
        RETURNING id
        `,
        [row.company_id, row.pending_bonus, note],
      );
      const expenseId = expense[0]?.id;
      if (!expenseId) continue;

      await queryRunner.query(
        `
        WITH tx AS (SELECT uuid_generate_v4() AS tid)
        INSERT INTO ledger_entries (
          id, company_id, created_at, updated_at,
          transaction_id, account, debit, credit,
          entry_type, ref_type, ref_id, occurred_at, note
        )
        SELECT
          uuid_generate_v4(), $1::uuid, NOW(), NOW(),
          tx.tid, 'salary_expense'::ledger_account_enum, $2::numeric, 0,
          'salary_accrual'::ledger_entry_type_enum,
          'expense'::ledger_ref_type_enum,
          $3::uuid, NOW(), $4
        FROM tx
        UNION ALL
        SELECT
          uuid_generate_v4(), $1::uuid, NOW(), NOW(),
          tx.tid, 'employee_payable'::ledger_account_enum, 0, $2::numeric,
          'salary_accrual'::ledger_entry_type_enum,
          'expense'::ledger_ref_type_enum,
          $3::uuid, NOW(), $4
        FROM tx
        `,
        [row.company_id, row.pending_bonus, expenseId, note],
      );

      await queryRunner.query(
        `
        INSERT INTO payroll_adjustments (
          id, company_id, created_at, updated_at,
          worker_id, type, amount, note, recorded_at, expense_id
        ) VALUES (
          uuid_generate_v4(), $1::uuid, NOW(), NOW(),
          $2::uuid, 'bonus', $3::numeric, $4, NOW(), $5::uuid
        )
        `,
        [row.company_id, row.worker_id, row.pending_bonus, note, expenseId],
      );
    }

    await queryRunner.query(`
      ALTER TABLE "compensation_plans" DROP COLUMN IF EXISTS "pending_bonus"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Ustun qaytariladi, lekin yaratilgan mukofotlar AVTOMATIK
    // qaytarilmaydi: ular allaqachon to'langan bo'lishi mumkin va ularni
    // so'zsiz orqaga qaytarish xodimning hisobidan pul yechib olardi.
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
      ADD COLUMN IF NOT EXISTS "pending_bonus" numeric(12,2) NOT NULL DEFAULT '0'
    `);
  }
}
