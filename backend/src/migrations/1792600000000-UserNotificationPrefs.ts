import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kuzatuvchi bildirishnomalari bo'yicha shaxsiy sozlama
 * (`notification-levels.ts`). Bo'sh = rol defaulti, shuning uchun mavjud
 * qatorlarga hech narsa yozilmaydi.
 */
export class UserNotificationPrefs1792600000000 implements MigrationInterface {
  name = 'UserNotificationPrefs1792600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notification_prefs" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "notification_prefs"`,
    );
  }
}
