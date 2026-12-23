import type { ReportsService } from '../../reports/reports.service';
import { formatSom } from '../../../common/utils/money.util';
import { DECLINE_REASON_UZ, minutesText } from '../health/lead-health-rules';
import {
  RATING_REASON_UZ,
  isRatingReason,
} from '../../../common/settings/customer-bot';

type LeadResults = Awaited<ReturnType<ReportsService['getLeadResults']>>;

/** Murojaat kanali — ekrandagi nom (`orderRequests.sources`). */
export const LEAD_CHANNEL_UZ: Record<string, string> = {
  call: 'Operator qo‘ng‘irog‘i',
  walk_in: 'Do‘konga keldi',
  telegram: 'Telegram botdan so‘rov',
  bot_chat: 'Telegram bot (AI suhbati)',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  missed_call: 'Javobsiz qo‘ng‘iroq',
  other: 'Boshqa',
  outreach: 'Reja',
};

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : null;

const money = (v: number) =>
  `${Math.round(v).toLocaleString('ru-RU').replace(/ /g, ' ')} so‘m`;

/** Sahifadagi hukm bilan bir chegara: `modules/reports/lead-verdicts.ts`. */
const MIN_SAMPLE = 5;
const CLEAR_GAP = 10;

function speedNote(speed: LeadResults['speed']): string {
  const fast = speed.find((b) => b.bucket === 'fast');
  const slow = speed.find((b) => b.bucket === 'slow');
  if (!fast || !slow || fast.total < MIN_SAMPLE || slow.total < MIN_SAMPLE) {
    return ` (tez yoki kech guruhda ${MIN_SAMPLE} tadan kam — xulosa qilinmasin)`;
  }
  const gap = (fast.converted / fast.total - slow.converted / slow.total) * 100;
  return Math.abs(gap) < CLEAR_GAP
    ? ' (farq juda kichik — tezlik natijaga ta’sir qilgan demang)'
    : '';
}

/**
 * `lead_results` tool natijasi — «Natijalar» sahifasi bilan BIR manba
 * (`getLeadResults`), ya'ni chat va sahifa bir xil raqam aytadi. Har qism
 * faktlar; noma'lum qiymat «ma'lumot kam» — model bo'shliqni to'ldirmasin.
 */
export function summarizeLeadResults(r: LeadResults, period: string): string {
  const s = r.summary;
  const p = r.previous;
  const rate = pct(s.converted, s.requests);
  const prevRate = pct(p.converted, p.requests);
  const lines: string[] = [
    `Mijozlar bilan ishlash natijalari (davr: ${period}):`,
  ];
  if (s.requests === 0) {
    lines.push(
      '- Bu davrda murojaat kelmagan (reja va soxta murojaatlar sanalmaydi).',
    );
  } else {
    lines.push(
      `- Murojaat keldi: ${s.requests} ta; gaplashildi: ${s.contacted}; buyurtma bo‘ldi: ${s.converted} (${rate}%); yo‘qotildi: ${s.lost}`,
      `- O‘tgan teng davrda: ${p.requests} ta murojaat, ${p.converted} buyurtma${prevRate != null ? ` (${prevRate}%)` : ''}`,
      `- Birinchi javob (o‘rtacha): ${s.medianFirstContactMin != null ? minutesText(s.medianFirstContactMin) : 'ma’lumot kam'}${p.medianFirstContactMin != null ? `; o‘tgan davrda ${minutesText(p.medianFirstContactMin)}` : ''}`,
      `- Yangi mijozlar (birinchi buyurtmasi shu davrda): ${s.newCustomers}; o‘tgan davrda ${p.newCustomers}`,
      `- Yangi odamlar: ${r.newPeople.total} murojaat → ${r.newPeople.converted} buyurtma; oldin buyurtma berganlar: ${r.returningPeople.total} → ${r.returningPeople.converted}`,
    );
    const channels = r.sources
      .filter((c) => c.source !== 'outreach' && c.total > 0)
      .sort((a, b) => b.total - a.total)
      .map(
        (c) =>
          `${LEAD_CHANNEL_UZ[c.source] ?? c.source}: ${c.total} murojaat, ${c.converted} buyurtma (${pct(c.converted, c.total)}%)${c.revenue > 0 ? `, buyurtmalar summasi ${money(c.revenue)}` : ''}`,
      );
    if (channels.length) lines.push(`- Kanallar: ${channels.join('; ')}`);
    const reasons = r.declineReasons
      .slice(0, 4)
      .map(
        (x) =>
          `${DECLINE_REASON_UZ[x.reason as keyof typeof DECLINE_REASON_UZ] ?? x.reason} — ${x.count}`,
      );
    lines.push(
      reasons.length
        ? `- Voz kechish sabablari: ${reasons.join(', ')}`
        : '- Voz kechish sababi yozilgan murojaat yo‘q',
    );
    const speed = r.speed
      .map((b) => {
        const label =
          b.bucket === 'fast'
            ? '5 daqiqa ichida'
            : b.bucket === 'mid'
              ? '5–30 daqiqa'
              : '30 daqiqadan keyin';
        return `${label} javob — ${b.total} murojaat, ${b.total ? `${pct(b.converted, b.total)}% buyurtma` : 'yo‘q'}`;
      })
      .join('; ');
    lines.push(`- Javob tezligi va natija: ${speed}${speedNote(r.speed)}`);
  }
  const ops = r.operators
    .slice(0, 8)
    .map(
      (o) =>
        `${o.name}: olgan ${o.took}, gaplashgan ${o.contacted}, buyurtma ${o.converted}${o.contacted ? ` (${pct(o.converted, o.contacted)}%)` : ''}, birinchi javob ${o.medianFirstContactMin != null ? minutesText(o.medianFirstContactMin) : '—'}, o‘tkazib yuborilgan qayta qo‘ng‘iroq ${o.missedCallbacks}`,
    );
  if (ops.length) lines.push(`- Operatorlar: ${ops.join('; ')}`);
  lines.push(
    r.lapsed.total
      ? `- Odatdagi vaqtida qaytmagan doimiy mijozlar: ${r.lapsed.total} ta («Mijozlar → Yo‘qotilgan»); davrda qaytarish qo‘ng‘irog‘i: ${r.lapsed.planned} ta, gaplashildi ${r.lapsed.talked}, qaytdi ${r.lapsed.returned}${r.lapsed.revenue ? ` (${formatSom(r.lapsed.revenue)})` : ''}`
      : '- Doimiy mijozlarning hammasi o‘z vaqtida qaytyapti',
  );
  lines.push(
    r.ratings.count
      ? `- Botdagi baholar: ${r.ratings.count} ta, o‘rtacha ${String(r.ratings.average).replace('.', ',')}; 3 va undan past: ${r.ratings.distribution
          .filter((d) => d.star <= 3)
          .reduce((a, d) => a + d.count, 0)}`
      : '- Bu davrda botda baho qo‘yilmagan',
  );
  const reasons = (r.ratings.reasons ?? []).map(
    (x) =>
      `${isRatingReason(x.reason) ? RATING_REASON_UZ[x.reason] : x.reason} — ${x.count}`,
  );
  if (reasons.length)
    lines.push(`- Past baho sabablari (mijoz tanlagan): ${reasons.join(', ')}`);
  return lines.join('\n');
}
