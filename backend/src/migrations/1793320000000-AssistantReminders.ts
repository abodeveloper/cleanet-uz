import type { MigrationInterface, QueryRunner } from 'typeorm';

/** AI yordamchi orqali qo'yilgan shaxsiy eslatmalar. */
export class AssistantReminders1793320000000 implements MigrationInterface {
  name = 'AssistantReminders1793320000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "assistant_reminders" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "text" varchar(300) NOT NULL,
        "order_id" uuid,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "sent_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_assistant_reminders" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assistant_reminders_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_reminders_due" ON "assistant_reminders" ("sent_at", "due_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_reminders"`);
  }
}
