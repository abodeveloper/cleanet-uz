import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Turning ikki qismi: O'LCHAMI («2 kishilik») va TURI («Qalin»). `variant_name`
 * ikkalasidan tuzilgan to'liq yozuv bo'lib qoladi («2 kishilik, qalin») — chek,
 * yorliq va bot faqat uni o'qiydi. Eski qatorlarda qismlar bo'sh: «Katta» o'lcham
 * yoki tur ekanini baza bilmaydi, rahbar saqlaganda yoziladi.
 */
export class ServiceSizeType1796900000000 implements MigrationInterface {
  name = 'ServiceSizeType1796900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "size_name" character varying(60)`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "type_name" character varying(60)`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ALTER COLUMN "variant_name" TYPE character varying(125)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ALTER COLUMN "variant_name" TYPE character varying(60) USING left("variant_name", 60)`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "type_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "size_name"`,
    );
  }
}
