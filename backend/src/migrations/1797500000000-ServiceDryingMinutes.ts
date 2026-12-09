import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Quritish vaqti buyum turida (`services.drying_minutes`) — korxona bo'yicha
 * bitta `drying_hours` va bo'lim `dryingHours` o'rniga (gilam va ko'rpa bir
 * xil qurimaydi). Bo'limniki bo'lsa u, bo'lmasa korxonaniki ko'chiriladi;
 * joyida yuviladigan xizmatga quritish yo'q.
 */
export class ServiceDryingMinutes1797500000000 implements MigrationInterface {
  name = 'ServiceDryingMinutes1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "drying_minutes" integer`,
    );
    await queryRunner.query(`
      UPDATE "services" s
         SET "drying_minutes" = LEAST(src.h, 72) * 60
        FROM (
          SELECT s2.id,
                 COALESCE(
                   (SELECT (l->>'dryingHours')::int
                      FROM jsonb_array_elements(COALESCE(c.wash_lines, '[]'::jsonb)) l
                     WHERE l->>'id' = s2.wash_line_id::text
                       AND jsonb_typeof(l->'dryingHours') = 'number'
                     LIMIT 1),
                   CASE WHEN (c.timing_rules->>'drying_hours') ~ '^[0-9]+$'
                        THEN (c.timing_rules->>'drying_hours')::int END
                 ) AS h
            FROM "services" s2
            JOIN "companies" c ON c.id = s2.company_id
        ) src
       WHERE s.id = src.id
         AND src.h > 0
         AND s.fulfillment_scope <> 'on_site'
         AND s.drying_minutes IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "drying_minutes"`,
    );
  }
}
