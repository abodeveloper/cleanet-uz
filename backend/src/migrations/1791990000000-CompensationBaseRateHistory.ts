import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Asosiy haq tarifining TARIXI (oklad / kunlik).
 *
 * Ilgari tarif `compensation_plans` da bitta joriy qator edi va amal qilish
 * sanasi yo'q edi — shuning uchun davr O'RTASIDA o'zgartirilgan tarif o'sha
 * davrning BARCHA kunlariga qo'llanardi (ortiqcha yoki kam to'lov).
 *
 * Boshlang'ich to'ldirish: har bir mavjud rejaga BITTA bazaviy qator, joriy
 * qiymatlar bilan va juda erta `effective_from` (1970-01-01). Shunda bugungi
 * xatti-harakat AYNAN saqlanadi — hech bir eski hisob o'zgarmaydi, yangi
 * o'zgarishlar esa sanasi bilan yoziladi.
 *
 * Eski o'zgarishlarni `domain_audit_logs` dagi COMPENSATION_PLAN yozuvlaridan
 * tiklash MUMKIN (ularda before/after snapshot va vaqti bor), lekin bu
 * migratsiya buni ATAYLAB qilmaydi: u yopilgan davrlarning qayta hisobini
 * jimgina o'zgartirib yuborardi. Kerak bo'lsa alohida, ko'rinadigan amal
 * sifatida bajariladi.
 */
export class CompensationBaseRateHistory1791990000000
  implements MigrationInterface
{
  name = 'CompensationBaseRateHistory1791990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "compensation_base_rates" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "worker_id" uuid NOT NULL,
        "wage_type" "public"."compensation_plans_wage_type_enum" NOT NULL DEFAULT 'monthly',
        "base_monthly" numeric(14,2) NOT NULL DEFAULT 0,
        "daily_rate" numeric(14,2) NOT NULL DEFAULT 0,
        "effective_from" date NOT NULL,
        "created_by_id" uuid,
        "note" text,
        CONSTRAINT "PK_compensation_base_rates" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "compensation_base_rates"
        ADD CONSTRAINT "FK_cbr_worker"
        FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "compensation_base_rates"
        ADD CONSTRAINT "FK_cbr_created_by"
        FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cbr_worker_effective"
        ON "compensation_base_rates" ("company_id", "worker_id", "effective_from")
    `);

    // Bazaviy qator — bugungi xatti-harakatni aynan saqlaydi.
    await queryRunner.query(`
      INSERT INTO "compensation_base_rates"
        ("company_id", "worker_id", "wage_type", "base_monthly", "daily_rate", "effective_from")
      SELECT p."company_id", p."worker_id", p."wage_type",
             p."base_monthly", p."daily_rate", DATE '1970-01-01'
      FROM "compensation_plans" p
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "compensation_base_rates"`);
  }
}
