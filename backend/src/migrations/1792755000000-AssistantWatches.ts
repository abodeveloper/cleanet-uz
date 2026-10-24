import type { MigrationInterface, QueryRunner } from 'typeorm';

/** AI yordamchi orqali so'ralgan buyurtma kuzatuvlari. */
export class AssistantWatches1792755000000 implements MigrationInterface {
  name = 'AssistantWatches1792755000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "assistant_watches" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "kind" varchar(16) NOT NULL,
        "status_snapshot" varchar(32) NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "resolved_at" TIMESTAMP WITH TIME ZONE,
        "outcome" varchar(16),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_assistant_watches" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assistant_watches_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_watches_open" ON "assistant_watches" ("resolved_at", "due_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_watches"`);
  }
}
