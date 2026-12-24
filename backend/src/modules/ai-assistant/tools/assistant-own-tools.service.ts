import { Injectable } from '@nestjs/common';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { resolveDateRange } from '../../../common/utils/date-range.util';
import { formatSom } from '../../../common/utils/money.util';
import {
  orderWindow,
  timeWindowLabel,
  windowDeadline,
  type TimeWindow,
} from '../../../common/utils/time-window.util';
import { AttendanceService } from '../../attendance/attendance.service';
import { VehicleAssignmentService } from '../../driver-tracking/vehicle-assignment.service';
import { ExpensesService } from '../../expenses/expenses.service';
import { EXPENSE_CATEGORY_LABEL_UZ } from '../../notifications/notification-actor';
import { OperationsService } from '../../operations/operations.service';
import { DriverTripService } from '../../orders/driver-trip.service';
import { ReportsService } from '../../reports/reports.service';
import { DECLINE_REASON_UZ } from '../health/lead-health-rules';
import { OrderQueryService } from '../../orders/order-query.service';
import type { DriverTasksQueryDto } from '../../orders/dto/driver-tasks-query.dto';
import { PayrollService } from '../../payroll/payroll.service';
import { RewashOverviewService } from '../../payroll/rewash-overview.service';
import { shiftDay } from '../analytics/business-stats-rules';
import { orderNavLink } from './assistant-nav-links';
import {
  areaOnly,
  clean,
  cleanNote,
  countNames,
  formatMyAttendance,
  formatMyPay,
  formatMyRates,
  minutesText,
  type AttendanceView,
} from './assistant-own-format';
import { businessDateOf, resolveToolRange } from './assistant-period';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolCall,
  AssistantToolParams,
} from './assistant-tool.types';

/** Xodimning O'ZI haqidagi tool'lar. */
export const OWN_TOOL_NAMES = [
  'my_tasks',
  'my_pay',
  'my_rates',
  'my_attendance',
  'my_rewash',
  'my_expenses',
  'my_vehicle',
  'my_leads',
] as const satisfies readonly AssistantDataToolName[];
export type OwnToolName = (typeof OWN_TOOL_NAMES)[number];

export function isOwnTool(name: string): name is OwnToolName {
  return (OWN_TOOL_NAMES as readonly string[]).includes(name);
}

type ToolPayload = { summary: string; links?: AssistantNavLink[] };

type TaskRow = {
  id: string;
  orderNumber: number;
  isUrgent?: boolean;
  notes?: string | null;
  driverNote?: string | null;
  deliveryNotes?: string | null;
  arrivedAt?: Date | null;
  onSiteScheduledAt?: Date | null;
  pickupScheduledAt?: Date | null;
  customer?: { fullName?: string; address?: string | null } | null;
};

const ROWS_MAX = 6;
/** Tabel servisidagi chegara (`TIMESHEET_MAX_DAYS`) dan oshmasin. */
const ATTENDANCE_MAX_DAYS = 62;

export const EXPENSE_STATUS_UZ: Record<string, string> = {
  pending: 'tasdiq kutmoqda',
  approved: 'tasdiqlangan',
  rejected: 'rad etilgan',
};
const PAUSE_UZ: Record<string, string> = {
  fuel: 'yoqilg‘i',
  lunch: 'tushlik',
  repair: 'ta’mir',
  other: 'boshqa sabab',
};
const TODO_UZ: Record<string, string> = {
  wash: 'yuvish',
  pack: 'qadoqlash',
};

const som = (v: unknown) => formatSom(Number(v ?? 0) || 0);

/** Kelishilgan vaqt; o'tib ketgan bo'lsa shu aytiladi — model sanani solishtirmasin. */
function whenText(w: TimeWindow): string | null {
  const label = timeWindowLabel(w);
  const limit = windowDeadline(w);
  return label && limit && limit.getTime() < Date.now()
    ? `${label} (KECHIKKAN)`
    : label;
}

