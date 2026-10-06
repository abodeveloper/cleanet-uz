import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'tkazmaning mijoz kaliti — bitta «Topshirish» bosilishi bitta o'tkazma.
 * Tarmoq uzilib odam qayta bossa yoki so'rov qayta yuborilsa, ikkinchi
 * o'tkazma yaratilmaydi: server o'sha kalit bilan yozilganini qaytaradi.
 */
export class MoneyTransferRequestId1792500000000 implements MigrationInterface {
  name = 'MoneyTransferRequestId1792500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE money_transfers ADD COLUMN IF NOT EXISTS client_request_id uuid NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_money_transfers_request"
         ON money_transfers (company_id, client_request_id)
        WHERE client_request_id IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_money_transfers_request"`);
    await queryRunner.query(`ALTER TABLE money_transfers DROP COLUMN IF EXISTS client_request_id`);
  }
}
