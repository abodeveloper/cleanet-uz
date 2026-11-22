import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Ishlarimiz» dagi ish tavsifi — Mini App'da nom ostida 1–2 jumla
 * (rahbar yozadi; bo'sh bo'lsa faqat nom ko'rinadi).
 */
export class PortfolioDescription1793620000000 implements MigrationInterface {
  name = 'PortfolioDescription1793620000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "portfolio_items" ADD COLUMN IF NOT EXISTS "description" varchar(300)`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "portfolio_items" DROP COLUMN IF EXISTS "description"`);
  }
}