/** «O'tgan oy» → `YYYY-MM`; davr aytilmasa — ekrandagi joriy davr. */
export function payMonthOf(
  params: AssistantToolParams | undefined,
  today: string,
): string | undefined {
  if (params?.dateFrom) return params.dateFrom.slice(0, 7);
  if (params?.period === DateRangePeriod.THIS_MONTH) return today.slice(0, 7);
  if (params?.period !== DateRangePeriod.LAST_MONTH) return undefined;
  return shiftDay(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
}

/**
 * Yuvuvchi, qadoqlovchi, haydovchi va ofis xodimi O'ZI haqida so'raydi:
 * «hozir nima qilay», «qancha oylik oldim», «necha marta kechikdim». Ilgari
 * AI ularga faqat vazifalar SONINI ayta olardi (2026-12-24).
 *
 * Kimligi FAQAT tokendan (`user.userId`): sxemada ism yoki id parametri yo'q,
 * ya'ni model boshqa odamning maoshini so'ray olmaydi. Raqamlar xodimning o'z
 * sahifalari servislaridan. Telefon va aniq uy raqami matnga chiqmaydi.
 */
@Injectable()
export class AssistantOwnToolsService {
  constructor(
    private readonly orderQuery: OrderQueryService,
    private readonly operations: OperationsService,
    private readonly payroll: PayrollService,
    private readonly rewash: RewashOverviewService,
    private readonly attendance: AttendanceService,
    private readonly expenses: ExpensesService,
    private readonly trips: DriverTripService,
    private readonly assignments: VehicleAssignmentService,
    private readonly reports: ReportsService,
  ) {}

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as OwnToolName) {
      case 'my_tasks':
        return this.myTasks(user);
      case 'my_pay':
        return this.myPay(user, call.params);
      case 'my_rates':
        return this.myRates(user);
      case 'my_attendance':
        return this.myAttendance(user, call.params);
      case 'my_rewash':
        return this.myRewash(user, call.params);
      case 'my_expenses':
        return this.myExpenses(user, call.params);
      case 'my_vehicle':
        return this.myVehicle(user);
      case 'my_leads':
        return this.myLeads(user, call.params);
    }
  }

  private myTasks(user: AuthUser): Promise<ToolPayload> {
    if (user.role === UserRole.DRIVER) return this.driverTasks(user);
    if (user.role === UserRole.ON_SITE_WASHER) return this.onSiteTasks(user);
    return this.workshopTasks(user);
  }

  private async stage(
    user: AuthUser,
    phase: DriverTasksQueryDto['phase'],
    stage: DriverTasksQueryDto['stage'],
  ): Promise<{ rows: TaskRow[]; total: number }> {
    const page = await this.orderQuery.findMyDriverTasks(user, {
      page: 1,
      limit: ROWS_MAX,
      phase,
      stage,
    });
    return {
      rows: page.data as unknown as TaskRow[],
      total: page.meta.total,
    };
  }

  private taskLine(o: TaskRow, when: string | null): string {
    const place = areaOnly(o.customer?.address);
    const note = cleanNote(
      [o.driverNote, o.deliveryNotes, o.notes].filter(Boolean).join('; '),
    );
    return [
      `- № ${o.orderNumber}, ${clean(o.customer?.fullName, 30) || 'mijoz ismi yozilmagan'}`,
      place || 'manzil yozilmagan',
      when ? `vaqti: ${when}` : 'vaqti kelishilmagan',
      o.isUrgent ? 'SHOSHILINCH' : '',
      o.arrivedAt ? 'yetib kelgansiz' : '',
      note ? `izoh: ${note}` : '',
    ]
      .filter(Boolean)
      .join(', ');
  }

  private section(
    title: string,
    part: { rows: TaskRow[]; total: number },
    when: (o: TaskRow) => string | null,
  ): string[] {
    if (!part.total) return [];
    const more = part.total - part.rows.length;
    return [
      `${title}: ${part.total} ta`,
      ...part.rows.map((o) => this.taskLine(o, when(o))),
      ...(more > 0 ? [`(yana ${more} ta)`] : []),
    ];
  }

  /** «Hozir» va «Reja» sahifalari bilan bir navbat (`findMyDriverTasks`). */
  private async driverTasks(user: AuthUser): Promise<ToolPayload> {
    const [
      goPickup,
      goDelivery,
      inVan,
      pickups,
      deliveries,
      toWorkshop,
      poolPickup,
      poolDelivery,
    ] = await Promise.all([
      this.stage(user, 'pickup', 'en_route'),
      this.stage(user, 'delivery', 'en_route'),
      this.stage(user, 'delivery', 'in_van'),
      this.stage(user, 'pickup', 'assigned'),
      this.stage(user, 'delivery', 'assigned'),
      this.stage(user, 'pickup', 'in_van'),
      this.stage(user, 'pickup', 'pool'),
      this.stage(user, 'delivery', 'pool'),
    ]);
    const pickup = (o: TaskRow) => whenText(orderWindow(o, 'pickup'));
    const delivery = (o: TaskRow) => whenText(orderWindow(o, 'delivery'));
    const mine = [
      ...this.section('HOZIR yo‘ldasiz, olib kelishga', goPickup, pickup),
      ...this.section('HOZIR yo‘ldasiz, yetkazishga', goDelivery, delivery),
      ...this.section('Mashinada, mijozga yetkazasiz', inVan, delivery),
      ...this.section('Sizga berilgan olib kelishlar', pickups, pickup),
      ...this.section(
        'Sizga berilgan yetkazishlar (tsexdan yuklash kerak)',
        deliveries,
        delivery,
      ),
    ];
    const ordered = [goPickup, goDelivery, inVan, pickups, deliveries].flatMap(
      (p) => p.rows,
    );
    return {
      summary: [
        'Savol bergan xodimning vazifalari (haydovchi, hozirgi holat; tartib — ekrandagi navbat):',
        ...(mine.length ? mine : ['Sizga berilgan ochiq vazifa yo‘q.']),
        toWorkshop.total
          ? `Mashinada, tsexga topshirasiz: ${toWorkshop.total} ta buyurtma (${toWorkshop.rows.map((o) => `№ ${o.orderNumber}`).join(', ')})`
          : '',
        `Umumiy navbatda hech kim olmagan: olib kelish ${poolPickup.total} ta, yetkazish ${poolDelivery.total} ta.`,
        'Aniq uy raqami, telefon va xarita — buyurtma sahifasida (javob ostidagi tugma).',
      ]
        .filter(Boolean)
        .join('\n'),
      links: this.orderLinks(ordered),
    };
  }

  private async onSiteTasks(user: AuthUser): Promise<ToolPayload> {
    const [working, going, assigned, pool] = await Promise.all([
      this.stage(user, 'on_site', 'working'),
      this.stage(user, 'on_site', 'en_route'),
      this.stage(user, 'on_site', 'assigned'),
      this.stage(user, 'on_site', 'pool'),
    ]);
    const when = (o: TaskRow) => {
      const at = o.onSiteScheduledAt ?? o.pickupScheduledAt;
      return at
        ? whenText({ at: new Date(at), end: null, kind: 'exact' })
        : null;
    };
    const mine = [
      ...this.section('HOZIR yuvyapsiz', working, when),
      ...this.section('HOZIR yo‘ldasiz', going, when),
      ...this.section('Sizga berilgan tashriflar', assigned, when),
    ];
    return {
      summary: [
        'Savol bergan xodimning vazifalari (joyida yuvish, hozirgi holat):',
        ...(mine.length ? mine : ['Sizga berilgan ochiq tashrif yo‘q.']),
        `Umumiy navbatda hech kim olmagan: ${pool.total} ta tashrif.`,
        'Aniq uy raqami, telefon va xarita — buyurtma sahifasida (javob ostidagi tugma).',
      ].join('\n'),
      links: this.orderLinks([working, going, assigned].flatMap((p) => p.rows)),
    };
  }

  /** Xodimning o'z bo'lim sahifasi bilan bir hisob (`getMyWorkshop`). */
  private async workshopTasks(user: AuthUser): Promise<ToolPayload> {
    const view = await this.operations.getMyWorkshop(user);
    if (!view.lines.length) {
      return {
        summary:
          'Sizga hozir bironta tsex ishi berilmagan: ish turini (yuvish, qadoqlash, qo‘shimcha ish) rahbar xodim kartasida belgilaydi.',
      };
    }
    const now = Date.now();
    const lines = view.lines.map((l) => {
      const todo = l.todo.map(
        (t) =>
          `${t.count} ta ${t.workName ? clean(t.workName, 30) : (TODO_UZ[t.job] ?? 'ish')}`,
      );
      return `- ${l.name ? `«${clean(l.name, 30)}» bo‘limi` : 'Tsex'}: sizni kutayotgan ${todo.length ? todo.join(', ') : 'ish yo‘q'}; qurimoqda ${l.steps.drying ?? 0} ta; bugun bo‘limda yuvildi ${l.doneToday.wash}, qadoqlandi ${l.doneToday.pack}`;
    });
    type Row = (typeof view.orders)[number];
    const orderLine = (o: Row, mine: 'hand' | 'todo') => {
      const items = o.items.filter((i) => i.mine === mine);
      const due = o.deadlineAt ? new Date(o.deadlineAt).getTime() : null;
      return `- № ${o.orderNumber}${o.isUrgent ? ' (SHOSHILINCH)' : ''}: ${countNames(
        items.map(
          (i) =>
            clean(i.kindName, 24) +
            (i.workName ? ` (${clean(i.workName, 20)})` : ''),
        ),
      )}${
        due
          ? due < now
            ? `, muddati o‘tgan (${minutesText((now - due) / 60_000)})`
            : `, tayyor bo‘lishi kerak: ${businessDateOf(new Date(due))}`
          : ''
      }`;
    };
    const of = (mine: 'hand' | 'todo') =>
      view.orders.filter((o) => o.items.some((i) => i.mine === mine));
    const hand = of('hand');
    const todo = of('todo');
    return {
      summary: [
        'Savol bergan xodimning tsexdagi ishi (hozirgi holat; tartib — avval shoshilinch va muddati yaqin):',
        ...lines,
        hand.length
          ? 'Hozir qo‘lingizda (boshlagansiz):'
          : 'Hozir qo‘lingizda boshlangan ish yo‘q.',
        ...hand.slice(0, ROWS_MAX).map((o) => orderLine(o, 'hand')),
        todo.length
          ? `Navbatda sizni kutayotgan buyurtmalar: ${todo.length} ta`
          : '',
        ...todo.slice(0, ROWS_MAX).map((o) => orderLine(o, 'todo')),
      ]
        .filter(Boolean)
        .join('\n'),
      links: this.orderLinks([
        ...hand.map((o) => ({ id: o.orderId, orderNumber: o.orderNumber })),
        ...todo.map((o) => ({ id: o.orderId, orderNumber: o.orderNumber })),
      ]),
    };
  }

  private orderLinks(
    rows: Array<{ id: string; orderNumber: number }>,
  ): AssistantNavLink[] {
    return rows.slice(0, 4).map((o) => orderNavLink(o.id, o.orderNumber));
  }

  private async myPay(
    user: AuthUser,
    params?: AssistantToolParams,
  ): Promise<ToolPayload> {
    const today = businessDateKey(new Date());
    const view = await this.payroll.getStatement(
      user.userId,
      payMonthOf(params, today),
    );
    return { summary: formatMyPay(view, today) };
  }

  private async myRates(user: AuthUser): Promise<ToolPayload> {
    const plan = await this.payroll.getCompensationPlan(user.userId);
    return { summary: formatMyRates(plan) };
  }

  private async myAttendance(
    user: AuthUser,
    params?: AssistantToolParams,
  ): Promise<ToolPayload> {
    const range = resolveToolRange(params, DateRangePeriod.THIS_MONTH);
    const me = await this.attendance.me(user);
    let history: AttendanceView['history'] = null;
    let label = range.label;
    if (me.tracked) {
      const today = businessDateKey(new Date());
      const dates = resolveDateRange(range.query);
      const end = dates ? businessDateKey(dates.to) : today;
      const to = end > today ? today : end;
      let from = dates ? businessDateKey(dates.from) : shiftDay(today, -29);
      const earliest = shiftDay(to, -(ATTENDANCE_MAX_DAYS - 1));
      if (from < earliest) {
        from = earliest;
        label = `${from} — ${to} (ko‘pi bilan ${ATTENDANCE_MAX_DAYS} kun)`;
      }
      history = await this.attendance.myHistory(user, from, to);
    }
    return {
      summary: formatMyAttendance({ me: me, history }, label),
    };
  }

  private async myRewash(
    user: AuthUser,
    params?: AssistantToolParams,
  ): Promise<ToolPayload> {
    const v = await this.rewash.mine(
      user.userId,
      payMonthOf(params, businessDateKey(new Date())),
    );
    const { me, rule } = v;
    const events = v.events.slice(0, ROWS_MAX).map((e) => {
      const c = e.charges[0];
      return `- ${businessDateOf(new Date(e.returnedAt))}: ${e.orderNumber ? `№ ${e.orderNumber}, ` : ''}${clean(e.serviceName, 30) || 'buyum'}, sabab: ${cleanNote(e.reason, 80) || 'yozilmagan'}${c && c.penalty > 0 ? `, jarima ${som(c.penalty)}` : ', jarimasiz'}${c && c.payBack > 0 ? `, qaytarilgan ish haqi ${som(c.payBack)}` : ''}`;
    });
    return {
      summary: [
        `Sizga qaytgan ishlar (qayta yuvish), ${v.month}: ${me.returns} ta${me.handled ? `, ishlagan buyumlaringiz ${me.handled} ta` : ''}${me.rate != null ? `, qaytish ulushi ${me.rate}%` : ''}.`,
        rule.enabled
          ? `- Jarima qoidasi yoqilgan. Shu oy jarima: ${som(me.penalty)}; qaytarilgan ish haqi: ${som(me.payBack)}.`
          : `- Qayta yuvish uchun jarima o‘chirilgan. Qaytarilgan ish haqi: ${som(me.payBack)}.`,
        me.limit
          ? `- Bepul limit: oxirgi ${me.limit.window} ta ishda ${me.limit.quota} ta qaytish jarimasiz, ${me.limit.used} tasi ishlatilgan.`
          : '',
        ...events,
      ]
        .filter(Boolean)
        .join('\n'),
      links: v.events
        .filter((e) => e.orderNumber != null)
        .slice(0, 3)
        .map((e) => orderNavLink(e.orderId, e.orderNumber!)),
    };
  }

  /** Servis dala xodimiga faqat o'zi yozgan chiqimlarni beradi (`list`). */
  private async myExpenses(
    user: AuthUser,
    params?: AssistantToolParams,
  ): Promise<ToolPayload> {
    const range = resolveToolRange(params, DateRangePeriod.LAST30);
    const page = await this.expenses.list(
      { page: 1, limit: 10, ...range.query },
      user,
    );
    const total = page.meta.total;
    if (!total) {
      return { summary: `Siz yozgan chiqim yo‘q (davr: ${range.label}).` };
    }
    return {
      summary: [
        `Siz yozgan chiqimlar (davr: ${range.label}): ${total} ta.`,
        ...page.data.map((e) => {
          const pocket = e.paidBy === 'employee';
          const back = Number(e.reimbursedAmount) || 0;
          return `- ${businessDateOf(new Date(e.spentAt))}: ${som(e.amount)}, ${EXPENSE_CATEGORY_LABEL_UZ[e.category] ?? e.category}, ${EXPENSE_STATUS_UZ[e.status] ?? e.status}${
            pocket
              ? `, o‘z pulingizdan (${e.reimbursedAt ? 'qaytarilgan' : back > 0 ? `${som(back)} qaytarilgan` : 'hali qaytarilmagan'})`
              : e.awaitingCash
                ? ', kassadan pul berilishi kutilmoqda'
                : ''
          }${e.rejectReason ? `, rad sababi: ${cleanNote(e.rejectReason, 60)}` : ''}`;
        }),
        total > page.data.length ? `(yana ${total - page.data.length} ta)` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  /** «Natijalarim» sahifasi bilan bir hisob — hamkasb ismi berilmaydi. */
  private async myLeads(
    user: AuthUser,
    params?: AssistantToolParams,
  ): Promise<ToolPayload> {
    const range = resolveToolRange(params, DateRangePeriod.LAST30);
    const r = await this.reports.getMyLeadResults(user.userId, range.query);
    const { kpi: k, previous: p, team } = r;
    if (!k.took && !k.contacted && !k.missedCallbacks) {
      return {
        summary: `Sizning murojaatlaringiz (davr: ${range.label}): bironta ham yo‘q.`,
      };
    }
    const rate = (won: number, all: number) =>
      all ? ` (${Math.round((won / all) * 100)}%)` : '';
    return {
      summary: [
        `Sizning murojaatlaringiz (davr: ${range.label}):`,
        `- Olgansiz: ${k.took} ta; gaplashgansiz: ${k.contacted}; buyurtma bo‘ldi: ${k.converted}${rate(k.converted, k.contacted)}, shu buyurtmalar summasi ${som(k.revenue)}.`,
        `- Undan oldingi teng davrda: gaplashgansiz ${p.contacted}, buyurtma ${p.converted}${rate(p.converted, p.contacted)}.`,
        k.medianFirstContactMin != null
          ? `- Odatdagi birinchi javobingiz: ${minutesText(k.medianFirstContactMin)}${team?.medianFirstContactMin != null ? `, jamoada ${minutesText(team.medianFirstContactMin)}` : ''}.`
          : '',
        k.slowReplies ? `- Kech javob berilgan: ${k.slowReplies} ta.` : '',
        k.missedCallbacks
          ? `- O‘tkazib yuborilgan qayta qo‘ng‘iroq: ${k.missedCallbacks} ta.`
          : '- O‘tkazib yuborilgan qayta qo‘ng‘iroq yo‘q.',
        r.declineReasons.length
          ? `- Voz kechish sabablari: ${r.declineReasons
              .slice(0, 4)
              .map(
                (d) =>
                  `${(DECLINE_REASON_UZ as Record<string, string>)[d.reason] ?? 'boshqa'} ${d.count}`,
              )
              .join(', ')}.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  private async myVehicle(user: AuthUser): Promise<ToolPayload> {
    const [car, trip] = await Promise.all([
      this.assignments.mine(user.userId),
      this.trips.peek(user),
    ]);
    const c = car.current;
    const t = trip.trip;
    return {
      summary: [
        c
          ? `Hozirgi mashinangiz: ${clean(c.name, 30)}${c.plateNumber ? ` (${clean(c.plateNumber, 15)})` : ''}, ${businessDateOf(new Date(c.since))} dan beri sizda.`
          : car.vehicles.length
            ? 'Hozir sizga mashina biriktirilmagan. Mashinani «Hozir» sahifasida tanlash mumkin.'
            : 'Korxonada mashina ro‘yxati kiritilmagan.',
        trip.mode === 'plan' || !t
          ? 'Bugun ochiq safar yozuvi yo‘q.'
          : trip.mode === 'returning'
            ? 'Safar: tsexga qaytyapsiz.'
            : trip.mode === 'paused' && t.pause
              ? `Safar: to‘xtagansiz (${PAUSE_UZ[t.pause.reason] ?? 'boshqa sabab'}), yana ${t.pause.minutesLeft} daqiqa rejalangan.`
              : 'Safar: yo‘ldasiz.',
        t?.startedAt
          ? `Safar boshlanganiga ${minutesText((Date.now() - new Date(t.startedAt).getTime()) / 60_000)} bo‘ldi.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }
}
