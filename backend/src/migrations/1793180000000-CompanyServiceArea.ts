import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xizmat hududi (`common/settings/service-area.ts`): sex atrofidagi doira
 * radiusi va mijoz kanalidan hududdan tashqaridagi so'rov rejimi. `NULL` —
 * hudud belgilanmagan (bugungi xatti-harakat: tekshiruv yo'q).
 */
export class CompanyServiceArea1793180000000 implements MigrationInterface {
  name = 'CompanyServiceArea1793180000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "service_area" jsonb NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "service_area"`,
    );
  }
}
