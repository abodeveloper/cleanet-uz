import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sotuv qo'ng'iroqlari «Murojaatlar» ga birlashtirildi (2026-11-19).
 *
 * Ochiq (`pending`) sotuv qo'ng'irog'i («Qo'ng'iroqlar → Reja») —
 * murojaatga ko'chadi: odamda ochiq murojaat bo'lsa unga qayta qo'ng'iroq
 * vaqti yoziladi (bo'sh bo'lsa), aks holda `source = 'call'` bilan yangisi.
 * Sotuv qo'ng'irog'i O'CHIRILMAYDI — `completed` + izoh bilan tarixda
 * qoladi (qo'ng'iroqlar jurnali unga bog'langan). Faqat ochiqlari olinadi,
 * shuning uchun qayta ishga tushirish xavfsiz.
 *
 * Birinchi bog'lanish = sotuv qo'ng'irog'i yaratilgan payt: u operator
 * mijoz bilan gaplashganda yozilardi.
 */
export class SalesFollowUpsToRequests1793400000000 implements MigrationInterface {
  name = 'SalesFollowUpsToRequests1793400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Ochiq murojaati bor odam — vaqtni o'shanga yozamiz.
    await queryRunner.query(`
      UPDATE "customer_order_requests" r SET
        "callback_at" = COALESCE(r."callback_at", f."scheduled_at"),
        "defer_reason" = COALESCE(r."defer_reason", f."reason_category"),
        "handled_by_id" = COALESCE(r."handled_by_id", f."operator_id"),
        "updated_at" = now()
      FROM (
        SELECT DISTINCT ON (customer_id) customer_id, company_id,
               scheduled_at, reason_category, operator_id
          FROM "customer_follow_ups"
         WHERE "kind" = 'sales' AND "status" = 'pending'
         ORDER BY customer_id, scheduled_at ASC
      ) f
      WHERE r."customer_id" = f.customer_id
        AND r."company_id" = f.company_id
        AND r."status" = 'pending'
    `);

    // 2) Qolganlar — yangi murojaat (odam boshiga bitta, eng yaqin vaqt).
    await queryRunner.query(`
      INSERT INTO "customer_order_requests" (
        "company_id", "created_at", "updated_at", "customer_id",
        "customer_name", "customer_phone", "source", "status",
        "new_customer", "services", "preferred_when", "callback_at",
        "defer_reason", "reject_reason", "handled_by_id", "handled_at",
        "first_contact_at", "first_contact_by_id"
      )
      SELECT DISTINCT ON (f.customer_id)
             f.company_id, f.created_at, now(), f.customer_id,
             CASE WHEN c.name_unknown THEN NULL ELSE c.full_name END,
             c.phone_number, 'call', 'pending',
             false, '[]'::jsonb, 'agree', f.scheduled_at,
             f.reason_category, f.notes, f.operator_id, f.created_at,
             f.created_at, f.operator_id
        FROM "customer_follow_ups" f
        JOIN "customers" c ON c.id = f.customer_id
       WHERE f."kind" = 'sales' AND f."status" = 'pending'
         AND NOT EXISTS (
           SELECT 1 FROM "customer_order_requests" r
            WHERE r."customer_id" = f.customer_id
              AND r."company_id" = f.company_id
              AND r."status" = 'pending'
         )
       ORDER BY f.customer_id, f.scheduled_at ASC
    `);

    // 3) Sotuv qo'ng'iroqlari tarixda qoladi.
    await queryRunner.query(`
      UPDATE "customer_follow_ups"
         SET "status" = 'completed',
             "completed_at" = now(),
             "outcome_note" = COALESCE("outcome_note", 'Murojaatlarga ko''chirildi'),
             "updated_at" = now()
       WHERE "kind" = 'sales' AND "status" = 'pending'
    `);
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: ko'chirilgan murojaatlar bilan keyin ishlangan bo'ladi.
  }
}
