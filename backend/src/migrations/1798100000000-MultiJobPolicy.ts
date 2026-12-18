import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ko'p vazifali siyosatning korxona defaulti (`companies.default_work_policy`).
 * Bo'limda `multiJobPolicy` belgilanmagan bo'lsa shu qiymat qo'llaniladi.
 * `anyone` — bir xodim bir nechta vazifani bajaradi (kichik sex uchun mos);
 * `separate` — yuvish va qadoqlash turli odamlar.
 */
export class MultiJobPolicy1798100000000 implements MigrationInterface {
  name = 'MultiJobPolicy1798100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "default_work_policy" varchar(10) NOT NULL DEFAULT 'anyone'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "default_work_policy"`,
    );
  }
}
