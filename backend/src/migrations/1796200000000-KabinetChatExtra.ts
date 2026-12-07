import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kabinet AI javobi ostidagi tugmalar (Buyurtma berish, To'lash…) va forma
 * qoralamasi — javob bilan birga saqlanadi (owner 2026-12-08). Ilgari ular
 * faqat javob kelgan paytda ko'rinardi: suhbat qayta ochilsa AI «pastdagi
 * tugmani bosing» degan, tugma esa yo'q edi. Bot va operator xabarlarida null.
 */
export class KabinetChatExtra1796200000000 implements MigrationInterface {
  name = 'KabinetChatExtra1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "telegram_chat_messages" ADD COLUMN IF NOT EXISTS "extra" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "telegram_chat_messages" DROP COLUMN IF EXISTS "extra"`,
    );
  }
}
