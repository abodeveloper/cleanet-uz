import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtma ochilgan PAYTDAGI mijoz manbasi (`customers.source` nusxasi).
 *
 * Mijoz kartasidagi manba keyin tahrirlanadi — busiz «qaysi kanal qancha
 * buyurtma berdi?» degan savolga tarix bilan javob berib bo'lmasdi. Eski
 * buyurtmalar mijozning HOZIRGI manbasi bilan to'ldiriladi: undan yaxshi
 * ma'lumot yo'q.
 */
export class OrderCustomerSource1793380000000 implements MigrationInterface {
  name = 'OrderCustomerSource1793380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_source" character varying(16)`,
    );
    await queryRunner.query(
      `UPDATE "orders" o SET "customer_source" = c."source"::text
         FROM "customers" c
        WHERE c."id" = o."customer_id" AND o."customer_source" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "customer_source"`,
    );
  }
}
