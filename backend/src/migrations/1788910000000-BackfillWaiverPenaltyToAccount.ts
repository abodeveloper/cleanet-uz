import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ochiq kechish jarimalarini xodim hisobiga o‘tkazadi (ikkilamchi oylik ushlashi bo‘lmasin).
 */
export class BackfillWaiverPenaltyToAccount1788910000000
  implements MigrationInterface
{
  name = 'BackfillWaiverPenaltyToAccount1788910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const open: Array<{
      id: string;
      company_id: string;
      worker_id: string;
      amount: string;
      reject_reason: string | null;
      reviewed_by_id: string | null;
      reviewed_at: Date | null;
      created_at: Date;
      order_number: number | null;
    }> = await queryRunner.query(`
      SELECT
        l.id,
        l.company_id,
        l.worker_id,
        l.amount,
        wr.reject_reason,
        wr.reviewed_by_id,
        wr.reviewed_at,
        l.created_at,
        o.order_number
      FROM staff_liabilities l
      LEFT JOIN waiver_requests wr ON wr.id = l.waiver_request_id
      LEFT JOIN orders o ON o.id = l.order_id
      WHERE l.status = 'open'
        AND l.penalty_type = 'waiver_rejected'
    `);

    for (const row of open) {
      const note =
        row.reject_reason?.trim() ||
        (row.order_number != null
          ? `Kechish jarimasi (#${row.order_number})`
          : 'Kechish jarimasi');
      const recordedAt = row.reviewed_at ?? row.created_at;

      const inserted: Array<{ id: string }> = await queryRunner.query(
        `
        INSERT INTO payroll_adjustments (
          id, company_id, created_at, updated_at,
          worker_id, type, amount, note, penalty_type,
          recorded_at, recorded_by_id
        ) VALUES (
          uuid_generate_v4(),
          $1,
          NOW(),
          NOW(),
          $2,
          'penalty',
          $3,
          $4,
          'waiver_rejected',
          $5,
          $6
        )
        RETURNING id
        `,
        [
          row.company_id,
          row.worker_id,
          row.amount,
          note,
          recordedAt,
          row.reviewed_by_id,
        ],
      );

      const adjustmentId = inserted[0]?.id;
      if (adjustmentId) {
        await queryRunner.query(
          `
          WITH tx AS (SELECT uuid_generate_v4() AS tid)
          INSERT INTO ledger_entries (
            id, company_id, created_at, updated_at,
            transaction_id, account, debit, credit,
            entry_type, ref_type, ref_id, occurred_at, note, created_by_id
          )
          SELECT
            uuid_generate_v4(), $1::uuid, NOW(), NOW(),
            tx.tid, 'employee_payable'::ledger_account_enum, $2::numeric, 0,
            'adjustment'::ledger_entry_type_enum,
            'payroll_adjustment'::ledger_ref_type_enum,
            $3::uuid, $4::timestamptz, $5, $6::uuid
          FROM tx
          UNION ALL
          SELECT
            uuid_generate_v4(), $1::uuid, NOW(), NOW(),
            tx.tid, 'salary_expense'::ledger_account_enum, 0, $2::numeric,
            'adjustment'::ledger_entry_type_enum,
            'payroll_adjustment'::ledger_ref_type_enum,
            $3::uuid, $4::timestamptz, $5, $6::uuid
          FROM tx
          `,
          [
            row.company_id,
            row.amount,
            adjustmentId,
            recordedAt,
            note,
            row.reviewed_by_id,
          ],
        );
      }

      await queryRunner.query(
        `
        UPDATE staff_liabilities
        SET
          status = 'settled',
          settlement_method = 'account',
          settled_at = COALESCE($2, NOW()),
          settled_by_id = $3,
          settlement_note = 'Xodim hisobiga yozildi',
          updated_at = NOW()
        WHERE id = $1
        `,
        [row.id, recordedAt, row.reviewed_by_id],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Hisobga yozilgan yozuvlarni avtomatik qaytarish xavfli — qo‘lda.
    void queryRunner;
  }
}
