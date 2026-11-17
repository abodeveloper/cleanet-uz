import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Xizmat tavsifi — mijoz botidagi AI faqat shundan aytadi. */
export class ServiceDescription1793350000000 implements MigrationInterface {
  name = 'ServiceDescription1793350000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "description" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "description"`,
    );
  }
}
