/**
 * Murojaat HOLATI — SOF qoidalar (2026-11-19, foydalanuvchi bilan
 * kelishilgan; qayta qurilgan: kanalga bog'liq nom va toifa olib tashlangan).
 *
 * Holat USTUNDA saqlanmaydi — murojaat maydonlaridan hisoblanadi
 * (`leadStage`), filtr va sonlar uchun xuddi shu qoida SQL'da
 * (`leadStageSql`). Ikkalasi bir xil bo'lishi int-testda tekshiriladi.
 *
 * Yangi → AI gaplashyapti → Ishlanmoqda → Keyinroq → Yopilgan. Nomlar
 * KANALGA bog'lanmaydi: ilgari «Qo'ng'iroqqa tayyor» bosqichi bor edi va
 * telefoniyasiz / Instagram'dagi murojaatda ma'nosiz edi. Issiq / iliq /
 * sovuq toifasi ham olib tashlangan — u hech qanday amalni o'zgartirmasdi,
 * foydalanuvchi «ishlatayotgan odam tushunmaydi» degan.
 *
 * Yakuniy natijani faqat ODAM yozadi; avtomatik — buyurtma ochilsa
 * (`convertForOrder`) va MIJOZ 3 kun jim qolsa (`LEAD_AUTO_CLOSE_DAYS`,
 * `lead-silence.ts`); biz javob bermagan murojaat o'zi yopilmaydi.
 */

export const LEAD_STAGES = ['new', 'ai', 'working', 'later', 'closed'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

/** Ochiq holatlar («Yopilgan» siz). */
export const OPEN_LEAD_STAGES = LEAD_STAGES.filter(
  (s): s is Exclude<LeadStage, 'closed'> => s !== 'closed',
);

/** Mijoz shuncha kun jim qolsa yopiladi (biz qarzdor bo'lsak — yo'q). */
export const LEAD_AUTO_CLOSE_DAYS = 3;

export type LeadStageInput = {
  status: string;
  callbackAt: Date | null;
  ownerId: string | null;
  firstContactAt: Date | null;
  source: string;
  /** Instagram: AI shu murojaatda javob yozgan. */
  hasAiReply: boolean;
};

export function leadStage(r: LeadStageInput, now = new Date()): LeadStage {
  if (r.status !== 'pending') return 'closed';
  if (r.callbackAt && r.callbackAt.getTime() > now.getTime()) return 'later';
  if (r.ownerId || r.firstContactAt) return 'working';
  if (r.source === 'bot_chat' || r.hasAiReply) return 'ai';
  return 'new';
}

/** `leadStage` ning SQL aksi (`r` — `customer_order_requests` taxallusi). */
export function leadStageSql(a = 'r'): string {
  return `CASE
    WHEN ${a}.status <> 'pending' THEN 'closed'
    WHEN ${a}.callback_at IS NOT NULL AND ${a}.callback_at > now() THEN 'later'
    WHEN ${a}.owner_id IS NOT NULL OR ${a}.first_contact_at IS NOT NULL THEN 'working'
    WHEN ${a}.source = 'bot_chat' OR EXISTS (SELECT 1 FROM instagram_messages m
                  WHERE m.request_id = ${a}.id AND m.by_ai) THEN 'ai'
    ELSE 'new'
  END`;
}
