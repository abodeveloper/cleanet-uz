import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodimning ISH DAVRLARI — alohida jadval (`employment_periods`).
 *
 * Ilgari bitta davr bor edi: `users.created_at` → `users.terminated_at`.
 * Ikki xato berardi:
 *  - qayta faollashtirishda `terminated_at` tozalanar va oradagi kunlar
 *    ORQAGA qarab to'lanardi (mavsumiy xodim yozni ham «ishlagan» bo'lardi);
 *  - boshlanish `created_at` ga qotgan edi — tizimga kechroq kiritilgan
 *    xodimning ishga kirgan kunini qo'yib bo'lmasdi.
 *
 * Har xodimga BITTA davr yaratiladi: `created_at` kuni (Toshkent) dan
 * `terminated_at` kunigacha. Keyin `terminated_at` tashlanadi — ikki
 * manba bo'lsa ular ajralib ketardi.
 */
export class EmploymentPeriods1792150000000 implements MigrationInterface {
  name = 'EmploymentPeriods1792150000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "employment_periods" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "worker_id" uuid NOT NULL,
        "started_on" date NOT NULL,
        "ended_on" date,
        "end_reason" text,
        "ended_by_id" uuid,
        CONSTRAINT "PK_employment_periods" PRIMARY KEY ("id"),
        CONSTRAINT "FK_employment_periods_worker" FOREIGN KEY ("worker_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_employment_periods_ended_by" FOREIGN KEY ("ended_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_employment_periods_range"
          CHECK ("ended_on" IS NULL OR "ended_on" >= "started_on")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_employment_periods_worker_start"
        ON "employment_periods" ("company_id", "worker_id", "started_on")
    `);

    const hasTerminated = await queryRunner.hasColumn('users', 'terminated_at');
    await queryRunner.query(`
      INSERT INTO "employment_periods"
        ("company_id", "worker_id", "started_on", "ended_on")
      SELECT u."company_id",
             u."id",
             (u."created_at" AT TIME ZONE 'Asia/Tashkent')::date,
             ${
               // Faqat BLOKLANGAN xodim ketgan deb o'qiladi. Faol xodimda
               // `terminated_at` to'lgan bo'lishi mumkin (eski yozuv) —
               // unga ishonilsa faol xodimning oyligi jimgina kesilardi.
               hasTerminated
                 ? `CASE WHEN u."is_active" THEN NULL ELSE GREATEST(
                      (COALESCE(u."terminated_at", u."updated_at") AT TIME ZONE 'Asia/Tashkent')::date,
                      (u."created_at" AT TIME ZONE 'Asia/Tashkent')::date
                    ) END`
                 : `CASE WHEN u."is_active" THEN NULL ELSE GREATEST(
                      (u."updated_at" AT TIME ZONE 'Asia/Tashkent')::date,
                      (u."created_at" AT TIME ZONE 'Asia/Tashkent')::date
                    ) END`
             }
        FROM "users" u
       WHERE u."role" <> 'super_admin'
         AND NOT EXISTS (
           SELECT 1 FROM "employment_periods" p WHERE p."worker_id" = u."id"
         )
    `);
    if (hasTerminated) {
      await queryRunner.query(
        `ALTER TABLE "users" DROP COLUMN "terminated_at"`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "terminated_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`
      UPDATE "users" u
         SET "terminated_at" = last."ended_on"::timestamp AT TIME ZONE 'Asia/Tashkent'
        FROM (
          SELECT DISTINCT ON ("worker_id") "worker_id", "ended_on"
            FROM "employment_periods"
           ORDER BY "worker_id", "started_on" DESC
        ) last
       WHERE last."worker_id" = u."id" AND last."ended_on" IS NOT NULL
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "employment_periods"`);
  }
}
