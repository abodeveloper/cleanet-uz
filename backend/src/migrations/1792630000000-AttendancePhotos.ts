import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomat belgilangan paytdagi surat (telefon yoki korxonadagi qurilma)
 * va davomat TARIXI (`attendance_events`): har belgilash va har qo'lda
 * tuzatish — kim, nimani, nimadan nimaga.
 *
 * Rasm bazada turadi (`/uploads` ochiq beriladi) va 90 kundan keyin
 * o'chiriladi. `attendance_challenges.photo` — qurilma xodimni tanigan
 * kadr: «Ha, bu men» bosilguncha chiptada turadi, keyin shu jadvalga
 * ko'chadi; tasdiqlanmagan chipta bir sutkada tozalanadi.
 */
export class AttendancePhotos1792630000000 implements MigrationInterface {
  name = 'AttendancePhotos1792630000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "attendance_photos" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "record_id" uuid NULL REFERENCES "attendance_records"("id") ON DELETE SET NULL,
        "side" varchar(3) NOT NULL,
        "photo" bytea NOT NULL,
        CONSTRAINT "PK_attendance_photos" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_photos_record" ON "attendance_photos" ("record_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_photos_created" ON "attendance_photos" ("created_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_challenges" ADD COLUMN IF NOT EXISTS "photo" bytea NULL`,
    );

    // Tarix — faqat qo'shiladi. Yozuvga FK yo'q: yozuv o'chirilsa ham qoladi.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "attendance_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "work_date" date NOT NULL,
        "record_id" uuid NULL,
        "type" varchar(24) NOT NULL,
        "actor_id" uuid NULL,
        "actor_name" varchar(255) NULL,
        "source" varchar(12) NULL,
        "before" jsonb NULL,
        "after" jsonb NULL,
        "note" text NULL,
        "photo_id" uuid NULL,
        CONSTRAINT "PK_attendance_events" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_events_user_day" ON "attendance_events" ("user_id", "work_date", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_events_company" ON "attendance_events" ("company_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "attendance_events"`);
    await queryRunner.query(
      `ALTER TABLE "attendance_challenges" DROP COLUMN IF EXISTS "photo"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "attendance_photos"`);
  }
}
