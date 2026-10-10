import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qayta yuvish limiti — OYGA emas, ISHGA bog'lanadi: «xodimning oxirgi N
 * ta ishida K tagacha qaytish bepul» (N va K korxona sozlaydi).
 *
 * - `rewash_rule_versions.window_size` — oyna (N), odatiy 100.
 * - `order_item_work_logs.rewash_window_ordinal` — qaytish paytida oynada
 *   nechanchi edi (MUHR: oyna keyingi ish bilan siljiydi).
 * - Tegilmagan odatiy qoida (o'chiq, 0 so'm, «3 tasi bepul») — «2 tasi
 *   bepul» ga (yangi odatiy: 100 ta ishda 2 ta).
 * - Limitli qoidasi YONIQ korxonada amaldagi qoidaning nusxasi HOZIRDAN
 *   yangi versiya bo'lib yoziladi: limit sanog'i qoida kuchga kirgan
 *   paytdan boshlanadi, ya'ni oylik limit davridagi qaytishlar yangi
 *   oynada xodimga qarshi sanalmaydi (xodim bilmagan og'irroq shart
 *   bilan jazolanmasin). «Bir martalik» (oyda N ta bo'lsa bir marta)
 *   «Limit + jarima» ga o'tadi: birinchi N−1 tasi bepul.
 */
export class RewashWorkWindow1792590000000 implements MigrationInterface {
  name = 'RewashWorkWindow1792590000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "rewash_rule_versions" ADD COLUMN IF NOT EXISTS "window_size" integer NOT NULL DEFAULT 100`,
    );
    await queryRunner.query(
      `ALTER TABLE "rewash_rule_versions" ALTER COLUMN "free_quota" SET DEFAULT 2`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" ADD COLUMN IF NOT EXISTS "rewash_window_ordinal" integer`,
    );

    // Tegilmagan odatiy qoida — yangi odatiy limit.
    await queryRunner.query(`
      UPDATE "rewash_rule_versions"
         SET "free_quota" = 2
       WHERE "enabled" = false AND "amount" = 0
         AND "mode" = 'free_quota' AND "free_quota" = 3`);

    // Kutilayotgan «Bir martalik» o'zgarish — limitga.
    await queryRunner.query(`
      UPDATE "rewash_rule_versions"
         SET "mode" = 'free_quota', "free_quota" = GREATEST("free_quota", 1) - 1
       WHERE "mode" = 'flat_if_any' AND "cancelled_at" IS NULL
         AND "effective_from" > now()`);

    // Yoniq limitli qoida — hozirdan yangi versiya (yangi sanoq).
    await queryRunner.query(`
      INSERT INTO "rewash_rule_versions"
        ("company_id", "effective_from", "enabled", "mode", "amount", "free_quota",
         "window_size", "internal_washer_percent", "client_washer_percent")
      SELECT cur."company_id", now(), true, 'free_quota', cur."amount",
             CASE WHEN cur."mode" = 'flat_if_any'
                  THEN GREATEST(cur."free_quota", 1) - 1
                  ELSE cur."free_quota" END,
             100, cur."internal_washer_percent", cur."client_washer_percent"
        FROM (
          SELECT DISTINCT ON (v."company_id") v.*
            FROM "rewash_rule_versions" v
           WHERE v."cancelled_at" IS NULL AND v."effective_from" <= now()
           ORDER BY v."company_id", v."effective_from" DESC, v."created_at" DESC
        ) cur
       WHERE cur."enabled" = true
         AND cur."mode" IN ('free_quota', 'flat_if_any')`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" DROP COLUMN IF EXISTS "rewash_window_ordinal"`,
    );
    await queryRunner.query(
      `ALTER TABLE "rewash_rule_versions" ALTER COLUMN "free_quota" SET DEFAULT 3`,
    );
    await queryRunner.query(
      `ALTER TABLE "rewash_rule_versions" DROP COLUMN IF EXISTS "window_size"`,
    );
  }
}
