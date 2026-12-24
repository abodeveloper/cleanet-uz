import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozlarga maqolalar: jadval, ko'rishlar, murojaat qaysi maqoladan kelgani va
 * botga yuborish (`announcements.article_id` — e'lon navbati ishlatiladi).
 */
export class Articles1798800000000 implements MigrationInterface {
  name = 'Articles1798800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "articles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "title" varchar(120) NOT NULL,
        "summary" varchar(300) NOT NULL DEFAULT '',
        "photo" varchar(512),
        "sections" jsonb NOT NULL DEFAULT '[]',
        "service_id" uuid,
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "published_at" timestamptz,
        "created_by_id" uuid,
        CONSTRAINT "PK_articles" PRIMARY KEY ("id"),
        CONSTRAINT "FK_articles_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_articles_service" FOREIGN KEY ("service_id")
          REFERENCES "services"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_articles_company_status" ON "articles" ("company_id", "status")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "article_views" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "article_id" uuid NOT NULL,
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "viewed_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_article_views" PRIMARY KEY ("id"),
        CONSTRAINT "FK_article_views_article" FOREIGN KEY ("article_id")
          REFERENCES "articles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_article_views_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_article_views_customer"
        ON "article_views" ("article_id", "customer_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        ADD COLUMN IF NOT EXISTS "article_id" uuid,
        ADD COLUMN IF NOT EXISTS "article_title" varchar(120)
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "customer_order_requests"
          ADD CONSTRAINT "FK_customer_order_requests_article"
          FOREIGN KEY ("article_id") REFERENCES "articles"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_customer_order_requests_article"
        ON "customer_order_requests" ("article_id") WHERE "article_id" IS NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "article_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "announcements"
          ADD CONSTRAINT "FK_announcements_article"
          FOREIGN KEY ("article_id") REFERENCES "articles"("id") ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_announcements_article"
        ON "announcements" ("article_id") WHERE "article_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "announcements" WHERE "article_id" IS NOT NULL`);
    await queryRunner.query(`
      ALTER TABLE "announcements"
        DROP CONSTRAINT IF EXISTS "FK_announcements_article",
        DROP COLUMN IF EXISTS "article_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        DROP CONSTRAINT IF EXISTS "FK_customer_order_requests_article",
        DROP COLUMN IF EXISTS "article_title",
        DROP COLUMN IF EXISTS "article_id"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "article_views"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "articles"`);
  }
}
