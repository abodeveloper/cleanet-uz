import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Haydovchining «Yetib keldim» tugmasi — joydan aniqlangan tashrifdan
 * ALOHIDA ustunlarda: yakuniy hisob GPS tashrifini qayta yozadi, tugma
 * esa haydovchining o'z bayonoti va u o'chib ketmasligi kerak. Masofa —
 * bosilgan paytdagi joydan tasdiqlangan mijoz nuqtasigacha (dalil).
 */
export class OrderVisitButton1792960000000 implements MigrationInterface {
  name = 'OrderVisitButton1792960000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_visits"
        ADD COLUMN IF NOT EXISTS "button_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "button_distance_m" real NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_visits"
        DROP COLUMN IF EXISTS "button_distance_m",
        DROP COLUMN IF EXISTS "button_at"
    `);
  }
}
