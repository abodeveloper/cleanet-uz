import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Rahbar kassasidagi pul sexdagi qutidami?» — bir martalik savolga javob
 * berilgan payt. Rahbar ilgari mijozdan o'zi qabul qilgan naqd «Rahbar
 * kassasi»ga yozilgan, lekin jismonan qutida turgan bo'lishi mumkin
 * (kassa-model.md, «O'tish»). Javob berilgach savol qayta chiqmaydi.
 */
export class OwnerCashMoveHint1792535000000 implements MigrationInterface {
  name = 'OwnerCashMoveHint1792535000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE money_places ADD COLUMN IF NOT EXISTS move_hint_resolved_at timestamptz NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE money_places DROP COLUMN IF EXISTS move_hint_resolved_at`);
  }
}
