import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyumning TURI («2 kishilik», «qalin») — bir buyumning turlari mijozga
 * bitta kartada chiqadi. Har tur alohida xizmat bo'lib qoladi (o'z narxi va
 * ish haqi). Bo'sh — buyumning turi yo'q; eski xizmatlar o'zgarmaydi.
 */
export class ServiceVariant1796400000000 implements MigrationInterface {
  name = 'ServiceVariant1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "variant_name" character varying(60)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "variant_name"`,
    );
  }
}
