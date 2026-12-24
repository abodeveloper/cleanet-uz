/**
 * Xodimning O'ZI haqidagi javob matnlari (`assistant-own-tools.service.ts`).
 * Sof: servis javobini oladi, promptga tushadigan qatorni qaytaradi. Har bo'sh
 * holat alohida JUMLA bilan aytiladi — aks holda model bo'shliqni to'qiydi.
 */
import { formatSom } from '../../../common/utils/money.util';
import type { ItemStep } from '../../../common/utils/item-step.util';

export const UNIT_UZ: Record<string, string> = {
  sq_meter: 'm²',
  piece: 'dona',
  kg: 'kg',
};

export const ITEM_STEP_UZ: Record<ItemStep, string> = {
  before_work: 'yuvishdan oldingi ishni kutmoqda',
  wash_queue: 'yuvish navbatida',
  washing: 'yuvilmoqda',
  after_work: 'yuvishdan keyingi ishni kutmoqda',
  drying: 'qurimoqda',
  pack_queue: 'qadoqlash navbatida',
  packaging: 'qadoqlanmoqda',
};

const RHYTHM_UZ: Record<string, string> = {
  daily: 'har kuni',
  weekly: 'har hafta',
  monthly: 'har oy',
};

const som = (v: unknown) => formatSom(Number(v ?? 0) || 0);

