import type { MigrationInterface, QueryRunner } from 'typeorm';
// Ajratuvchi ALOHIDA faylda: TypeORM migratsiya faylidagi HAR BIR eksport
// qilingan funksiyani migratsiya klassi deb `new` bilan chaqiradi — shu
// sababli production'da migratsiya ishga tushmay qolgan edi
// (`migration-exports.spec.ts`).
import { LEGACY_PREFIX, parseLegacyRequestNotes } from './legacy-request-notes';

/**
 * `1792670000000` qo'ng'iroqlar navbatidan ko'chirgan eski so'rovlarda
 * hamma ma'lumot BITTA izoh qatorida qolgan edi:
 *   «Telegram botdan buyurtma so‘rovi · Bajarish: sexda yuvish ·
 *    Xizmatlar: Gilam · Qulay vaqt: Bugun · Manzil: … · Izoh: …»
 * Ekranda esa tuzilgan maydonlar bo'sh («Tanlanmagan», «Mijoz bilmaydi»)
 * va ostida aynan o'sha ma'lumot izoh bo'lib turardi — bir-biriga zid
 * (foydalanuvchi ko'rsatgan). Shu yozuvlar maydonlarga ajratiladi;
 * «lokatsiya yuborilgan» bo'lsa mijozning saqlangan nuqtasi olinadi.
 */
export class OrderRequestsLegacyNotes1792680000000 implements MigrationInterface {
  name = 'OrderRequestsLegacyNotes1792680000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows: {
      id: string;
      comment: string;
      customer_lat: string | null;
      customer_lng: string | null;
    }[] = await queryRunner.query(
      `SELECT r."id", r."comment",
              c."location_lat" AS customer_lat, c."location_lng" AS customer_lng
         FROM "customer_order_requests" r
         JOIN "customers" c ON c."id" = r."customer_id"
        WHERE r."comment" LIKE $1`,
      [`${LEGACY_PREFIX}%`],
    );
    for (const row of rows) {
      const parsed = parseLegacyRequestNotes(row.comment);
      if (!parsed) continue;
      const useLocation =
        parsed.locationSent &&
        row.customer_lat != null &&
        row.customer_lng != null;
      await queryRunner.query(
        `UPDATE "customer_order_requests"
            SET "fulfillment_mode" = $2,
                "services" = $3::jsonb,
                "preferred_when" = $4,
                "address_text" = $5,
                "location_lat" = $6,
                "location_lng" = $7,
                "comment" = $8
          WHERE "id" = $1`,
        [
          row.id,
          parsed.fulfillmentMode,
          JSON.stringify(parsed.services.map((name) => ({ id: '', name }))),
          parsed.preferredWhen,
          parsed.addressText,
          useLocation ? row.customer_lat : null,
          useLocation ? row.customer_lng : null,
          parsed.comment,
        ],
      );
    }
  }

  public async down(): Promise<void> {
    // Ma'lumot ajratilgan — qaytarish shart emas (izoh matni tiklanmaydi).
  }
}
