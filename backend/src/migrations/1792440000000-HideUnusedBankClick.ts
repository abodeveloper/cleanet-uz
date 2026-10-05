import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bank va Click — kerak bo'lganda. Ilgari ular har korxonada avtomatik
 * ochilardi va hisob raqami yoki onlayn Click'i yo'q korxonada bo'sh
 * «0 so'm» kartalari chalkashtirardi. Hech qachon ishlatilmagan (daftarda
 * harakati yo'q, boshlang'ich qoldig'i 0) Bank va Click joylari yopiladi
 * (arxivlanadi, o'chirilmaydi). Ishlatilganlari tegilmaydi.
 */
export class HideUnusedBankClick1792440000000 implements MigrationInterface {
  name = 'HideUnusedBankClick1792440000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE money_places p
         SET archived_at = now()
       WHERE p.kind IN ('bank', 'click')
         AND p.archived_at IS NULL
         AND COALESCE(p.opening_balance, 0) = 0
         AND NOT EXISTS (
           SELECT 1 FROM ledger_entries l
            WHERE l.company_id = p.company_id
              AND l.account = CASE WHEN p.kind = 'bank' THEN 'bank'::ledger_account_enum ELSE 'click'::ledger_account_enum END
         )
    `);
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: rahbar Bankni «Bank qo'shish» bilan qayta ochadi.
  }
}
