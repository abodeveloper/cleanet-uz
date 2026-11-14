import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Mijoz boti AI jurnaliga sabab ustuni — rahbar nega javob bo'lmaganini ko'radi. */
export class CustomerBotAiDetail1793300000000 implements MigrationInterface {
  name = 'CustomerBotAiDetail1793300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_bot_ai_messages" ADD COLUMN IF NOT EXISTS "detail" varchar(400)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_bot_ai_messages" DROP COLUMN IF EXISTS "detail"`,
    );
  }
}
