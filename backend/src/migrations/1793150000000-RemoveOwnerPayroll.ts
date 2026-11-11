import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona rahbariga ish haqi yuritilmaydi (`isPayrollStaff`), lekin qoida
 * qo'yilguncha unga kunlik stavka yozilib, muhrlangan. Varaqadagi rahbar
 * qatori o'chiriladi va o'sha summa varaqa jamidan, oylik chiqimidan hamda
 * daftar yozuvidan ayiriladi — aks holda «xodimlarga to'lanishi kerak»
 * mavjud bo'lmagan qarzni ko'rsatib turardi. Menejer sexda ishlamaydi:
 * «faqat ish» rejasi va ish tarifi o'chiriladi.
 */
export class RemoveOwnerPayroll1793150000000 implements MigrationInterface {
  name = 'RemoveOwnerPayroll1793150000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Bitta so'rov: ayirish va o'chirish bir-biridan ajralmasin.
    await queryRunner.query(`
      WITH owner_rows AS (
        SELECT e.payroll_id, SUM(e.earned_amount) AS amount
          FROM payroll_entries e
          JOIN users u ON u.id = e.worker_id
         WHERE u.role::text IN ('company_admin', 'super_admin')
         GROUP BY e.payroll_id
      ),
      sealed AS (
        UPDATE payrolls p
           SET total_amount = p.total_amount - o.amount
          FROM owner_rows o
         WHERE p.id = o.payroll_id
        RETURNING p.expense_id, o.amount
      ),
      expense_fix AS (
        UPDATE expenses x
           SET amount = x.amount - s.amount
          FROM sealed s
         WHERE x.id = s.expense_id
        RETURNING x.id
      ),
      ledger_fix AS (
        UPDATE ledger_entries l
           SET debit = CASE WHEN l.debit > 0 THEN l.debit - s.amount ELSE l.debit END,
               credit = CASE WHEN l.credit > 0 THEN l.credit - s.amount ELSE l.credit END
          FROM sealed s
         WHERE l.ref_type::text = 'expense'
           AND l.ref_id = s.expense_id
           AND l.entry_type::text = 'salary_accrual'
        RETURNING l.id
      )
      DELETE FROM payroll_entries e
       USING users u
       WHERE u.id = e.worker_id
         AND u.role::text IN ('company_admin', 'super_admin')
    `);
    await queryRunner.query(`
      UPDATE compensation_plans p
         SET work_rates_enabled = false
        FROM users u
       WHERE u.id = p.worker_id AND u.role::text = 'manager' AND p.work_rates_enabled
    `);
    await queryRunner.query(`
      UPDATE compensation_plans p
         SET wage_type = 'daily_fixed'
        FROM users u
       WHERE u.id = p.worker_id AND u.role::text = 'manager' AND p.wage_type::text = 'none'
    `);
  }

  public async down(): Promise<void> {
    // Noto'g'ri yozuv qaytarilmaydi.
  }
}
