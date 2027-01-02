import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Boshlang'ich pul kassa sanalgandan KEYIN kiritilishi
 * (`docs/agents/money/cash-model.md`, 34-holat): sanalgan pul ikki marta
 * hisoblanmasligi uchun summaning naqdga tushmaydigan qismi va u izohlaydigan
 * yopish saqlanadi. Eski yozuvlar o'zgarmaydi.
 */
export class OpeningAfterClose1801600000000 implements MigrationInterface {
  name = 'OpeningAfterClose1801600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE money_places ADD COLUMN IF NOT EXISTS opening_close_id uuid NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE money_places ADD COLUMN IF NOT EXISTS opening_close_amount numeric(14,2) NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE money_places DROP COLUMN IF EXISTS opening_close_amount`,
    );
    await queryRunner.query(
      `ALTER TABLE money_places DROP COLUMN IF EXISTS opening_close_id`,
    );
  }
}
