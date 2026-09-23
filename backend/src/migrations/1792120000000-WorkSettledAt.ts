import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodim «faqat asosiy maosh»ga o'tkazilganda, hali to'lanmagan ish haqi
 * hisobga alohida qator bo'lib yoziladi va o'sha payt shu ustunga
 * qayd etiladi. Busiz tarif qayta yoqilganda o'sha ish ikkinchi marta
 * hisoblanardi.
 */
export class WorkSettledAt1792120000000 implements MigrationInterface {
  name = 'WorkSettledAt1792120000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "compensation_plans" ADD COLUMN IF NOT EXISTS "work_settled_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "compensation_plans" DROP COLUMN IF EXISTS "work_settled_at"`,
    );
  }
}
