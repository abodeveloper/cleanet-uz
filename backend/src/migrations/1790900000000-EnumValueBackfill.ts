import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * MIGRATSIYADA UNUTILGAN enum qiymatlari.
 *
 * Lokal ishlab chiqishda `DB_SYNCHRONIZE=true` — TypeORM enum tipini kodga
 * qarab o'zi to'g'rilaydi, shuning uchun kodga yangi hodisa turi qo'shilib
 * migratsiyaga yozilmasa ham hamma narsa ishlaydi. Migratsiya bilan
 * ko'tarilgan bazada esa (production) o'sha qiymat YO'Q va hodisa
 * yozilishi INSERT bosqichida yiqiladi — ya'ni amal butunlay bajarilmaydi.
 *
 * Quyidagi qiymatlar aynan shu sababdan tushib qolgan edi. Ular allaqachon
 * KODDA bor va yoziladi, shuning uchun qiymat qo'shilishi hech narsani
 * o'zgartirmaydi — faqat yiqilishni oldini oladi.
 *
 * Takrorlanmasligi uchun guard: `migration-enum-sync.spec.ts` — entity'da
 * `enum:` bo'lib ishlatilgan har bir enum qiymati migratsiyalarda borligini
 * tekshiradi.
 */
export class EnumValueBackfill1790900000000 implements MigrationInterface {
  name = 'EnumValueBackfill1790900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const activityTypes = [
      'payment_refunded',
      'priority_changed',
      'order_item_cancelled',
      'order_item_lost',
      'order_item_not_arrived',
      'order_item_extra_arrived',
      'order_item_found',
      'on_site_rewash_requested',
    ];
    for (const value of activityTypes) {
      await queryRunner.query(`
        ALTER TYPE "public"."order_activity_logs_activity_type_enum"
          ADD VALUE IF NOT EXISTS '${value}'
      `);
    }

    // Obuna amallari platforma jurnaliga tushadi (`entity_type`).
    await queryRunner.query(`
      ALTER TYPE "public"."domain_audit_entity_type_enum"
        ADD VALUE IF NOT EXISTS 'subscription'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL'da enum qiymatini olib tashlash xavfli (mavjud qatorlar
    // o'qilmay qoladi) — loyihadagi mavjud amaliyot bo'yicha qoldiriladi.
  }
}
