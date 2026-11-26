import { MigrationInterface, QueryRunner } from 'typeorm';

/** SMS'dagi korxonaning qisqa nomi (bo'sh — asosiy nom). */
export class CompanySmsName1793770000000 implements MigrationInterface {
  name = 'CompanySmsName1793770000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sms_name" varchar(24)`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "sms_name"`);
  }
}