/** Ism va izoh promptga tushadi: tuzilma belgilari va uzunlik cheklanadi. */
export function clean(v: unknown, max = 40): string {
  return (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
    .replace(/[\p{Cc}`*_#>|\\]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Izohdagi telefon raqami modelga berilmaydi. */
export function cleanNote(v: unknown, max = 160): string {
  return clean(v, 500)
    .replace(/\+?\d(?:[\s().-]?\d){6,}/g, '[raqam]')
    .slice(0, max);
}

/**
 * Manzilning HUDUDI: tuman, mahalla, ko'cha. Uy, xonadon va kirish raqami
 * modelga berilmaydi — aniq joy buyurtma sahifasida, javob ostidagi tugma
 * o'shani ochadi (2026-12-24).
 */
export function areaOnly(address: unknown): string {
  return clean(address, 200)
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part &&
        !/(?<!\p{L})(uy|xonadon|kv|kvartira|dom|podyezd|kirish|qavat|дом|кв|квартира|подъезд|этаж|уй|хонадон)(?!\p{L})/iu.test(
          part,
        ),
    )
    .map((part) => part.replace(/\s+\d+[\p{L}/-]*\d*$/u, '').trim())
    .filter((part) => /\p{L}/u.test(part))
    .join(', ')
    .slice(0, 90);
}

export function minutesText(total: number): string {
  const m = Math.max(0, Math.round(total));
  const h = Math.floor(m / 60);
  if (h >= 24) {
    const rest = h % 24;
    return `${Math.floor(h / 24)} kun${rest ? ` ${rest} soat` : ''}`;
  }
  if (!h) return `${m} daqiqa`;
  return m % 60 ? `${h} soat ${m % 60} daqiqa` : `${h} soat`;
}

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

const hm = (iso: string | null | undefined) =>
  iso
    ? new Date(new Date(iso).getTime() + 5 * 3_600_000)
        .toISOString()
        .slice(11, 16)
    : null;

// ─── Hisobim ──────────────────────────────────────────────────────────────

export type PayView = {
  balance: number;
  reimbursable: number;
  period: { from: string | null; to: string };
  totals: {
    earned: number;
    salary: number;
    bonus: number;
    penalty: number;
    expenses: number;
    paid: number;
    cancelledBonus: number;
    cancelledPenalty: number;
  };
  days: Array<{
    day: string;
    rows: Array<{ kind: string; amount: number; note?: unknown }>;
  }>;
  pendingWork: { total: number; orders: unknown[] } | null;
  payout: {
    nextDay: string | null;
    components?: Array<{ rhythm: string; nextDay: string | null }>;
    payable?: number;
  } | null;
};

export function formatMyPay(v: PayView, today: string): string {
  const t = v.totals;
  const to = v.period.to > today ? today : v.period.to;
  const next = v.payout?.nextDay;
  const rhythm = v.payout?.components?.[0]?.rhythm;
  const payouts = v.days
    .flatMap((d) =>
      d.rows
        .filter((r) => r.kind === 'payout')
        .map((r) => `${d.day}: ${som(r.amount)}`),
    )
    .slice(0, 5);
  const penalties = v.days
    .flatMap((d) =>
      d.rows
        .filter((r) => r.kind === 'penalty')
        .map(
          (r) =>
            `${d.day}: ${som(r.amount)}${r.note ? ` (${cleanNote(r.note, 60)})` : ''}`,
        ),
    )
    .slice(0, 5);
  return [
    'Savol bergan xodimning hisobi («Hisobim» sahifasi bilan bir hisob):',
    v.balance >= 0
      ? `- Hozirgi qoldiq: ${som(v.balance)} (korxona sizga berishi kerak)`
      : `- Hozirgi qoldiq: ${som(-v.balance)} ortiqcha olgansiz (keyingi ish haqidan ushlanadi)`,
    `- Davr ${v.period.from ?? 'boshidan'} — ${to}: ish uchun ${som(t.earned)}, asosiy maosh ${som(t.salary)}, mukofot ${som(t.bonus - t.cancelledBonus)}, jarima ${som(t.penalty - t.cancelledPenalty)}, qo‘lga berilgan ${som(t.paid)}`,
    payouts.length
      ? `- Shu davrda berilgan pul: ${payouts.join('; ')}`
      : '- Shu davrda qo‘lga pul berilmagan',
    penalties.length ? `- Jarimalar: ${penalties.join('; ')}` : '',
    v.pendingWork && v.pendingWork.total > 0
      ? `- Kutilmoqda (qilingan, buyurtmasi hali yopilmagan ish, taxminiy, qoldiqqa kirmagan): ${som(v.pendingWork.total)}, ${v.pendingWork.orders.length} ta buyurtma`
      : '',
    v.reimbursable > 0
      ? `- O‘z pulingizdan to‘lagan, hali qaytarilmagan xarajat: ${som(v.reimbursable)}`
      : '',
    next
      ? `- Keyingi to‘lov kuni: ${next}${rhythm && RHYTHM_UZ[rhythm] ? ` (${RHYTHM_UZ[rhythm]})` : ''}`
      : '- To‘lov kuni belgilanmagan',
  ]
    .filter(Boolean)
    .join('\n');
}

// ─── Tariflarim ───────────────────────────────────────────────────────────

export type RatesView = {
  workerRole: string;
  resolved: {
    wageType: string;
    baseMonthly: number;
    dailyRate: number;
    workRatesEnabled: boolean;
    driverPickupPercent: number;
    driverDeliveryPercent: number;
    driverPickupFee: number;
    driverDeliveryFee: number;
    operatorCommissionPercent: number;
    operatorPerOrder: number;
    operatorMinOrderAmount: number;
  };
  serviceRates: Array<Record<string, unknown>>;
  workRates: Array<{ name: string; unitType: string; rate: number }>;
};

/** Bitta buyum tarifi so'raladi — kesilgan ro'yxat «tarif yo'q» degan yolg'on javob beradi. */
const RATES_MAX = 60;

export function formatMyRates(v: RatesView): string {
  const r = v.resolved;
  const base =
    r.wageType === 'none'
      ? 'asosiy maosh yo‘q, faqat bajarilgan ish uchun haq'
      : r.wageType === 'monthly'
        ? r.baseMonthly > 0
          ? `oylik maosh ${som(r.baseMonthly)}`
          : 'oylik maosh, summasi hali belgilanmagan'
        : r.dailyRate > 0
          ? `kunlik maosh ${som(r.dailyRate)}${r.wageType === 'daily' ? ' (ishlagan kun uchun)' : ''}`
          : 'kunlik maosh, summasi hali belgilanmagan';
  const lines = [`Sizning ish haqi shartlaringiz: ${base}.`];
  if (!r.workRatesEnabled) {
    lines.push('Bajarilgan ish uchun alohida haq yozilmaydi.');
    return lines.join('\n');
  }
  const work: string[] = [];
  if (v.workerRole === 'driver') {
    if (r.driverPickupPercent > 0)
      work.push(`olib kelish: buyurtma summasidan ${r.driverPickupPercent}%`);
    if (r.driverDeliveryPercent > 0)
      work.push(`yetkazish: buyurtma summasidan ${r.driverDeliveryPercent}%`);
    if (r.driverPickupFee > 0)
      work.push(`har olib kelish safari ${som(r.driverPickupFee)}`);
    if (r.driverDeliveryFee > 0)
      work.push(`har yetkazish safari ${som(r.driverDeliveryFee)}`);
  }
  if (v.workerRole === 'operator') {
    if (r.operatorCommissionPercent > 0)
      work.push(`ochgan buyurtma summasidan ${r.operatorCommissionPercent}%`);
    if (r.operatorPerOrder > 0)
      work.push(`har ochgan buyurtma uchun ${som(r.operatorPerOrder)}`);
    if (work.length && r.operatorMinOrderAmount > 0)
      work.push(`faqat ${som(r.operatorMinOrderAmount)} dan katta buyurtmaga`);
  }
  for (const s of v.serviceRates.slice(0, RATES_MAX)) {
    const unit = UNIT_UZ[String(s.unitType)] ?? '';
    const per = unit ? ` / ${unit}` : '';
    const name = clean(s.serviceName ?? s.name, 50);
    const rate = Number(s.rate) || 0;
    const pack = Number(s.packRate) || 0;
    if ('packRate' in s) {
      work.push(
        `${name}: yuvish ${som(rate)}${per}, qadoqlash ${som(pack)}${per}`,
      );
    } else {
      work.push(`${name}: ${som(rate)}${per}`);
    }
  }
  for (const w of v.workRates.slice(0, RATES_MAX)) {
    const unit = UNIT_UZ[w.unitType];
    work.push(
      `${clean(w.name, 50)}: ${som(w.rate)}${unit ? ` / ${unit}` : ''}`,
    );
  }
  if (!work.length) {
    lines.push('Ish uchun tarif hali belgilanmagan — rahbardan so‘rash kerak.');
    return lines.join('\n');
  }
  lines.push('Bajarilgan ish uchun:', ...work.map((x) => `- ${x}`));
  const hidden = v.serviceRates.length - RATES_MAX;
  if (hidden > 0) lines.push(`(yana ${hidden} ta xizmat tarifi bor)`);
  return lines.join('\n');
}

// ─── Davomatim ────────────────────────────────────────────────────────────

const WEEKDAY_UZ: Record<number, string> = {
  0: 'yakshanba',
  1: 'dushanba',
  2: 'seshanba',
  3: 'chorshanba',
  4: 'payshanba',
  5: 'juma',
  6: 'shanba',
  7: 'yakshanba',
};

type DayRow = {
  workDate: string;
  state: string;
  late: boolean;
  earlyLeave?: boolean;
  missingCheckout?: boolean;
  record: {
    checkInAt: string | null;
    checkOutAt: string | null;
    lateMinutes: number;
    earlyLeaveMinutes?: number;
  } | null;
};

export type AttendanceView = {
  me:
    | { tracked: false; enabled: boolean }
    | {
        tracked: true;
        next: 'in' | 'out';
        schedule: {
          workStart: number;
          workEnd: number;
          graceMinutes: number;
          workDays: number[];
        };
        day: DayRow;
      };
  history: {
    days: DayRow[];
    totals: {
      workedDays: number;
      lateCount: number;
      lateMinutes: number;
      absentDays: number;
      excusedDays: number;
      earlyLeaveCount: number;
      workedMinutes: number;
      missingCheckout: number;
    };
  } | null;
};

const TODAY_UZ: Record<string, string> = {
  present: 'ishdasiz, kelgani belgilangan',
  left: 'kelgani va ketgani belgilangan',
  absent: 'kelgani belgilanmagan',
  not_yet: 'hali belgilanmagan',
  excused: 'sababli kun',
  day_off: 'dam olish kuni',
  none: 'hisobga olinmaydi',
};

export function formatMyAttendance(v: AttendanceView, label: string): string {
  if (!v.me.tracked) {
    return v.me.enabled
      ? 'Sizning davomatingiz yuritilmaydi (rahbar sizni davomat hisobiga qo‘shmagan). Kechikish yoki kelmagan kunlar haqida ma’lumot yo‘q.'
      : 'Korxonada davomat yuritilmaydi. Kechikish yoki kelmagan kunlar haqida ma’lumot yo‘q.';
  }
  const { schedule: s, day } = v.me;
  const came = hm(day.record?.checkInAt);
  const left = hm(day.record?.checkOutAt);
  const lines = [
    'Savol bergan xodimning davomati («Davomat» sahifasi bilan bir hisob):',
    `- Ish vaqtingiz: ${clock(s.workStart)}–${clock(s.workEnd)}, ${s.graceMinutes} daqiqagacha kechikish hisoblanmaydi; ish kunlaringiz: ${s.workDays.map((d) => WEEKDAY_UZ[d] ?? d).join(', ')}`,
    `- Bugun: ${TODAY_UZ[day.state] ?? day.state}${came ? `, keldingiz ${came}` : ''}${left ? `, ketdingiz ${left}` : ''}${day.late ? `, ${minutesText(day.record?.lateMinutes ?? 0)} kechikdingiz` : ''}`,
  ];
  if (!v.history) return lines.join('\n');
  const t = v.history.totals;
  lines.push(
    `- ${label}: ishlagan kun ${t.workedDays}, kechikish ${t.lateCount} marta${t.lateCount ? ` (jami ${minutesText(t.lateMinutes)})` : ''}, kelmagan kun ${t.absentDays}, sababli ${t.excusedDays}, erta ketish ${t.earlyLeaveCount}, ishda bo‘lgan vaqt ${Math.round(t.workedMinutes / 60)} soat`,
  );
  const late = v.history.days.filter((d) => d.late).slice(-6);
  if (late.length)
    lines.push(
      `- Kechikkan kunlaringiz: ${late.map((d) => `${d.workDate} (${minutesText(d.record?.lateMinutes ?? 0)})`).join(', ')}`,
    );
  const absent = v.history.days
    .filter((d) => d.state === 'absent')
    .slice(-6)
    .map((d) => d.workDate);
  if (absent.length) lines.push(`- Kelmagan kunlaringiz: ${absent.join(', ')}`);
  if (t.missingCheckout)
    lines.push(`- Ketgani belgilanmagan kunlar: ${t.missingCheckout}`);
  return lines.join('\n');
}

/** «Gilam, Gilam, Parda» → «2 ta Gilam, 1 ta Parda». */
export function countNames(names: string[], max = 4): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const rows = [...counts].map(([name, n]) => `${n} ta ${name}`);
  const hidden = rows.length - max;
  return (
    rows.slice(0, max).join(', ') +
    (hidden > 0 ? ` va yana ${hidden} xil buyum` : '')
  );
}
