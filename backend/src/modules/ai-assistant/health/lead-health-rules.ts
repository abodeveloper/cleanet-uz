import type { OrderRequestDeclineReason } from '../../../entities/customer-order-request.entity';
import { num, type HealthFinding } from './business-health-rules';

/**
 * Murojaatlar bilan ishlash — tahlil topilmalari (2026-11-21). Raqamlar
 * «Natijalar» sahifasi (`ReportsService.getLeadResults`) bilan BIR ta'rifda:
 * reja (`outreach`), soxta va birlashtirilgan murojaat sanalmaydi; birinchi
 * javob — kiruvchi murojaatlarda (operator yozgan qo'ng'iroq va rejada
 * bog'lanish = yozilgan payt). Sof funksiyalar, SQL — `business-health.service.ts`.
 * Kichik namunada hukm yo'q.
 */

export const LEAD_WINDOW_DAYS = 30;
export const LEAD_RESPONSE_WINDOW_DAYS = 14;
export const MISSED_CALLBACK_WINDOW_DAYS = 7;
/** Konversiya hukmi uchun har davrda natijasi yozilgan kamida shuncha murojaat. */
export const LEAD_MIN_CLOSED = 15;
/** Javob tezligi hukmi uchun kamida shuncha murojaat. */
export const LEAD_MIN_RESPONSES = 8;

/** Sabab nomi — ekrandagi bilan bir xil (`orderRequests.declineReasons`). */
export const DECLINE_REASON_UZ: Record<OrderRequestDeclineReason, string> = {
  price: 'Narx qimmat',
  schedule: 'Vaqt to‘g‘ri kelmadi',
  not_needed: 'Kerak emas',
  went_elsewhere: 'Boshqa joyga berdi',
  out_of_area: 'Hududdan tashqarida',
  other: 'Boshqa',
  mistake: 'Xato yubordi',
  silent: 'Mijoz jim qoldi',
};

/** «12 daqiqa», «1 soat 20 daqiqa», «2 kun» — sutkadan oshsa kun bilan. */
export function minutesText(min: number): string {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} daqiqa`;
  if (m >= 1440) {
    // Avval soatga yaxlitlanadi: «2 kun 24 soat» chiqmasin.
    const total = Math.round(m / 60);
    const d = Math.floor(total / 24);
    const h = total % 24;
    return h ? `${d} kun ${h} soat` : `${d} kun`;
  }
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} soat ${rest} daqiqa` : `${h} soat`;
}

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : 0;

export type LeadConversionMetrics = {
  closed: number;
  converted: number;
  prevClosed: number;
  prevConverted: number;
};

/** Murojaatlarning buyurtmaga aylanishi 10+ punkt pasaydi (natijasi yozilganlar). */
export function judgeLeadConversion(
  m: LeadConversionMetrics,
): HealthFinding | null {
  if (m.closed < LEAD_MIN_CLOSED || m.prevClosed < LEAD_MIN_CLOSED) return null;
  const rate = pct(m.converted, m.closed);
  const prev = pct(m.prevConverted, m.prevClosed);
  const drop = Math.round(prev - rate);
  if (drop < 10) return null;
  return {
    id: 'lead_conversion',
    area: 'customers',
    severity: drop >= 20 ? 'critical' : 'warning',
    title: `Murojaatlarning buyurtmaga aylanishi ${drop} punkt pasaygan`,
    facts: [
      `Oxirgi ${LEAD_WINDOW_DAYS} kunda natijasi yozilgan ${m.closed} ta murojaatdan ${m.converted} tasi buyurtma bo‘ldi (${num(rate)}%)`,
      `Undan oldingi ${LEAD_WINDOW_DAYS} kunda ${m.prevClosed} ta murojaatdan ${m.prevConverted} tasi (${num(prev)}%)`,
    ],
    action:
      '«Murojaatlar bo‘yicha» hisobotida qaysi kanal va qaysi sabab bilan yo‘qotilayotganini ko‘ring: narxmi, javob kechikdimi yoki boshqa joyga ketishyaptimi.',
    href: '/customer-results',
  };
}

export type LeadResponseMetrics = {
  samples: number;
  medianMin: number | null;
  prevSamples: number;
  prevMedianMin: number | null;
};

/**
 * Birinchi javob sekin: o'rtacha 1 soatdan ko'p, yoki 20 daqiqadan ko'p va
 * oldingi davrdan 1,5 baravar (kamida 10 daqiqa) sekinlashgan.
 */
