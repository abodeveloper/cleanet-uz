import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xizmat arxivi: buyurtmada ishlatilgan tur o'chirilmaydi, ro'yxatdan ketadi.
 * Nom faqat ro'yxatdagilar orasida takrorlanmaydi — o'chirilgan turni xuddi
 * shu nom bilan qaytadan qo'shish mumkin bo'lsin.
 */
export class ServiceArchive1796600000000 implements MigrationInterface {
  name = 'ServiceArchive1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_services_company_name_live" ON "services" ("company_id", "name") WHERE archived_at IS NULL`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_c573a49640defc85cb732757f9"`,
    );
  }

  /** Arxivda bir xil nom bo'lsa eski indeks qurilmaydi — avval nomlar ajratiladi. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_c573a49640defc85cb732757f9" ON "services" ("company_id", "name")`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_services_company_name_live"`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "archived_at"`,
    );
  }
}
