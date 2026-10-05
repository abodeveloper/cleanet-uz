import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kassa — JOY, odam emas. Ilgari har kassirga avtomatik alohida kassa
 * ochilardi va sexdagi bitta qutida bir nechta virtual kassa paydo
 * bo'lardi. Endi kassir qabul qilgan pul «Asosiy kassa»ga tushadi.
 *
 * Avtomatik ochilgan kassalar (egasi bor, NOMI yo'q) birlashtiriladi:
 * - qoldig'i «Asosiy kassa»ga tasdiqlangan o'tkazma bo'lib ko'chadi
 *   (daftarga ikkala qator ham yoziladi — tarix va qayta qurish izchil);
 * - kutilayotgan topshirishlar «Asosiy kassa»ga yo'naltiriladi
 *   (ikki tomoni bir kassaga tushsa — bekor qilinadi);
 * - kassa ARXIVLANADI, o'chirilmaydi: o'tgan yopishlar va tarix unda qoladi.
 *
 * Qo'lda nom bilan ochilgan kassalar (keyinchalik paydo bo'ladi) tegilmaydi.
 */
export class MergeCashierDrawers1792420000000 implements MigrationInterface {
  name = 'MergeCashierDrawers1792420000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_money_places_user"`);
    await queryRunner.query(`
      DO $$
      DECLARE
        d record;
        main_id uuid;
        bal numeric;
        tr_id uuid;
        tx uuid;
      BEGIN
        FOR d IN
          SELECT id, company_id FROM money_places
           WHERE kind = 'cash_drawer' AND user_id IS NOT NULL
             AND name IS NULL AND archived_at IS NULL
        LOOP
          SELECT id INTO main_id FROM money_places
           WHERE company_id = d.company_id AND kind = 'cash_drawer' AND user_id IS NULL
           ORDER BY created_at ASC LIMIT 1;
          IF main_id IS NULL THEN
            INSERT INTO money_places (company_id, kind, user_id, archived_at)
            VALUES (d.company_id, 'cash_drawer', NULL, NULL)
            RETURNING id INTO main_id;
          END IF;

          UPDATE money_transfers SET from_place_id = main_id
           WHERE from_place_id = d.id AND status = 'pending';
          UPDATE money_transfers SET to_place_id = main_id
           WHERE to_place_id = d.id AND status = 'pending';
          UPDATE money_transfers
             SET status = 'cancelled', resolved_at = now(),
                 resolve_note = 'Kassalar birlashtirildi'
           WHERE status = 'pending' AND from_place_id = to_place_id;

          SELECT COALESCE(SUM(debit - credit), 0) INTO bal FROM ledger_entries
           WHERE company_id = d.company_id AND account = 'cash' AND place_id = d.id;

          IF abs(bal) >= 0.005 THEN
            INSERT INTO money_transfers
              (company_id, from_place_id, to_place_id, amount, status, note, resolved_at)
            VALUES (
              d.company_id,
              CASE WHEN bal > 0 THEN d.id ELSE main_id END,
              CASE WHEN bal > 0 THEN main_id ELSE d.id END,
              abs(bal), 'confirmed', 'Kassalar birlashtirildi', now()
            )
            RETURNING id INTO tr_id;
            tx := uuid_generate_v4();
            INSERT INTO ledger_entries
              (company_id, transaction_id, account, place_id, debit, credit,
               entry_type, ref_type, ref_id, occurred_at, note)
            VALUES
              (d.company_id, tx, 'cash',
               CASE WHEN bal > 0 THEN main_id ELSE d.id END, abs(bal), 0,
               'transfer', 'money_transfer', tr_id, now(), 'Kassalar birlashtirildi'),
              (d.company_id, tx, 'cash',
               CASE WHEN bal > 0 THEN d.id ELSE main_id END, 0, abs(bal),
               'transfer', 'money_transfer', tr_id, now(), 'Kassalar birlashtirildi');
          END IF;

          UPDATE money_places SET archived_at = now() WHERE id = d.id;
        END LOOP;
      END $$;
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_money_places_user" ON "money_places" ("company_id", "user_id") WHERE "user_id" IS NOT NULL AND "kind" = 'cash_drawer' AND "archived_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Birlashtirish qaytarilmaydi (pul harakati daftarda qoladi) — faqat indeks.
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_money_places_user"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_money_places_user" ON "money_places" ("company_id", "user_id") WHERE "user_id" IS NOT NULL AND "kind" = 'cash_drawer'`,
    );
  }
}
