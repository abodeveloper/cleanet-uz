import type { MigrationInterface, QueryRunner } from 'typeorm';

/** AI yordamchi orqali qo'yilgan ko'rsatkich kuzatuvlari. */
export class AssistantMetricWatches1793330000000 implements MigrationInterface {
  name = 'AssistantMetricWatches1793330000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "assistant_metric_watches" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "metric" varchar(30) NOT NULL,
        "direction" varchar(10) NOT NULL,
        "threshold" numeric(16,2) NOT NULL,
        "check_minute" integer,
        "daily" boolean NOT NULL DEFAULT false,
        "starts_on" varchar(10) NOT NULL,
        "ends_on" varchar(10) NOT NULL,
        "last_day" varchar(10),
        "last_value" numeric(16,2),
        "fired_count" integer NOT NULL DEFAULT 0,
        "stopped_at" TIMESTAMP WITH TIME ZONE,
        "stop_reason" varchar(20),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_assistant_metric_watches" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_metric_watches_open" ON "assistant_metric_watches" ("stopped_at", "starts_on")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_metric_watches"`);
  }
}
