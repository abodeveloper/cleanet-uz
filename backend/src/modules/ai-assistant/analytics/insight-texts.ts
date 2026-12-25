import { formatSom } from '../../../common/utils/money.util';
import type { AnomalyResult } from './anomaly-rules';
import { ANOMALY_METRICS, weekdayUz } from './anomaly-rules';
import type { PeriodSummary } from './business-stats-rules';
import type { BusinessForecast } from './business-forecast.service';

/**
 * AI yordamchi tool'lari uchun MATN — raqamlar kodda, model faqat
 * tushuntiradi. Har qatorda manba aniq: davr, solishtirish davri, namuna
 * kichikligi. Noma'lum qiymat «ma'lumot kam» deb AYTILADI — aks holda
 * model bo'shliqni o'zi to'ldirardi.
 */
const n = (v: number) =>
  Math.round(v)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function change(cur: number | null, prev: number | null, points = false) {
  if (cur == null || prev == null) return '';
  if (points) {
    const d = Math.round((cur - prev) * 10) / 10;
    return d === 0 ? ' (o‘zgarmagan)' : ` (${d > 0 ? '+' : ''}${d} punkt)`;
  }
  if (prev === 0) return '';
  const pct = Math.round(((cur - prev) / prev) * 100);
  return pct === 0 ? ' (o‘zgarmagan)' : ` (${pct > 0 ? '+' : ''}${pct}%)`;
}

const pctText = (v: number | null) => (v == null ? 'ma’lumot kam' : `${v}%`);

export function formatKpiTrend(
  cur: PeriodSummary,
  prev: PeriodSummary,
  range: { from: string; to: string },
  prevRange: { from: string; to: string },
  showMoney: boolean,
): string {
  // Oldingi davrda faoliyat bo'lmasa (korxona yangi) — solishtirish va'da qilinmaydi.
  const hasPrev = prev.ordersCreated > 0 || (prev.revenue ?? 0) > 0;
  const lines = [
    hasPrev
      ? `Davr: ${range.from} — ${range.to} (${cur.days} kun). Qavs ichida — oldingi teng davrga (${prevRange.from} — ${prevRange.to}) nisbatan o‘zgarish.`
      : `Davr: ${range.from} — ${range.to} (${cur.days} kun). Oldingi teng davrda (${prevRange.from} — ${prevRange.to}) faoliyat yo‘q — solishtirib bo‘lmaydi.`,
  ];
  if (showMoney) {
    lines.push(
      `- Tushum: ${formatSom(cur.revenue)}${change(cur.revenue, prev.revenue)}`,
      `- Chiqim: ${formatSom(cur.expenses)}${change(cur.expenses, prev.expenses)}`,
      // Chek × yopilgan buyurtma = tushum: pul yopiq lavozimga bu ham yopiq.
      `- O‘rtacha chek: ${cur.avgCheck == null ? 'ma’lumot kam' : formatSom(cur.avgCheck)}${change(cur.avgCheck, prev.avgCheck)}`,
    );
  } else {
    lines.push(
      '- Tushum, chiqim, foyda va o‘rtacha chek bu lavozimga YOPIQ: raqam ham, qaysi sahifada ko‘rinishini ham aytmang — rahbar yoki kassirdan so‘rasin',
    );
  }
  lines.push(
    `- Yangi buyurtmalar: ${n(cur.ordersCreated)} ta${change(cur.ordersCreated, prev.ordersCreated)}`,
    `- Yopilgan buyurtmalar: ${n(cur.ordersCompleted)} ta${change(cur.ordersCompleted, prev.ordersCompleted)}`,
    `- Muddatida tayyorlangan: ${pctText(cur.onTimePct)}${change(cur.onTimePct, prev.onTimePct, true)}`,
    `- O‘rtacha bajarilish vaqti: ${cur.leadHoursAvg == null ? 'ma’lumot kam' : `${cur.leadHoursAvg} soat`}${change(cur.leadHoursAvg, prev.leadHoursAvg)}`,
    `- Qayta yuvish: ${pctText(cur.rewashPct)}${change(cur.rewashPct, prev.rewashPct, true)}`,
    `- Bekor qilish: ${pctText(cur.cancelPct)}${change(cur.cancelPct, prev.cancelPct, true)}`,
    `- Qaytgan mijozlar ulushi: ${pctText(cur.returningPct)}${change(cur.returningPct, prev.returningPct, true)}`,
    `- Yangi mijozlar: ${n(cur.newCustomers)} ta${change(cur.newCustomers, prev.newCustomers)}`,
    `- Yuvilgan maydon: ${n(cur.areaWashed)} m²${change(cur.areaWashed, prev.areaWashed)}`,
  );
  return lines.join('\n');
}

export function formatForecast(f: BusinessForecast): string {
  if (f.metrics.length === 0) {
    return `Prognoz YO‘Q: kamida ${f.minDays} kunlik tarix kerak, hozir ${f.historyDays} kun. Taxmin raqam aytmang.`;
  }
  const lines = [
    'Prognoz (Holt-Winters, hafta kunlari naqshi va trend; oraliq — 80% ehtimol). Bu TAXMIN, va’da emas:',
  ];
  for (const m of f.metrics) {
    const fmt = (v: number) =>
      m.metric === 'revenue' ? formatSom(v) : `${n(v)} ta`;
    const name = m.metric === 'revenue' ? 'Tushum' : 'Yangi buyurtmalar';
    lines.push(
      `- ${name}, keyingi 7 kun: ≈ ${fmt(m.week.value)} (${fmt(m.week.low)} – ${fmt(m.week.high)}); o‘tgan 7 kunda: ${fmt(m.lastWeek)}`,
      `- ${name}, keyingi 30 kun: ≈ ${fmt(m.month.value)} (${fmt(m.month.low)} – ${fmt(m.month.high)}); o‘tgan 30 kunda: ${fmt(m.lastMonth)}`,
    );
  }
  return lines.join('\n');
}

const METRIC_NAME: Record<AnomalyResult['metric'], string> = {
  ordersCreated: 'yangi buyurtmalar',
  revenue: 'tushum',
  itemsWashed: 'yuvilgan buyumlar',
  ordersCancelled: 'bekor qilingan buyurtmalar',
  rewashItems: 'qayta yuvishga qaytganlar',
};

export function formatAnomalies(
  rows: Array<{ day: string; result: AnomalyResult }>,
  checkedDays: number,
): string {
  if (rows.length === 0) {
    return `Oxirgi ${checkedDays} kunda g‘ayrioddiy kun topilmadi (har kun haftaning o‘sha kuni bilan, oxirgi 8 hafta medianasiga solishtirildi).`;
  }
  return [
    `Oxirgi ${checkedDays} kundagi g‘ayrioddiy kunlar (haftaning o‘sha kuni medianasiga nisbatan):`,
    ...rows.map(({ day, result: r }) => {
      const money = ANOMALY_METRICS[r.metric].area === 'money';
      const fmt = (v: number) => (money ? formatSom(v) : `${n(v)} ta`);
      return `- ${day} (${weekdayUz(day)}): ${METRIC_NAME[r.metric]} ${fmt(r.value)}, odatda ${fmt(r.baseline)} — ${r.direction === 'drop' ? 'ancha kam' : 'ancha ko‘p'}`;
    }),
  ].join('\n');
}
