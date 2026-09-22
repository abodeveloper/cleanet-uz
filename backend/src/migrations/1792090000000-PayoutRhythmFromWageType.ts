import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * To'lov ritmi endi FAQAT maosh turidan (`resolvePayoutRhythm`): kunlik —
 * istalgan kuni, oylik — oyda bir marta, faqat ish — korxona sozlamasi.
 *
 * Xodimga qo'lda qo'yilgan ritm tozalanadi: oylikchiga «har kuni» kabi
 * ma'nosiz tanlovlar qolmasin. Ustun o'chirilmaydi (enum va eski yozuvlar
 * uchun), faqat o'qilmaydi. `down()` qiymatni tiklay olmaydi — u endi
 * hech narsani o'zgartirmaydi.
 */
export class PayoutRhythmFromWageType1792090000000 implements MigrationInterface {
  name = 'PayoutRhythmFromWageType1792090000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "compensation_plans"
         SET "payout_rhythm" = NULL
       WHERE "payout_rhythm" IS NOT NULL
    `);
  }

  public async down(): Promise<void> {
    // Qaytarib bo'lmaydi va shart ham emas: ustun o'qilmaydi.
  }
}
