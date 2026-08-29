import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Obuna modelini uch mustaqil tushunchaga ajratish.
 *
 * Ilgari `subscription_expires_at` bir vaqtning o'zida uch savolga javob
 * berardi va shuning uchun ma'lumot yo'qotardi:
 * - cheksiz qilinsa sana O'CHIRILARDI → keyin «qayergacha to'lagan» ma'lum emas;
 * - to'xtatilganda soat ishlashda davom etardi → korxona to'lagan kunini yo'qotardi.
 *
 * Endi: `expires_at` — har doim «to'lov qayergacha», `is_unlimited` — rejim,
 * `suspended_at` — soat qachon muzlagani.
 */
export class SubscriptionUnlimitedAndPause1787300000000
  implements MigrationInterface
{
  name = 'SubscriptionUnlimitedAndPause1787300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "is_unlimited" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "suspended_at" TIMESTAMP WITH TIME ZONE
    `);

    // Eski mantiqda `expires_at IS NULL` = cheksiz edi. Xatti-harakat
    // o'zgarmasligi uchun ularni aniq cheksiz deb belgilaymiz.
    await queryRunner.query(`
      UPDATE "companies"
      SET "is_unlimited" = true
      WHERE "subscription_expires_at" IS NULL
    `);

    // Allaqachon to'xtatilgan korxonalarda soat qachon muzlaganini bilmaymiz —
    // eng adolatlisi hozirgi paytdan boshlash (o'tgan vaqt uchun kredit yo'q).
    await queryRunner.query(`
      UPDATE "companies"
      SET "suspended_at" = now()
      WHERE "subscription_status" = 'suspended' AND "suspended_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
      DROP COLUMN IF EXISTS "suspended_at",
      DROP COLUMN IF EXISTS "is_unlimited"
    `);
  }
}
