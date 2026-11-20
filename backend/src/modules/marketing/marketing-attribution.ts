import type { EntityManager } from 'typeorm';
import { CustomerSource } from '../../common/enums';
import type { MarketingChannel } from '../../entities/marketing-campaign.entity';
import { phoneMatchKey } from '../telephony/phone-match.util';

/**
 * Reklama → murojaat bog'lanishi. Oddiy funksiyalar (Nest servisi emas):
 * bot, javobsiz qo'ng'iroq va operator qo'ng'irog'i ularni modul
 * aylanasisiz chaqiradi.
 */

/** Bot havolasidagi belgi: `/start c_<code>`. */
export const CAMPAIGN_START_PREFIX = 'c_';
/** Havola bosilgandan keyin shuncha kun ichidagi murojaat — o'sha reklamaniki. */
export const CAMPAIGN_ATTRIBUTION_DAYS = 30;
/** Reklama raqamiga qo'ng'iroqdan keyin operator shuncha soat ichida yozsa. */
export const CAMPAIGN_CALL_HOURS = 3;

export type AttributedCampaign = {
  id: string;
  name: string;
  channel: MarketingChannel;
};

/** `/start c_insta_nov` → `insta_nov` (boshqa belgi — null). */
export function campaignCodeFromStart(text: string): string | null {
  const payload = text.trim().split(/\s+/)[1] ?? '';
  if (!payload.startsWith(CAMPAIGN_START_PREFIX)) return null;
  const code = payload.slice(CAMPAIGN_START_PREFIX.length).toLowerCase();
  return /^[a-z0-9_]{1,24}$/.test(code) ? code : null;
}

/** Reklama kanali → odam manbasi (mijoz kartasidagi «Qayerdan topildi»). */
export function sourceForChannel(channel: MarketingChannel): CustomerSource {
  if (channel === 'instagram') return CustomerSource.INSTAGRAM;
  if (channel === 'telegram') return CustomerSource.TELEGRAM;
  return CustomerSource.MANUAL;
}

const toCampaign = (r: {
  id: string;
  name: string;
  channel: MarketingChannel;
}): AttributedCampaign => ({ id: r.id, name: r.name, channel: r.channel });

/** Havola bosildi — kirish yoziladi (qayta bosilsa `last_at` yangilanadi). */
export async function recordCampaignVisit(
  manager: EntityManager,
  companyId: string,
  code: string,
  chatId: string,
): Promise<AttributedCampaign | null> {
  const rows: { id: string; name: string; channel: MarketingChannel }[] =
    await manager.query(
      `SELECT id, name, channel FROM marketing_campaigns
        WHERE company_id = $1 AND code = $2 LIMIT 1`,
      [companyId, code],
    );
  const campaign = rows[0];
  if (!campaign) return null;
  await manager.query(
    `INSERT INTO marketing_visits (company_id, campaign_id, chat_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (campaign_id, chat_id) DO UPDATE SET last_at = now()`,
    [companyId, campaign.id, chatId],
  );
  return toCampaign(campaign);
}

/** Chatning eng oxirgi bosgan reklamasi (`CAMPAIGN_ATTRIBUTION_DAYS` ichida). */
export async function campaignForChat(
  manager: EntityManager,
  companyId: string,
  chatId: string | null | undefined,
): Promise<AttributedCampaign | null> {
  if (!chatId) return null;
  const rows: { id: string; name: string; channel: MarketingChannel }[] =
    await manager.query(
      `SELECT c.id, c.name, c.channel
         FROM marketing_visits v
         JOIN marketing_campaigns c ON c.id = v.campaign_id
        WHERE v.company_id = $1 AND v.chat_id = $2
          AND v.last_at >= now() - make_interval(days => $3)
        ORDER BY v.last_at DESC
        LIMIT 1`,
      [companyId, chatId, CAMPAIGN_ATTRIBUTION_DAYS],
    );
  return rows[0] ? toCampaign(rows[0]) : null;
}

