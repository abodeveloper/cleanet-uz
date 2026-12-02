import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SMS jo'natma qaysi aksiya haqida (`promoCodeInText` — matndagi kod):
 * «Aksiyalar» natijasida «SMS'dan keyin» va jo'natma sahifasidagi «N kishi
 * kod bilan buyurtma berdi» shu bog'lanishdan. Aksiya o'chirilmaydi (faqat
 * to'xtatiladi), lekin bo'lsa ham jo'natma tarixda qoladi — `SET NULL`.
 */
export class PromoSmsCampaignPromotion1793980000000 implements MigrationInterface {
  name = 'PromoSmsCampaignPromotion1793980000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "promo_sms_campaigns" ADD COLUMN IF NOT EXISTS "promotion_id" uuid
        REFERENCES "promotions"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promo_sms_campaigns_promotion" ON "promo_sms_campaigns" ("promotion_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_promo_sms_campaigns_promotion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_sms_campaigns" DROP COLUMN IF EXISTS "promotion_id"`,
    );
  }
}
