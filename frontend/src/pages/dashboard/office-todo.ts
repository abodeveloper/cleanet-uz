import {
  Archive,
  BadgeCheck,
  Banknote,
  CalendarClock,
  ClockAlert,
  Coins,
  Factory,
  HandCoins,
  Inbox,
  MessagesSquare,
  ReceiptText,
  Star,
  TriangleAlert,
  Truck,
  UserRoundX,
} from 'lucide-react';
import { formatNumber } from '@/lib/number-format';
import { formatMoney } from '@/lib/utils';
import type { InsightFinding } from '@/modules/insights';
import type { LogisticsSummary } from '@/modules/operations';
import { joinLabels, joinSentences, lowerFirst, upperFirst } from '@/modules/text/join-text';
import type { TodoRow } from './_components/TodoList';

type T = (key: string, params?: Record<string, string | number>) => string;
const K = 'roleHome.todo';

/** `undefined` — bu odamga tegishli emas yoki hali yuklanmagan: na ish, na «joyida». */
export type OfficeFacts = {
  payday?: { count: number; total: string };
  /** Kassir o'ziga pul so'ragan — faqat rahbar hal qiladi. */
  selfPayouts?: { count: number; total: string };
  /** Xodim yozilgan pulni olmaganini aytgan. */
  unpaid?: number;
  /** Xodim kassir kam qabul qilganiga rozi emas — kimdaligini faqat rahbar aytadi. */
  cashDisputes?: number;
  /** «Topshirdim» bosilgan, kassir bir soatdan beri qabul qilmagan. */
  handedCash?: { count: number; total: string };
  late?: { count: number; oldest: { orderNumber: number | string; days: number } | null };
  leads?: { count: number; waited: string | null };
  /** Tsexda buyum uzoq turib qolgan joylar (`WorkshopOverview.lines[].signals`). */
  workshop?: number;
  /** «Haydovchilar» sahifasidagi muammolar: qanchasi shu odamni kutyapti, qolgani kimda. */
  logistics?: LogisticsSummary & {
    /** Faqat kuzatadi (buyurtma huquqi yo'q menejer): «sizni kutyapti» deyilmaydi. */
    watching?: boolean;
  };
  absent?: { count: number; names: string[] };
  complaints?: number;
  expenses?: { count: number; total: string };
  debtors?: { count: number; total: string };
  intake?: number;
  warehouse?: number;
  quality?: number;
  findings?: InsightFinding[];
};
type Area = Exclude<keyof OfficeFacts, 'findings'>;
/** Qatorda eng muhim shuncha tur nomi bilan, qolgani son bilan. */
const KINDS_SHOWN = 2;

/**
 * Tahlil topgan, lekin shu ro'yxatda JONLI soni bor narsa ikkinchi marta
 * yozilmasin: tahlil soatda bir yangilanadi va yonidagi jonli songa zid chiqardi
 * («668 ta kechikmoqda» va «Hammasi jadval bo'yicha», 2026-12-27).
 */
const COVERED: Record<string, Area> = {
  overdue_open: 'late',
  payroll_overdue: 'payday',
  lead_response: 'leads',
  missed_callbacks: 'leads',
  customer_queues: 'leads',
  debt: 'debtors',
  stuck_stage: 'workshop',
};

/** «Joyida» gapida shuncha soha: undan ko'pi o'qilmaydi. */
const CLEAR_SHOWN = 4;
const CLEAR_ORDER: Area[] = ['late', 'leads', 'workshop', 'logistics', 'warehouse', 'complaints', 'debtors', 'quality', 'absent'];

const countOf = (v: OfficeFacts[Area]) => {
  if (v === undefined || typeof v === 'number') return v;
  return 'count' in v ? v.count : v.yours + v.office + v.field;
};