export function judgeLeadResponse(
  m: LeadResponseMetrics,
): HealthFinding | null {
  if (m.samples < LEAD_MIN_RESPONSES || m.medianMin == null) return null;
  const cur = m.medianMin;
  const prev =
    m.prevSamples >= LEAD_MIN_RESPONSES && m.prevMedianMin != null
      ? m.prevMedianMin
      : null;
  const slower = prev != null && cur >= prev * 1.5 && cur - prev >= 10;
  if (!(cur >= 60 || (cur >= 20 && slower))) return null;
  return {
    id: 'lead_response',
    area: 'customers',
    severity: cur >= 180 ? 'critical' : 'warning',
    title: `Murojaatlarga birinchi javob o‘rtacha ${minutesText(cur)}`,
    facts: [
      `Oxirgi ${LEAD_RESPONSE_WINDOW_DAYS} kunda ${m.samples} ta murojaat: mijoz yozgan yoki qo‘ng‘iroq qilganidan operator gaplashgunicha o‘rtacha ${minutesText(cur)}`,
      prev != null
        ? `Undan oldingi ${LEAD_RESPONSE_WINDOW_DAYS} kunda — ${minutesText(prev)}`
        : '',
    ].filter(Boolean),
    action:
      'Javob kechiksa mijoz boshqa tsexga buyurtma beradi: «Murojaatlar» dagi «Javob kutmoqda» ni kun davomida kuzating yoki «Ish qoidalari» da murojaatlarni tizim taqsimlashini yoqing.',
    href: '/order-requests',
  };
}

export type MissedCallbackMetrics = {
  total: number;
  byPerson: { name: string; count: number }[];
};

/** «Keyinroq» da kelishilgan qayta qo'ng'iroq vaqtida qilinmagan (2+ ta). */
export function judgeMissedCallbacks(
  m: MissedCallbackMetrics,
): HealthFinding | null {
  if (m.total < 2) return null;
  const people = m.byPerson.filter((p) => p.count > 0);
  const one = people.length === 1 ? people[0] : null;
  return {
    id: 'missed_callbacks',
    area: 'customers',
    severity: m.total >= 6 ? 'critical' : 'warning',
    // Bitta odam bo'lsa ismi sarlavhada, dalil takrorlamaydi.
    title: one
      ? `${one.name}da ${m.total} ta qayta qo‘ng‘iroq kelishilgan vaqtda qilinmagan`
      : `${m.total} ta qayta qo‘ng‘iroq kelishilgan vaqtda qilinmagan`,
    facts: [
      `Oxirgi ${MISSED_CALLBACK_WINDOW_DAYS} kunda mijozga «keyinroq qo‘ng‘iroq qilamiz» deyilgan, lekin vaqtidan keyin bir soat ichida na qo‘ng‘iroq natijasi, na chatda javob bo‘lgan`,
      one
        ? ''
        : `Kimda: ${people
            .slice(0, 4)
            .map((p) => `${p.name} — ${p.count} ta`)
            .join(', ')}`,
    ].filter(Boolean),
    action:
      'Va’da qilingan qo‘ng‘iroq bajarilmasa mijoz boshqa joyni topadi: «Murojaatlar → Vaqti keldi» ni tekshiring va kechikkanlarga hozir qo‘ng‘iroq qiling.',
    href: '/order-requests',
  };
}

export type LossReasonMetrics = {
  reason: OrderRequestDeclineReason;
  count: number;
  prevCount: number;
  /** Shu davrda sababi yozilgan jami yo'qotish. */
  lost: number;
};

/** Bitta yo'qotish sababi keskin ko'paydi: 5+ ta va oldingi davrdan 2 baravar. */
export function judgeLossReason(
  m: LossReasonMetrics | null,
): HealthFinding | null {
  if (!m || m.count < 5 || m.count < m.prevCount * 2) return null;
  const label = DECLINE_REASON_UZ[m.reason] ?? m.reason;
  return {
    id: 'loss_reason',
    area: 'customers',
    severity: 'warning',
    title: `«${label}» sababli voz kechish ko‘paygan: ${m.count} ta`,
    facts: [
      `Oxirgi ${LEAD_WINDOW_DAYS} kunda voz kechgan ${m.lost} ta mijozdan ${m.count} tasi — «${label}»`,
      `Undan oldingi ${LEAD_WINDOW_DAYS} kunda — ${m.prevCount} ta`,
    ],
    action:
      m.reason === 'price'
        ? 'Narx haqidagi suhbatni ko‘rib chiqing: raqobatchilar narxini va operator narxni qanday tushuntirayotganini tekshiring.'
        : 'Shu sababli voz kechgan murojaatlarni «Murojaatlar → Yopilgan» da o‘qing va nimani o‘zgartirish mumkinligini aniqlang.',
    href: '/customer-results',
  };
}
