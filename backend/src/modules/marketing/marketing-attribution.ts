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

/**
 * «Bu odamni reklama olib keldi» — YAGONA qoida (owner, 2027-01-01): reklama
 * murojaati odamning BIRINCHI buyurtmasidan oldin bo'lsa, odam o'sha
 * reklamaniki. Bot, qo'ng'iroq va Instagram uchun bir xil.
 *
 * Rejected: har yo'l o'zi yozishi. Bot va qo'ng'iroq faqat YANGI odamga,
 * Instagram esa buyurtmasi yo'q har kimga yozardi: bazada turgan qiziqqan
 * odamning murojaati reklamaga, buyurtmasi «reklamasiz» ga tushardi.
 *
 * Murojaatning o'z buyurtmasi to'siq emas: operator natijani yozganda buyurtma
 * murojaatdan OLDIN ochilgan bo'ladi. «Shu odammi?» tasdiqlanmagan murojaat
 * kutadi. Har daqiqa ishlaydi (`joinPeopleTick`), shuning uchun murojaat odamga
 * keyin bog'lansa ham yozuv to'g'ri chiqadi.
 */
export async function creditAdPeople(
  manager: EntityManager,
  companyId: string | null = null,
): Promise<void> {
  await manager.query(
    `UPDATE customers c SET campaign_id = f.campaign_id
       FROM (
         SELECT DISTINCT ON (r.customer_id) r.customer_id, r.campaign_id
           FROM customer_order_requests r
           JOIN customers p ON p.id = r.customer_id
            AND p.company_id = r.company_id AND p.campaign_id IS NULL
          WHERE r.campaign_id IS NOT NULL
            AND ($1::uuid IS NULL OR r.company_id = $1)
            AND r.status NOT IN ('fake', 'merged')
            AND NOT r.customer_match_check
            AND NOT EXISTS (
              SELECT 1 FROM orders o
               WHERE o.customer_id = r.customer_id AND o.status <> 'cancelled'
                 AND o.created_at < r.created_at
                 AND o.id IS DISTINCT FROM r.order_id)
          ORDER BY r.customer_id, r.created_at
          LIMIT 500
       ) f
      WHERE c.id = f.customer_id AND c.campaign_id IS NULL`,
    [companyId],
  );
}

type MergedCard = { campaignId: string | null; firstOrderAt: number | null };

/**
 * Ikki karta bitta odam bo'lib chiqdi: reklama BIRINCHI buyurtma bergan
 * kartadan olinadi. Aks holda eski mijoz reklamadan yozib, yangi karta ochsa,
 * birlashtirish uni «reklama olib kelgan» qilib qo'yardi.
 */
export function mergedCampaignId(a: MergedCard, b: MergedCard): string | null {
  if (a.firstOrderAt == null && b.firstOrderAt == null)
    return a.campaignId ?? b.campaignId;
  if (a.firstOrderAt == null) return b.campaignId;
  if (b.firstOrderAt == null) return a.campaignId;
  return a.firstOrderAt <= b.firstOrderAt ? a.campaignId : b.campaignId;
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
