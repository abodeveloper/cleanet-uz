import type { MigrationInterface, QueryRunner } from 'typeorm';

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
export const LEGACY_PREFIX = 'Telegram botdan buyurtma so';

export type ParsedLegacyNotes = {
  fulfillmentMode: 'workshop' | 'on_site' | null;
  services: string[];
  preferredWhen: 'today' | 'tomorrow' | 'agree';
  addressText: string | null;
  locationSent: boolean;
  comment: string | null;
};

export function parseLegacyRequestNotes(
  notes: string,
): ParsedLegacyNotes | null {
  if (!notes.startsWith(LEGACY_PREFIX)) return null;
  const out: ParsedLegacyNotes = {
    fulfillmentMode: null,
    services: [],
    preferredWhen: 'agree',
    addressText: null,
    locationSent: false,
    comment: null,
  };
  const parts = notes.split(' · ').slice(1);
  // «Izoh» oxirida turadi va ichida « · » bo'lishi mumkin — qolgan hammasi.
  const izohAt = parts.findIndex((p) => p.startsWith('Izoh: '));
  const fields = izohAt >= 0 ? parts.slice(0, izohAt) : parts;
  if (izohAt >= 0) {
    out.comment =
      parts.slice(izohAt).join(' · ').slice('Izoh: '.length).trim() || null;
  }
  for (const part of fields) {
    const i = part.indexOf(': ');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 2).trim();
    if (key === 'Bajarish') {
      out.fulfillmentMode = value.startsWith('joyida')
        ? 'on_site'
        : value.startsWith('sexda')
          ? 'workshop'
          : null;
    } else if (key === 'Xizmatlar') {
      out.services =
        value === 'mijoz bilmaydi'
          ? []
          : value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
    } else if (key === 'Qulay vaqt') {
      out.preferredWhen =
        value === 'Bugun' ? 'today' : value === 'Ertaga' ? 'tomorrow' : 'agree';
    } else if (key === 'Manzil') {
      if (value === 'lokatsiya yuborilgan') out.locationSent = true;
      else out.addressText = value || null;
    }
  }
  return out;
}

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
