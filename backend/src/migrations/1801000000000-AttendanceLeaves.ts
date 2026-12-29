import { MigrationInterface, QueryRunner } from 'typeorm';

/** Oldindan yoziladigan ta'til, kasallik va javob olish — oraliq bilan. */
export class AttendanceLeaves1801000000000 implements MigrationInterface {
  name = 'AttendanceLeaves1801000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "attendance_leaves" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "kind" varchar(16) NOT NULL,
        "from_date" date NOT NULL,
        "to_date" date NOT NULL,
        "paid" boolean,
        "note" text,
        "created_by_id" uuid,
        "cancelled_at" timestamptz,
        "cancelled_by_id" uuid
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_leaves_company_dates" ON "attendance_leaves" ("company_id", "from_date", "to_date")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_leaves_user_from" ON "attendance_leaves" ("user_id", "from_date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "attendance_leaves"`);
  }
}
