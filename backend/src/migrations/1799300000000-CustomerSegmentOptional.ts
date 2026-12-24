import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz profili endi o'zi qo'yilmaydi: standart «narx» edi, shuning uchun
 * botdan yozgan yoki endi saqlangan odam ham «Arzon narx qidiruvchi» bo'lib
 * ko'rinardi. Bo'sh = tanlanmagan.
 *
 * Eski yozuvda «xodim tanladi» bilan «o'zi qo'yildi» farqi saqlanmagan.
 * Buyurtmasi yo'q mijozda belgi olib tashlanadi; buyurtmasi borlarda
 * qoladi — ular orasida xodim ataylab tanlagani bo'lishi mumkin.
 */
export class CustomerSegmentOptional1799300000000 implements MigrationInterface {
  name = 'CustomerSegmentOptional1799300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "segment" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "segment" DROP NOT NULL`,
    );
    await queryRunner.query(
      `UPDATE "customers" c SET "segment" = NULL
        WHERE c."segment" = 'narx'
          AND NOT EXISTS (SELECT 1 FROM "orders" o WHERE o."customer_id" = c."id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "customers" SET "segment" = 'narx' WHERE "segment" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "segment" SET DEFAULT 'narx'`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ALTER COLUMN "segment" SET NOT NULL`,
    );
  }
}
