import type { EntityManager } from 'typeorm';

export type CustomerLinks = {
  /** Botga ulangan Telegram; nomi (username) bo'lmasligi mumkin. */
  telegram: { username: string | null } | null;
  /** Shu odam yozgan Instagram hisoblari. */
  instagram: string[];
  /** Brauzerdagi ilovaga oxirgi kirish; Telegram ichidagi kirish yozilmaydi. */
  appSeenAt: string | null;
};

/**
 * Odamning ulangan hisoblari — mijoz sahifasi va mijozning o'z ilovasi BITTA
 * manbadan (egasi, 2026-12-25: «mijozning mini appi bilan mos emas»).
 * «Shu odammi?» tasdiqlanmagan murojaatdagi Instagram qo'shilmaydi: u boshqa
 * odamniki bo'lishi mumkin.
 */
export async function customerLinks(
  m: EntityManager,
  companyId: string,
  customerId: string,
): Promise<CustomerLinks> {
  const [row]: {
    chat: string | null;
    username: string | null;
    instagram: string[] | null;
    seen: Date | null;
  }[] = await m.query(
    `SELECT c.telegram_chat_id AS chat, c.telegram_username AS username,
            (SELECT array_agg(DISTINCT r.instagram_username)
               FROM customer_order_requests r
              WHERE r.company_id = c.company_id AND r.customer_id = c.id
                AND r.instagram_username IS NOT NULL
                AND NOT COALESCE(r.customer_match_check, false)) AS instagram,
            (SELECT MAX(s.last_seen_at) FROM customer_app_sessions s
              WHERE s.company_id = c.company_id AND s.customer_id = c.id) AS seen
       FROM customers c WHERE c.company_id = $1 AND c.id = $2`,
    [companyId, customerId],
  );
  return {
    telegram: row?.chat ? { username: row.username ?? null } : null,
    instagram: row?.instagram ?? [],
    appSeenAt: row?.seen ? new Date(row.seen).toISOString() : null,
  };
}
