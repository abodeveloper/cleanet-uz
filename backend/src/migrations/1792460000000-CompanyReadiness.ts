import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxonaning ishga tayyorligi (`common/settings/company-readiness.ts`).
 *
 * 1. Ish haqi rejasi «sozlangan»mi — aniq belgi. Ilgari reja bo'lmasa tizim
 * indamay nol stavka qo'yardi va «sozlanmagan» bilan «ataylab 0» ni
 * ajratib bo'lmasdi: xodim kunlab ishlab, haqi 0 bo'lib qolardi (ish
 * tarifi ish tugaganda muzlatiladi — keyin tuzatib bo'lmaydi).
 *
 * Mavjud rejalar «sozlangan» deb belgilanadi: korxonalar shu rejalar
 * bilan allaqachon ishlab kelgan, deploy ertasiga ishi to'xtamasin.
 *
 * 2. `money_places.opening_confirmed_at` — boshlang'ich pul kiritilgani,
 * 0 so'm bo'lsa ham (`opening_at` 0 da bo'sh qoladi). Allaqachon
 * kiritilganlar belgilanadi.
 */
export class CompanyReadiness1792460000000 implements MigrationInterface {
  name = 'CompanyReadiness1792460000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE compensation_plans
        ADD COLUMN IF NOT EXISTS configured_at timestamptz NULL
    `);
    await queryRunner.query(`
      UPDATE compensation_plans
         SET configured_at = COALESCE(updated_at, created_at, now())
       WHERE configured_at IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE money_places
        ADD COLUMN IF NOT EXISTS opening_confirmed_at timestamptz NULL
    `);
    await queryRunner.query(`
      UPDATE money_places
         SET opening_confirmed_at = opening_at
       WHERE opening_confirmed_at IS NULL AND opening_at IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE money_places DROP COLUMN IF EXISTS opening_confirmed_at`,
    );
    await queryRunner.query(
      `ALTER TABLE compensation_plans DROP COLUMN IF EXISTS configured_at`,
    );
  }
}
