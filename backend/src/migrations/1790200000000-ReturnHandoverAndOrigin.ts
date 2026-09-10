import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * QAYTARISHDA IKKI TOMONLAMA TASDIQ + BUYUM QAYERDAN CHIQQANI.
 *
 * 1. `return_handed_at` / `return_handed_by_id`
 *
 *    Sexdan CHIQISHDA ikki tomon tasdiqlaydi (`workshop_dispatch_staff_at` +
 *    `workshop_dispatch_driver_at`), QAYTISHDA esa bunday juftlik yo'q edi:
 *    haydovchi «qaytardim» bosishi bilan buyurtma undan uzilib, sex qabul
 *    navbatiga tushardi. Gilam esa hali mashinada — tizimda hech kimda
 *    bo'lmay qolardi. Endi haydovchi biriktirilgan qoladi va faqat qabul
 *    qiluvchi tasdiqlaganda uziladi.
 *
 * 2. `previous_warehouse_location`
 *
 *    Buyum qaytganda «qayerdan chiqqan edi?» degan savolga javob kerak:
 *    ombordan chiqqan bo'lsa omborga qaytadi, qadoqlashdan chiqqan bo'lsa
 *    javoniga. Ombor joyi sexdan berilganda tozalanadi (u yerda buyum
 *    yo'q), shuning uchun oxirgi joy alohida ustunda ESLAB QOLINADI —
 *    qaytganda o'sha joy taklif qilinadi («oldingi joyga / yangi joyga»).
 *    Qabul tasdiqlangach xotira tozalanadi: u faqat BIR qadamga kerak.
 */
export class ReturnHandoverAndOrigin1790200000000
  implements MigrationInterface
{
  name = 'ReturnHandoverAndOrigin1790200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "return_handed_at" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "return_handed_by_id" uuid,
        ADD COLUMN IF NOT EXISTS "previous_warehouse_location" character varying(50)
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "orders"
          ADD CONSTRAINT "FK_orders_return_handed_by_id"
          FOREIGN KEY ("return_handed_by_id") REFERENCES "users"("id")
          ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);

    // Ikkala topshirishning BEKOR QILINISHI — jurnalga yoziladigan yangi
    // hodisalar. Enum qiymati qo'shilmasa yozuv INSERT bosqichida yiqiladi.
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'pickup_handover_undone'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'return_handover_undone'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP CONSTRAINT IF EXISTS "FK_orders_return_handed_by_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "return_handed_at",
        DROP COLUMN IF EXISTS "return_handed_by_id",
        DROP COLUMN IF EXISTS "previous_warehouse_location"
    `);
  }
}
