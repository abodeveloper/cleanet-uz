import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Takrorlanadigan eslatma («har dushanba»), hamkasbga eslatma va buyurtma
 * aytilgan bosqichga yetganda xabar («№ 12 tayyor bo'lganda ayt»).
 */
export class ReminderRepeatAndReach1799500000000 implements MigrationInterface {
  name = 'ReminderRepeatAndReach1799500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "assistant_reminders"
        ADD COLUMN IF NOT EXISTS "repeat" varchar(12),
        ADD COLUMN IF NOT EXISTS "repeat_day" smallint,
        ADD COLUMN IF NOT EXISTS "created_by_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "assistant_watches" ADD COLUMN IF NOT EXISTS "target_status" varchar(32)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // «Yetganda» kuzatuvi eski kodda noma'lum tur — yopiladi, ustun o'chadi.
    await queryRunner.query(
      `UPDATE "assistant_watches" SET resolved_at = now(), outcome = 'cancelled'
        WHERE resolved_at IS NULL AND kind = 'reaches'`,
    );
    await queryRunner.query(
      `ALTER TABLE "assistant_watches" DROP COLUMN IF EXISTS "target_status"`,
    );
    await queryRunner.query(`
      ALTER TABLE "assistant_reminders"
        DROP COLUMN IF EXISTS "created_by_id",
        DROP COLUMN IF EXISTS "repeat_day",
        DROP COLUMN IF EXISTS "repeat"`);
  }
}
