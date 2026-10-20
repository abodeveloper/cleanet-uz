import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona portfoliosi — «oldin / keyin» juftliklari (mijoz boti va Mini App).
 */
export class PortfolioItems1792710000000 implements MigrationInterface {
  name = 'PortfolioItems1792710000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "portfolio_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "before_photo" varchar(512) NOT NULL,
        "after_photo" varchar(512) NOT NULL,
        "combined_photo" varchar(512),
        "title" varchar(160),
        "service_id" uuid,
        "published" boolean NOT NULL DEFAULT true,
        "sort_order" int NOT NULL DEFAULT 0,
        "created_by_id" uuid,
        CONSTRAINT "PK_portfolio_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_portfolio_items_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_portfolio_items_service" FOREIGN KEY ("service_id")
          REFERENCES "services"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_portfolio_items_company_sort"
        ON "portfolio_items" ("company_id", "sort_order")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "portfolio_items"`);
  }
}