/** Qo'ng'iroq qilingan raqam reklama raqamimi (Zadarma `callee_number`). */
export async function campaignForCalledNumber(
  manager: EntityManager,
  companyId: string,
  calledNumber: string | null | undefined,
): Promise<AttributedCampaign | null> {
  const key = phoneMatchKey(calledNumber);
  if (!key) return null;
  const rows: { id: string; name: string; channel: MarketingChannel }[] =
    await manager.query(
      `SELECT id, name, channel FROM marketing_campaigns
        WHERE company_id = $1 AND phone_number IS NOT NULL
          AND RIGHT(regexp_replace(phone_number, '\\D', '', 'g'), 9) = $2
        ORDER BY archived_at NULLS FIRST, created_at DESC
        LIMIT 1`,
      [companyId, key],
    );
  return rows[0] ? toCampaign(rows[0]) : null;
}

/**
 * Instagram «Xabar yozish» reklamasidan kelgan Direct (`message.referral`):
 * reklama ID si reklamaning `meta_ad_ids` ida bo'lsa — o'sha reklama;
 * reklamaga `ref` sifatida reklama belgisi (`c_<code>` yoki `<code>`)
 * qo'yilgan bo'lsa ham. Topilmasa — taxmin yo'q (rahbar keyin bog'laydi).
 */
export async function campaignForAd(
  manager: EntityManager,
  companyId: string,
  adId: string | null,
  ref: string | null,
): Promise<AttributedCampaign | null> {
  // `ref` — `c_<code>` (bot havolasi bilan bir xil) yoki shunchaki `<code>`.
  const raw = ref?.trim().toLowerCase() ?? '';
  const bare = raw.startsWith(CAMPAIGN_START_PREFIX)
    ? raw.slice(CAMPAIGN_START_PREFIX.length)
    : raw;
  const code = /^[a-z0-9_]{1,24}$/.test(bare) ? bare : null;
  if (!adId && !code) return null;
  const rows: { id: string; name: string; channel: MarketingChannel }[] =
    await manager.query(
      `SELECT id, name, channel FROM marketing_campaigns
        WHERE company_id = $1
          AND (($2::text IS NOT NULL AND $2 = ANY(meta_ad_ids))
            OR ($3::text IS NOT NULL AND code = $3))
        ORDER BY archived_at NULLS FIRST, created_at DESC
        LIMIT 1`,
      [companyId, adId, code],
    );
  return rows[0] ? toCampaign(rows[0]) : null;
}

/**
 * Operator qo'ng'iroq natijasini yozdi — shu odam yaqinda (`CAMPAIGN_CALL_HOURS`)
 * reklama raqamiga qo'ng'iroq qilgan bo'lsa, o'sha reklama. Operator
 * formasi qaysi raqam terilganini bilmaydi — telefoniya jurnalidan olinadi.
 */
export async function campaignForRecentCall(
  manager: EntityManager,
  companyId: string,
  customerPhones: Array<string | null | undefined>,
): Promise<AttributedCampaign | null> {
  const keys = customerPhones
    .map((p) => phoneMatchKey(p))
    .filter((k): k is string => !!k);
  if (!keys.length) return null;
  const rows: { callee_number: string | null }[] = await manager.query(
    `SELECT callee_number FROM telephony_calls
      WHERE company_id = $1 AND direction = 'incoming'
        AND started_at >= now() - make_interval(hours => $3)
        AND RIGHT(regexp_replace(COALESCE(caller_number, ''), '\\D', '', 'g'), 9) = ANY($2)
      ORDER BY started_at DESC
      LIMIT 5`,
    [companyId, keys, CAMPAIGN_CALL_HOURS],
  );
  for (const r of rows) {
    const c = await campaignForCalledNumber(
      manager,
      companyId,
      r.callee_number,
    );
    if (c) return c;
  }
  return null;
}