/** Rahbar va menejerning «Hal qilish kerak» ro'yxati: avval qizili, keyin sarig'i, keyin tahlil topgani. */
export function officeTodo(
  facts: OfficeFacts,
  t: T,
  pageLabel: (href: string) => string,
): { rows: TodoRow[]; clear: string | null } {
  const rows: TodoRow[] = [];
  const add = (key: Area, row: Omit<TodoRow, 'key' | 'title'>) => {
    const count = countOf(facts[key]) ?? 0;
    if (count) rows.push({ key, title: t(`${K}.${key}.title`, { count: formatNumber(count) }), ...row });
  };
  add('selfPayouts', {
    icon: HandCoins,
    tone: 'red',
    text: facts.selfPayouts ? t(`${K}.sum`, { amount: formatMoney(facts.selfPayouts.total) }) : null,
    to: '/payroll/payday',
    action: t('nav.payday'),
  });
  add('unpaid', { icon: HandCoins, tone: 'red', to: '/payroll/payday', action: t('nav.payday') });
  add('cashDisputes', {
    icon: Banknote,
    tone: 'red',
    to: '/cash-handover',
    action: t('nav.cashHandover'),
  });
  add('handedCash', {
    icon: Banknote,
    tone: 'amber',
    text: facts.handedCash ? t(`${K}.handedCash.text`, { amount: formatMoney(facts.handedCash.total) }) : null,
    to: '/cash-handover',
    action: t('nav.cashHandover'),
  });
  add('payday', {
    icon: CalendarClock,
    tone: 'red',
    text: facts.payday ? t(`${K}.payday.text`, { amount: formatMoney(facts.payday.total) }) : null,
    to: '/payroll/payday',
    action: t('nav.payday'),
  });
  add('late', {
    icon: ClockAlert,
    tone: 'red',
    text: facts.late?.oldest
      ? t(`${K}.late.text`, { number: facts.late.oldest.orderNumber, count: facts.late.oldest.days })
      : null,
    to: '/orders?deadline=overdue',
    action: t(`${K}.late.action`),
  });
  const trips = facts.logistics;
  if (trips?.yours) rows.push(logisticsRow(trips, t));
  add('leads', {
    icon: MessagesSquare,
    tone: 'red',
    text: facts.leads?.waited ? t(`${K}.leads.text`, { time: facts.leads.waited }) : null,
    to: '/order-requests/overview',
    action: t('nav.orderRequests'),
  });
  add('workshop', {
    icon: Factory,
    tone: 'red',
    text: t(`${K}.workshop.text`),
    to: '/workshop/overview',
    action: t('roleHome.workshopState'),
  });
  add('absent', {
    icon: UserRoundX,
    tone: 'amber',
    text: facts.absent?.names.join(', '),
    to: '/attendance',
    action: t('nav.attendance'),
  });
  add('complaints', {
    icon: Star,
    tone: 'amber',
    text: t(`${K}.complaints.text`),
    to: '/follow-ups/complaints',
    action: t('nav.callsQuality'),
  });
  add('expenses', {
    icon: ReceiptText,
    tone: 'amber',
    text: facts.expenses ? t(`${K}.sum`, { amount: formatMoney(facts.expenses.total) }) : null,
    to: '/finance/expenses',
    action: t('nav.expenses'),
  });
  add('debtors', {
    icon: Coins,
    tone: 'amber',
    text: facts.debtors ? t(`${K}.sum`, { amount: formatMoney(facts.debtors.total) }) : null,
    to: '/debtors',
    action: t('nav.debtors'),
  });
  add('intake', { icon: Inbox, tone: 'amber', text: t(`${K}.intake.text`), to: '/intake', action: t('nav.intake') });
  add('warehouse', { icon: Archive, tone: 'amber', text: t(`${K}.warehouse.text`), to: '/warehouse', action: t('nav.warehouse') });
  add('quality', {
    icon: BadgeCheck,
    tone: 'amber',
    text: t(`${K}.quality.text`),
    to: '/follow-ups/quality',
    action: t('nav.callsQuality'),
  });
  for (const f of facts.findings ?? []) {
    // Jonli soni bor soha (nol bo'lsa ham) — tahlil gapi eskirgan bo'lishi mumkin.
    const live = COVERED[f.checkId];
    if (f.severity === 'info' || (live && facts[live] !== undefined)) continue;
    const to = f.href ?? '/insights';
    rows.push({
      key: f.id,
      icon: TriangleAlert,
      tone: f.severity === 'critical' ? 'red' : 'amber',
      title: f.title,
      text: f.facts[0],
      to,
      action: pageLabel(to),
    });
  }
  // Uni kutmayapti, lekin «joyida» ham emas: kulrang qator, ishlar soniga kirmaydi.
  if (trips && !trips.yours && trips.office + trips.field) rows.push(logisticsRow(trips, t));
  const names = CLEAR_ORDER.filter((area) => countOf(facts[area]) === 0)
    .slice(0, CLEAR_SHOWN)
    .map((area) => t(`${K}.${area}.clear`));
  const last = names.pop();
  const list = last && names.length ? t('linePage.about.and', { first: names.join(', '), last }) : last;
  return { rows, clear: list ? upperFirst(t('roleHome.clear', { list })) : null };
}

/** Rahbarni kutayotgan ish — kulrang ma'lumot qatorlaridan boshqasi. */
export const waitingRows = (rows: TodoRow[]) => rows.filter((r) => r.tone !== 'none');

/**
 * Logistika — bitta qator (A variant, egasi 2026-12-28): shu odamga aytilgani
 * qizil, qolganini kim hal qilayotgani izohda. Ilgari ikki qator edi («mijoz
 * topilmagan», «yetkazish kechikkan») va muammolarning ko'pi umuman ko'rinmasdi.
 */
function logisticsRow(s: NonNullable<OfficeFacts['logistics']>, t: T): TodoRow {
  const L = `${K}.logistics`;
  const base = { key: 'logistics', icon: Truck, to: '/operations/logistics', action: t('nav.logisticsDrivers') };
  if (!s.yours) {
    return {
      ...base,
      tone: 'none',
      title: t(`${L}.others`, { count: s.office + s.field }),
      text: joinSentences([
        joinLabels([
          s.office ? t(`${L}.atOffice`, { count: s.office }) : null,
          s.field ? t(`${L}.atField`, { count: s.field }) : null,
        ]),
        t(`${L}.noneYours`),
      ]),
    };
  }
  const kindText = (k: LogisticsSummary['kinds'][number]) =>
    t(`operations.logistics.solve.group.${k.kind}.title`, { count: k.count });
  const shown = s.kinds.slice(0, KINDS_SHOWN);
  const more = s.yours - shown.reduce((n, k) => n + k.count, 0);
  const rest = s.office + s.field;
  return {
    ...base,
    tone: 'red',
    title: t(`${L}.${s.watching ? 'watching' : s.raised ? 'raised' : 'title'}`, { count: s.yours }),
    hero: shown[0] && t(`${L}.hero`, { what: lowerFirst(kindText(shown[0])) }),
    text: joinSentences([
      joinLabels([
        ...shown.map(kindText),
        more ? t(`${L}.more`, { count: more }) : null,
      ]),
      rest ? t(s.office ? `${L}.rest` : `${L}.restField`, { count: rest }) : null,
    ]),
  };
}
