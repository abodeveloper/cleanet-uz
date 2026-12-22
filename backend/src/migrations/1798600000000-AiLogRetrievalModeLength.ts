import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Qidiruv rejimi» ga vaqt o'tib belgilar qo'shildi
 * (`semantic+tools+pfail+ui:…`), 20 belgi esa oxirini qirqardi — aynan
 * reja xatosi (`pfail`) va vizual blok (`ui:`) jurnalda ko'rinmasdi.
 */
export class AiLogRetrievalModeLength1798600000000 implements MigrationInterface {
  name = 'AiLogRetrievalModeLength1798600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ALTER COLUMN "retrieval_mode" TYPE varchar(80)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ALTER COLUMN "retrieval_mode" TYPE varchar(20) USING left("retrieval_mode", 20)`,
    );
  }
}
