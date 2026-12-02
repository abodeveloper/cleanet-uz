import type { EntityManager } from 'typeorm';
import { FAMILY_SWITCH } from './family-rules';

export type FamilyChat = { chatId: string; ownerName: string; muted: boolean };

/**
 * Kartani kuzatadigan odamlarning Telegram chatlari — bildirishnoma nusxasi
 * uchun. Kuzatuvchi = shu korxonada ASOSIY raqami bog'lanishdagi raqam va
 * Telegram'i ulangan mijoz kartasi. Xabarni o'chirgani (`muted`) ham
 * qaytadi — u botda olmaydi, lekin karta «Xabarlar» lentasiga yoziladi.
 *
 * Oddiy funksiya (servis emas): bildirishnoma moduli uni modul aylanasisiz
 * chaqiradi.
 */
export async function familyChatsFor(
  m: EntityManager,
  companyId: string,
  customerId: string,
): Promise<FamilyChat[]> {
  if (!FAMILY_SWITCH.enabled) return [];
  const rows: { chat_id: string; owner_name: string; muted: boolean }[] = await m.query(
    `SELECT DISTINCT c.telegram_chat_id AS chat_id, o.full_name AS owner_name, l.muted
       FROM customer_family_links l
       JOIN customers o ON o.id = l.customer_id
       JOIN customers c
         ON c.company_id = l.company_id
        AND c.telegram_chat_id IS NOT NULL
        AND c.id <> l.customer_id
        AND RIGHT(regexp_replace(COALESCE(c.phone_number, ''), '\\D', '', 'g'), 9) = RIGHT(l.member_phone, 9)
      WHERE l.company_id = $1 AND l.customer_id = $2
        AND l.removed_at IS NULL`,
    [companyId, customerId],
  );
  return rows.map((r) => ({
    chatId: String(r.chat_id),
    ownerName: r.owner_name,
    muted: r.muted === true,
  }));
}
