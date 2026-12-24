import { UserRole } from '../../../common/enums';
import { foldText } from './action-text.util';
import { parseWhen, readEither, type SpokenWhen } from './action-when';
import {
  daysToMonthDay,
  parseRepeat,
  type ReminderRepeat,
} from './reminder-rules';

/**
 * O'zi keladigan HISOBOT: «har kuni soat 19 da bugungi tushumni yubor».
 * Eslatmadan farqi — matn emas, o'sha paytdagi RAQAM keladi. Turlar ro'yxati
 * yopiq va raqam modelsiz olinadi (`AssistantReportService`): model har kuni
 * pul sarflardi va raqamni to'qishi mumkin edi (rad etilgan). Sof.
 */
export const REPORT_KINDS = [
  'day_result',
  'yesterday_result',
  'week_result',
  'month_result',
  'plan_today',
  'plan_tomorrow',
  'late_orders',
  'debtors',
  'staff_cash',
  'attendance',
  'requests',
  'approvals',
  'ready_orders',
  'my_tasks',
  'my_pay',
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

const { COMPANY_ADMIN, MANAGER, OPERATOR, CASHIER } = UserRole;
const FIELD = [
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];

/** Shu raqamni ekranda ham ko'radigan rollar; yuborishda QAYTA tekshiriladi. */
export const REPORT_ROLES: Record<ReportKind, UserRole[]> = {
  day_result: [COMPANY_ADMIN, MANAGER],
  yesterday_result: [COMPANY_ADMIN, MANAGER],
  week_result: [COMPANY_ADMIN, MANAGER],
  month_result: [COMPANY_ADMIN, MANAGER],
  plan_today: [COMPANY_ADMIN, MANAGER, OPERATOR],
  plan_tomorrow: [COMPANY_ADMIN, MANAGER, OPERATOR],
  late_orders: [COMPANY_ADMIN, MANAGER, OPERATOR],
  debtors: [COMPANY_ADMIN, CASHIER],
  staff_cash: [COMPANY_ADMIN, CASHIER],
  attendance: [COMPANY_ADMIN, MANAGER],
  requests: [COMPANY_ADMIN, MANAGER, OPERATOR],
  approvals: [COMPANY_ADMIN, MANAGER, OPERATOR, CASHIER],
  ready_orders: [COMPANY_ADMIN, MANAGER, OPERATOR],
  my_tasks: FIELD,
  my_pay: [...FIELD, MANAGER, OPERATOR, CASHIER],
};

export const REPORT_UZ: Record<ReportKind, string> = {
  day_result: 'kunlik natija',
  yesterday_result: 'kechagi natija',
  week_result: 'o‘tgan 7 kun natijasi',
  month_result: 'o‘tgan oy natijasi',
  plan_today: 'bugungi reja',
  plan_tomorrow: 'ertangi reja',
  late_orders: 'kechikkan buyurtmalar',
  debtors: 'qarzdorlar',
  staff_cash: 'xodimlar qo‘lidagi pul',
  attendance: 'davomat',
  requests: 'murojaatlar',
  approvals: 'qaror kutayotgan ishlar',
  ready_orders: 'tayyor buyurtmalar',
  my_tasks: 'mening ishlarim',
  my_pay: 'mening hisobim',
};

export function isReportKind(v: unknown): v is ReportKind {
  return (REPORT_KINDS as readonly unknown[]).includes(v);
}

export function reportsForRole(role: UserRole): ReportKind[] {
  return REPORT_KINDS.filter((k) => REPORT_ROLES[k].includes(role));
}

/** Tartib muhim: «kechikkan xodimlar» — davomat, «kechikkan buyurtmalar» — muddat. */
const KIND_WORDS: Array<[RegExp, ReportKind]> = [
  [
    /maoshim|oyligim|hisobim|ish haqim|моя зарплат|мой счет|my (pay|salary)/u,
    'my_pay',
  ],
  [/ishlarim|vazifalarim|navbatim|мои задач|my (tasks|jobs)/u, 'my_tasks'],
  [
    /davomat|kelmagan(lar)?|kim(lar)? (kelmadi|kechikdi)|kechikkan xodim|посещаемост|attendance/u,
    'attendance',
  ],
  [/ertangi|завтрашн|tomorrow.?s/u, 'plan_tomorrow'],
  [/tasdiq|qaror kut|подтвержд|согласован|approval/u, 'approvals'],
  [/tayyor (buyurtma|bolgan)|готовые заказ|ready orders/u, 'ready_orders'],
  [
    /(haydovchi|xodim)\S* qolidagi|topshirilmagan pul|деньги у (водител|сотрудник)/u,
    'staff_cash',
  ],
  [/qarz|должник|debt/u, 'debtors'],
  [
    /kechikkan|kechikayotgan|muddati otgan|просроч|overdue|late orders/u,
    'late_orders',
  ],
  [/murojaat|javobsiz|обращени|requests/u, 'requests'],
  [/reja|olib (ketish|kelish)|yetkazish|план|plan/u, 'plan_today'],
  [
    /tushum|savdo|natija|hisobot|xulosa|yakun|daromad|chiqim|выручк|итог|отчет|отчёт|revenue|report|results?/u,
    'day_result',
  ],
];

/**
 * Natija QAYSI davrniki — yuborish paytidan. «Har dushanba ertalab hisobot»
 * dushanba soat 9 dagi SHU kun natijasini, ya'ni deyarli nolni yuborardi
 * (rol sinovi, 2026-12-25). Ertalab — kechagi, haftada bir — o'tgan 7 kun,
 * oyda bir — o'tgan oy; kechqurungi kunlik — bugungi.
 */
function periodOf(
  report: ReportKind | null,
  repeat: ReminderRepeat | undefined,
  time: string | undefined,
): ReportKind | null {
  if (report !== 'day_result') return report;
  if (repeat === 'weekly') return 'week_result';
  if (repeat === 'monthly') return 'month_result';
  return repeat && time && time < '12:00' ? 'yesterday_result' : report;
}

const SEND =
  /(?<!\p{L})(yubor|jonat|tashla)|пришли|присыла|отправ|(?<!\p{L})send/u;
const TELL =
  /(?<!\p{L})(ayt|bildir|korsat|xabar (ber|qil)|berib tur)|сообща|показыва|(?<!\p{L})(tell|show)/u;
/** Shart, eslatma va xodimga xabar — bular hisobot emas. */
const OTHER =
  /eslat|напомн|remind|bol(sa|ganda|masa)|dan (kam|oshsa|kop)|если|when|(?<!\p{L})xabar (yubor|yoz)|izoh/u;

export type ReportRequest = SpokenWhen & {
  /** `null` — yuborish so'ralgan, lekin nimaligi ro'yxatda yo'q. */
  report: ReportKind | null;
  repeat?: ReminderRepeat;
  repeatDay?: number;
  unsupportedRepeat?: boolean;
};

/**
 * Takror («har kuni … ayt») yoki aniq vaqt bilan «yubor» bo'lishi shart:
 * «bugungi tushumni ayt» — oddiy savol, hozir javob beriladi.
 */
export function parseReportRequest(
  message: string,
  now = new Date(),
): ReportRequest | null {
  const lower = message.toLowerCase();
  const folded = foldText(message);
  const has = (re: RegExp) => re.test(folded) || re.test(lower);
  if (has(OTHER) || /[:?]/.test(message.replace(/\d:\d/g, ''))) return null;
  if (!has(SEND) && !has(TELL)) return null;
  // Lotin o'zbekchasi `foldText` da, ruscha va inglizcha asl yozuvda.
  const read = (text: string) => {
    const spoken = parseRepeat(text);
    // «Ertangi rejani» dagi «ertangi» — mavzu, vaqt emas.
    const rest = spoken.rest.replace(/ertangi\S*|завтрашн\S*/giu, ' ');
    return { spoken, ...parseWhen(rest, now) };
  };
  const { spoken, when } = readEither(message, read);
  const report = KIND_WORDS.find(([re]) => has(re))?.[1] ?? null;
  if (spoken.unsupported) {
    return report ? { report, unsupportedRepeat: true } : null;
  }
  if (!spoken.repeat && !(has(SEND) && when)) return null;
  // Mavzusiz bir martalik «yubor» — hisobot ekani aniq emas, modelga qoladi.
  if (!report && !spoken.repeat) return null;
  if (spoken.repeat && when?.minutes != null) return null;
  let at: SpokenWhen = when ?? { time: '09:00' };
  if (spoken.repeatDay && at.time) {
    at = {
      time: at.time,
      dayOffset: daysToMonthDay(spoken.repeatDay, at.time, now),
    };
  }
  return {
    ...at,
    report: periodOf(report, spoken.repeat ?? undefined, at.time),
    ...(spoken.repeat ? { repeat: spoken.repeat } : {}),
    ...(spoken.repeatDay ? { repeatDay: spoken.repeatDay } : {}),
  };
}
