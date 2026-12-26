import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozga javob muddati standart yoqildi: 15 daqiqa (egasi, 2026-12-26).
 * Sozlamalar oynasi har saqlashda HAMMA muddatni yozadi, shuning uchun bazadagi
 * 0 — «o'chirdim» emas, o'sha paytdagi standartning nusxasi. Kalit olib
 * tashlanadi, korxona yangi standartga o'tadi; xohlasa sozlamada 0 qo'yadi.
 */
export class LeadResponseDefaultOn1800300000000 implements MigrationInterface {
  name = 'LeadResponseDefaultOn1800300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "companies"
          SET "timing_rules" = "timing_rules" - 'lead_response_minutes'
        WHERE "timing_rules"->>'lead_response_minutes' = '0'`,
    );
  }

  public async down(): Promise<void> {
    // Qaysi korxonada 0 turgani saqlanmagan — qaytariladigan narsa yo'q.
  }
}
