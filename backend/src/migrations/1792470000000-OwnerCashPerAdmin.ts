import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rahbar kassasi — ODAM bo'yicha. Ilgari korxonada bitta umumiy «Rahbar
 * kassasi» bor edi: ikki rahbarli korxonada ikkala cho'ntakdagi pul bitta
 * raqamga qo'shilar va «qaysi pul kimda?» degan savolga javob bo'lmasdi.
 *
 * Mavjud umumiy kassa korxonaning ENG ESKI faol rahbariga yoziladi — pulni
 * tizim kimniki ekanini bilmaydi, bo'lish esa taxmin bo'lardi. Boshqa
 * rahbarlar o'z kassasini birinchi murojaatda oladi va kerak bo'lsa
 * bir-biriga «Pul topshirish» bilan to'g'rilab oladi. Faol rahbari yo'q
 * korxonada kassa egasiz qoladi (uni har qanday rahbar boshqaradi).
 */
export class OwnerCashPerAdmin1792470000000 implements MigrationInterface {
  name = 'OwnerCashPerAdmin1792470000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE money_places p
         SET user_id = a.id
        FROM (
          SELECT DISTINCT ON (company_id) company_id, id
            FROM users
           WHERE role = 'company_admin' AND is_active
           ORDER BY company_id, created_at ASC
        ) a
       WHERE a.company_id = p.company_id
         AND p.kind = 'owner_cash'
         AND p.user_id IS NULL
         AND p.archived_at IS NULL
         AND p.id = (
           SELECT id FROM money_places
            WHERE company_id = p.company_id
              AND kind = 'owner_cash'
              AND user_id IS NULL
              AND archived_at IS NULL
            ORDER BY created_at ASC
            LIMIT 1
         )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_money_places_owner"
          ON money_places (company_id, user_id)
       WHERE user_id IS NOT NULL AND kind = 'owner_cash' AND archived_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_money_places_owner"`);
    // Egalik qaytarilmaydi: har rahbarning kassasida o'z harakatlari bor.
  }
}
