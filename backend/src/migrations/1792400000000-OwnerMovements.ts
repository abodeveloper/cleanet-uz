import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rahbar korxonadan pul oladi / korxonaga pul kiritadi. Ilgari bunday amal
 * yo'q edi: pul «Rahbar kassasi»da abadiy qolar, yagona yo'l esa foydani
 * noto'g'ri kamaytiradigan «Chiqim» edi. `down()` enum qiymatlarini
 * O'CHIRMAYDI.
 */
export class OwnerMovements1792400000000 implements MigrationInterface {
  name = 'OwnerMovements1792400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_account_enum" ADD VALUE IF NOT EXISTS 'owner_equity'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_entry_type_enum" ADD VALUE IF NOT EXISTS 'owner_draw'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_entry_type_enum" ADD VALUE IF NOT EXISTS 'owner_contribution'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_ref_type_enum" ADD VALUE IF NOT EXISTS 'owner_movement'`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."owner_movement_kind_enum" AS ENUM ('draw', 'contribution');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "owner_movements" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "kind" "public"."owner_movement_kind_enum" NOT NULL,
        "place_id" uuid NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "note" text,
        "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_by_id" uuid,
        "cancelled_at" TIMESTAMP WITH TIME ZONE,
        "cancelled_by_id" uuid,
        "cancel_reason" text,
        CONSTRAINT "PK_owner_movements" PRIMARY KEY ("id"),
        CONSTRAINT "FK_owner_movements_place" FOREIGN KEY ("place_id")
          REFERENCES "money_places"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_owner_movements_created_by" FOREIGN KEY ("created_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_owner_movements_cancelled_by" FOREIGN KEY ("cancelled_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_owner_movements_company_date" ON "owner_movements" ("company_id", "occurred_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "owner_movements"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."owner_movement_kind_enum"`);
  }
}
