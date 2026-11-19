/**
 * Lead jarayoni — SOF qoidalar (foydalanuvchi bilan kelishilgan, 2026-11-19).
 *
 * Bosqich USTUNDA saqlanmaydi — murojaat maydonlaridan hisoblanadi
 * (`leadStage`), ro'yxat filtri va sonlar uchun xuddi shu qoida SQL'da
 * (`leadStageSql`). Ikkalasi bir xil bo'lishi int-testda tekshiriladi.
 *
 * Yangi → AI suhbatda → Qo'ng'iroqqa tayyor → Ishlanmoqda → Keyinroq →
 * Yakunlangan. Yakuniy natijani faqat ODAM yozadi; avtomatik — buyurtma
 * ochilsa (`convertForOrder`) va 3 kun hech kim harakat qilmasa
 * (`LEAD_AUTO_CLOSE_DAYS`).
 */

export const LEAD_STAGES = [
  'new',
  'ai',
  'ready',
  'working',
  'later',
  'closed',
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

/** Ochiq bosqichlar (tablar, «Yakunlangan» siz). */
export const OPEN_LEAD_STAGES = LEAD_STAGES.filter(
  (s): s is Exclude<LeadStage, 'closed'> => s !== 'closed',
);

export const LEAD_TEMPERATURES = ['hot', 'warm', 'cold'] as const;
export type LeadTemperature = (typeof LEAD_TEMPERATURES)[number];

/** Mijozdan ham, operatordan ham harakat bo'lmasa shuncha kunda yopiladi. */
export const LEAD_AUTO_CLOSE_DAYS = 3;

export type LeadStageInput = {
  status: string;
  callbackAt: Date | null;
  ownerId: string | null;
  firstContactAt: Date | null;
  source: string;
  servicesCount: number;
  customerPhone: string | null;
  /** Instagram: AI shu murojaatda javob yozgan. */
  hasAiReply: boolean;
};

export function leadStage(r: LeadStageInput, now = new Date()): LeadStage {
  if (r.status !== 'pending') return 'closed';
  if (r.callbackAt && r.callbackAt.getTime() > now.getTime()) return 'later';
  if (r.ownerId || r.firstContactAt) return 'working';
  if (r.customerPhone && (r.servicesCount > 0 || r.source !== 'instagram')) {
    return 'ready';
  }
  if (r.hasAiReply) return 'ai';
  return 'new';
}

/** `leadStage` ning SQL aksi (`r` — `customer_order_requests` taxallusi). */
export function leadStageSql(a = 'r'): string {
  return `CASE
    WHEN ${a}.status <> 'pending' THEN 'closed'
    WHEN ${a}.callback_at IS NOT NULL AND ${a}.callback_at > now() THEN 'later'
    WHEN ${a}.owner_id IS NOT NULL OR ${a}.first_contact_at IS NOT NULL THEN 'working'
    WHEN ${a}.customer_phone IS NOT NULL
         AND (jsonb_array_length(${a}.services) > 0 OR ${a}.source <> 'instagram') THEN 'ready'
    WHEN EXISTS (SELECT 1 FROM instagram_messages m
                  WHERE m.request_id = ${a}.id AND m.by_ai) THEN 'ai'
    ELSE 'new'
  END`;
}

export type LeadTemperatureInput = {
  temperature: string | null;
  servicesCount: number;
  customerPhone: string | null;
  preferredWhen: string;
  addressText: string | null;
};

/**
 * Toifa: operator qo'ygani ustun, aks holda mijoz aytganidan —
 * issiq (nima + telefon + kun), iliq (nima, manzil yoki telefon), sovuq.
 */
export function leadTemperature(r: LeadTemperatureInput): LeadTemperature {
  if (isTemperature(r.temperature)) return r.temperature;
  if (r.servicesCount > 0 && r.customerPhone && r.preferredWhen !== 'agree') {
    return 'hot';
  }
  if (r.servicesCount > 0 || r.addressText || r.customerPhone) return 'warm';
  return 'cold';
}

export function leadTemperatureSql(a = 'r'): string {
  return `COALESCE(${a}.temperature, CASE
    WHEN jsonb_array_length(${a}.services) > 0 AND ${a}.customer_phone IS NOT NULL
         AND ${a}.preferred_when <> 'agree' THEN 'hot'
    WHEN jsonb_array_length(${a}.services) > 0 OR ${a}.address_text IS NOT NULL
         OR ${a}.customer_phone IS NOT NULL THEN 'warm'
    ELSE 'cold'
  END)`;
}

export function isTemperature(v: unknown): v is LeadTemperature {
  return (
    typeof v === 'string' && (LEAD_TEMPERATURES as readonly string[]).includes(v)
  );
}
