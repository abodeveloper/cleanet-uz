import type { ThresholdPair } from '../../../common/settings/health-rules';
import type { HealthFinding, HealthSeverity } from './business-health-rules';

/**
 * Odamlar va transport — davomat, unumdorlik, haydovchi vaqti, mashinalar.
 * Sof qoidalar (SQL yo'q), oyna — oxirgi 30 kun va undan oldingi 30 kun.
 *
 * Bu sohada HUKM EMAS, SIGNAL beriladi: xodim kam ishlagan bo'lishi boshqa
 * vazifada band bo'lgani, haydovchi kechikishi tirbandlik bo'lishi mumkin.
 * Shuning uchun matn faktni aytadi va «aniqlang» deydi, «ayblang» emas;
 * kichik namunada umuman gapirilmaydi.
 */
export const STAFF_WINDOW_DAYS = 30;

/** Dalilda sanaladigan odamlar soni — qolgani «… va yana N kishi». */
const SHOWN = 4;

function people(lines: string[]): string[] {
  return lines.length > SHOWN
    ? [...lines.slice(0, SHOWN), `… va yana ${lines.length - SHOWN} kishi`]
    : lines;
}

/** «2 soat 10 daqiqa», «45 daqiqa». */
export function minutesText(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} daqiqa`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest > 0 ? `${h} soat ${rest} daqiqa` : `${h} soat`;
}

// ─── Davomat ───────────────────────────────────────────────────────────────

export type AttendancePerson = {
  name: string;
  lateCount: number;
  lateMinutes: number;
  /** Sababsiz kelmagan kunlar (ishlagani jurnalda bor kunlar chiqarilgan). */
  absentDays: number;
};

export type AttendanceMetrics = {
  /** Davomat so'raladigan HAMMA xodim (kamchiligi yo'qlari ham). */
  people: AttendancePerson[];
  /** Jamoa bo'yicha kechikishlar soni: joriy va oldingi 30 kun. */
  lateTotal: number;
  prevLateTotal: number;
};

/** Bir xodim uchun: shuncha kechikish / kelmaslik — e'tibor, jiddiy. */
export const LATE_COUNT = { warn: 5, crit: 8 };
export const ABSENT_DAYS = { warn: 3, crit: 5 };
/** Jamoaning shu ulushi «kelmagan» bo'lsa — davomat yuritilmayapti. */
export const SYSTEMIC_SHARE = 0.5;

/**
 * Davomat — «Oy bo'yicha» sahifasi bilan BIR manba (`timesheet`): kechikish
 * va kelmaslik jadval, dam olish va bayram bilan hisoblangan. Ikki signal:
 * takrorlanadigan odam va jamoa bo'yicha kechikishlar ko'payishi.
 */
export function judgeAttendance(m: AttendanceMetrics): HealthFinding | null {
  const flagged = m.people
    .filter(
      (p) => p.lateCount >= LATE_COUNT.warn || p.absentDays >= ABSENT_DAYS.warn,
    )
    .sort(
      (a, b) =>
        b.absentDays * 3 + b.lateCount - (a.absentDays * 3 + a.lateCount),
    );
  const teamRise =
    m.lateTotal >= 5 &&
    m.lateTotal - m.prevLateTotal >= 5 &&
    m.lateTotal >= m.prevLateTotal * 1.5;
  if (flagged.length === 0 && !teamRise) return null;

  // Jamoaning ko'pi bir paytda «kelmagan» — bu odamlar emas, davomat
  // YURITILMAYOTGANI: 15 kishini birma-bir «ayblash» yolg'on bo'lardi.
  const absentMany = m.people.filter((p) => p.absentDays >= ABSENT_DAYS.warn);
  if (
    m.people.length >= 3 &&
    absentMany.length >= Math.max(3, m.people.length * SYSTEMIC_SHARE)
  ) {
    return {
      id: 'attendance',
      area: 'staff',
      severity: 'warning',
      title: `Davomat yuritilmayapti — ${m.people.length} xodimdan ${absentMany.length} tasida ko‘p kun «kelmadi» turibdi`,
      facts: [
        `Oxirgi ${STAFF_WINDOW_DAYS} kunda bu xodimlarda o‘rtacha ${Math.round(
          absentMany.reduce((s, p) => s + p.absentDays, 0) / absentMany.length,
        )} kun kelgani belgilanmagan`,
        'Shuncha odam bir paytda kelmagan bo‘lishi ehtimoldan uzoq — ehtimol, belgilash unutilyapti',
      ],
      action:
        'Xodimlardan har kuni «Ishga keldim» belgilashni so‘rang. Kerak bo‘lsa «Sozlamalar → Davomat»da «Kelmasdan ish boshlab bo‘lmaydi»ni yoqing — aks holda davomat raqamlari ishonchsiz.',
      href: '/attendance',
    };
  }

  const critical = flagged.some(
    (p) => p.lateCount >= LATE_COUNT.crit || p.absentDays >= ABSENT_DAYS.crit,
  );
  const lines = flagged.map((p) => {
    const parts = [
      p.lateCount > 0
        ? `${p.lateCount} marta kechikdi (jami ${minutesText(p.lateMinutes)})`
        : '',
      p.absentDays > 0 ? `${p.absentDays} kun sababsiz kelmadi` : '',
    ].filter(Boolean);
    return `${p.name} — ${parts.join(', ')}`;
  });

  const title = teamRise
    ? `Kechikishlar ko‘paydi: oxirgi ${STAFF_WINDOW_DAYS} kunda ${m.lateTotal} marta, undan oldin ${m.prevLateTotal} marta`
    : flagged.length === 1
      ? `${flagged[0].name} davomatda tez-tez kamchilik qilyapti`
      : `${flagged.length} ta xodim davomatda tez-tez kamchilik qilyapti`;

  return {
    id: 'attendance',
    area: 'staff',
    severity: critical ? 'critical' : 'warning',
    title,
    facts: [
      ...people(lines),
      teamRise && flagged.length === 0
        ? 'Hech kim alohida ajralib turmaydi — jamoa bo‘yicha ko‘paygan'
        : '',
      `Oxirgi ${STAFF_WINDOW_DAYS} kun, «Davomat → Oy bo‘yicha» bilan bir hisob`,
    ].filter(Boolean),
    action:
      'Xodim bilan gaplashing: sababi bormi (yo‘l, jadval noqulay)? Kerak bo‘lsa shaxsiy jadval bering yoki jarima qoidasini eslating.',
    href: '/attendance',
  };
}

// ─── Unumdorlik ────────────────────────────────────────────────────────────

export type ProductivityRow = {
  name: string;
  /** Lavozim nomi (o'zbekcha): «Yuvuvchi», «Qadoqlovchi». */
  roleLabel: string;
  /** Lavozim kaliti — faqat o'z lavozimi bilan solishtiriladi. */
  role: string;
  /** Bajargan ish (buyum, jamoa ulushi bilan). */
  items: number;
  /** Ish qayd etilgan kunlar. */
  days: number;
};

/** Kamida shuncha ish kuni bo'lsa solishtiriladi. */
export const PRODUCTIVITY_MIN_DAYS = 5;
/** Lavozimda kamida shuncha xodim bo'lsa «odatdagi» ma'noli. */
export const PRODUCTIVITY_MIN_PEERS = 3;
/** Hamkasblar medianasining shu ulushidan kam — signal. */
export const PRODUCTIVITY_SHARE = 0.5;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const per = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/**
 * Kunlik ishi o'z lavozimidagi hamkasblaridan ANCHA kam xodim. Faqat ish
 * qilgan kunlar bo'yicha (ta'tildagi kun jazolanmaydi) va faqat
 * hamkasblari yetarli bo'lsa — ikki kishilik sexda «o'rtacha» ma'nosiz.
 * Hukm EMAS: xodim boshqa vazifada band bo'lgan bo'lishi mumkin.
 */
export function judgeProductivity(
  rows: ProductivityRow[],
): HealthFinding | null {
  const eligible = rows.filter(
    (r) => r.days >= PRODUCTIVITY_MIN_DAYS && r.items > 0,
  );
  const byRole = new Map<string, ProductivityRow[]>();
  for (const r of eligible) {
    byRole.set(r.role, [...(byRole.get(r.role) ?? []), r]);
  }
  const low: Array<ProductivityRow & { rate: number; typical: number }> = [];
  for (const group of byRole.values()) {
    if (group.length < PRODUCTIVITY_MIN_PEERS) continue;
    const typical = median(group.map((r) => r.items / r.days));
    for (const r of group) {
      const rate = r.items / r.days;
      if (rate < typical * PRODUCTIVITY_SHARE)
        low.push({ ...r, rate, typical });
    }
  }
  if (low.length === 0) return null;
  low.sort((a, b) => a.rate / a.typical - b.rate / b.typical);
  return {
    id: 'productivity',
    area: 'staff',
    severity: 'warning',
    title:
      low.length === 1
        ? `${low[0].name} hamkasblaridan ancha kam ish bajaryapti`
        : `${low.length} ta xodim hamkasblaridan ancha kam ish bajaryapti`,
    facts: [
      ...people(
        low.map(
          (r) =>
            `${r.name} (${r.roleLabel}) — kuniga ${per(r.rate)} ta buyum, odatda ${r.roleLabel.toLowerCase()}lar kuniga ${per(r.typical)} ta`,
        ),
      ),
      `Oxirgi ${STAFF_WINDOW_DAYS} kunda, faqat ish qayd etilgan kunlar bo‘yicha`,
    ],
    action:
      'Sababini aniqlang: boshqa ishga jalb qilinganmi, o‘qitish kerakmi yoki ish taqsimoti notekismi — «Xodimlar» sahifasidagi natijalardan ko‘ring.',
    href: '/users',
  };
}

// ─── Haydovchi vaqti ───────────────────────────────────────────────────────

export type DriverPunctualityRow = {
  name: string;
  /** Mijoz bilan vaqti kelishilgan tashriflar (olib ketish + yetkazish). */
  scheduled: number;
  /** Kelishilgan vaqtdan 1 soatdan ko'p kech. */
  late: number;
};

export const DRIVER_MIN_VISITS = 5;
export const DRIVER_LATE_PCT = { warn: 30, crit: 50 };
/** Kechikish hisoblanadigan chegara — tirbandlikka joy. */
export const DRIVER_LATE_GRACE_MINUTES = 60;

/**
 * Mijoz bilan KELISHILGAN vaqtga kechikadigan haydovchi. Vaqt faqat
 * kelishilgan tashriflarda tekshiriladi (sanasi bor, soati yo'q reja
 * SQL'da chiqarilgan) va 1 soat zaxira bilan.
 */
export function judgeDriverPunctuality(
  rows: DriverPunctualityRow[],
  t: ThresholdPair = DRIVER_LATE_PCT,
): HealthFinding | null {
  const flagged = rows
    .filter((r) => r.scheduled >= DRIVER_MIN_VISITS)
    .map((r) => ({ ...r, pct: Math.round((r.late / r.scheduled) * 100) }))
    .filter((r) => r.pct >= t.warn)
    .sort((a, b) => b.pct - a.pct);
  if (flagged.length === 0) return null;
  const severity: HealthSeverity = flagged.some((r) => r.pct >= t.crit)
    ? 'critical'
    : 'warning';
  return {
    id: 'driver_punctuality',
    area: 'staff',
    severity,
    title:
      flagged.length === 1
        ? `Haydovchi ${flagged[0].name} mijozga kelishilgan vaqtdan tez-tez kechikyapti`
        : `${flagged.length} ta haydovchi mijozga kelishilgan vaqtdan tez-tez kechikyapti`,
    facts: [
      ...people(
        flagged.map(
          (r) =>
            `${r.name} — ${r.scheduled} ta kelishilgan tashrifdan ${r.late} tasida 1 soatdan ko‘p kechikkan (${r.pct}%)`,
        ),
      ),
      `Oxirgi ${STAFF_WINDOW_DAYS} kun; olib ketish va yetkazish`,
    ],
    action:
      'Haydovchi bilan marshrutni ko‘rib chiqing: buyurtmalar ko‘pmi, yo‘l uzoqmi? Mijozga vaqtni realroq ayting yoki ishni boshqa haydovchiga bo‘ling.',
    href: '/operations/logistics',
  };
}

// ─── Mashinalar ────────────────────────────────────────────────────────────

export type VehicleViolationRow = {
  /** «Damas · 85 A 141 AA». */
  title: string;
  overspeed: number;
  afterHours: number;
  powerCut: number;
};

/**
 * Mashina qoidalari buzilishi (tezlik, ish vaqtidan tashqari yurish) va
 * tracker o'chirilishi — 30 kunda yig'ilgan. Har biri alohida xabar bo'lib
 * kelgan, lekin «qaysi mashina muntazam buzadi?» degan savolga faqat
 * yig'indi javob beradi.
 */
export function judgeVehicleViolations(
  rows: VehicleViolationRow[],
): HealthFinding | null {
  const flagged = rows
    .filter((r) => r.overspeed >= 3 || r.afterHours >= 2 || r.powerCut >= 1)
    .sort(
      (a, b) =>
        b.powerCut * 5 +
        b.afterHours * 2 +
        b.overspeed -
        (a.powerCut * 5 + a.afterHours * 2 + a.overspeed),
    );
  if (flagged.length === 0) return null;
  const critical = flagged.some((r) => r.powerCut >= 2 || r.afterHours >= 3);
  return {
    id: 'vehicle_violations',
    area: 'staff',
    severity: critical ? 'critical' : 'warning',
    title:
      flagged.length === 1
        ? `${flagged[0].title} qoidalarni muntazam buzyapti`
        : `${flagged.length} ta mashinada qoidabuzarlik takrorlanyapti`,
    facts: [
      ...flagged.slice(0, SHOWN).map((r) => {
        const parts = [
          r.overspeed > 0 ? `${r.overspeed} marta tezlik oshgan` : '',
          r.afterHours > 0
            ? `${r.afterHours} marta ish vaqtidan tashqari yurgan`
            : '',
          r.powerCut > 0 ? `${r.powerCut} marta tracker quvvatdan uzilgan` : '',
        ].filter(Boolean);
        return `${r.title} — ${parts.join(', ')}`;
      }),
      `Oxirgi ${STAFF_WINDOW_DAYS} kun`,
    ],
    action:
      'Mashina sahifasida o‘sha kunlarning yo‘lini oching va kim haydaganini ko‘ring; tracker uzilgan bo‘lsa — o‘chirilganmi, tekshiring.',
    href: '/vehicles',
  };
}
