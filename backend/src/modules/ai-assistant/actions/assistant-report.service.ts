import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../../common/context/tenant.context';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { formatSom } from '../../../common/utils/money.util';
import { AttendanceService } from '../../attendance/attendance.service';
import { CustomersService } from '../../customers/customers.service';
import { OperationsService } from '../../operations/operations.service';
import { OrderRequestsService } from '../../order-requests/order-requests.service';
import { OrdersListQueryDto } from '../../orders/dto/orders-list-query.dto';
import { OrderQueryService } from '../../orders/order-query.service';
import { PaymentsService } from '../../payments/payments.service';
import { PayrollService } from '../../payroll/payroll.service';
import { shiftDay } from '../analytics/business-stats-rules';
import { BusinessStatsService } from '../analytics/business-stats.service';
import { HEALTH_AREAS_BY_ROLE } from '../health/business-health-rules';
import {
  AssistantDeskToolsService,
  pendingPage,
} from '../tools/assistant-desk-tools.service';
import { loadDayPlan, planCounts } from '../tools/day-plan.query';
import { REPORT_ROLES, type ReportKind } from './report-rules';

export type BuiltReport = {
  title: string;
  body: string;
  /** Shablon parametrlari — ilova o'z tilida chizadi (`assistant_report_*`). */
  data: Record<string, string | number>;
  url: string;
};

/** Hisobot ma'lumotining yo'qligi — taklifda aytiladi, yuborishda jim o'tiladi. */
export class ReportUnavailable extends Error {}

const parts = (...list: Array<string | false | null>) =>
  list.filter(Boolean).join(' · ');

/**
 * «O'zi keladigan» hisobot raqami — ekran servislaridan, modelsiz. Cron'dan
 * ham chaqiriladi, shuning uchun korxona konteksti shu yerda ochiladi; rol
 * har safar bazadagi HOZIRGISI bilan tekshiriladi.
 */
@Injectable()
export class AssistantReportService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly stats: BusinessStatsService,
    private readonly orderQuery: OrderQueryService,
    private readonly customers: CustomersService,
    private readonly payments: PaymentsService,
    private readonly attendance: AttendanceService,
    private readonly requests: OrderRequestsService,
    private readonly operations: OperationsService,
    private readonly payroll: PayrollService,
    private readonly desk: AssistantDeskToolsService,
  ) {}

  build(kind: ReportKind, user: AuthUser): Promise<BuiltReport> {
    if (!REPORT_ROLES[kind].includes(user.role)) {
      throw new ReportUnavailable('Bu hisobot sizning rolingizga ochiq emas');
    }
    return TenantContext.run(
      { userId: user.userId, companyId: user.companyId, role: user.role },
      () => this.of(kind, user),
    );
  }

  private of(kind: ReportKind, user: AuthUser): Promise<BuiltReport> {
    const today = businessDateKey(new Date());
    switch (kind) {
      case 'day_result':
        return this.dayResult(user, today);
      case 'yesterday_result': {
        const day = shiftDay(today, -1);
        return this.periodResult(user, day, day, 'Kechagi natija');
      }
      case 'week_result':
        return this.periodResult(
          user,
          shiftDay(today, -7),
          shiftDay(today, -1),
          'O‘tgan 7 kun natijasi',
        );
      case 'month_result': {
        const last = shiftDay(`${today.slice(0, 7)}-01`, -1);
        return this.periodResult(
          user,
          `${last.slice(0, 7)}-01`,
          last,
          'O‘tgan oy natijasi',
        );
      }
      case 'plan_today':
        return this.plan(user, today, 'Bugungi reja');
      case 'plan_tomorrow':
        return this.plan(user, shiftDay(today, 1), 'Ertangi reja');
      case 'late_orders':
        return this.lateOrders();
      case 'debtors':
        return this.debtors();
      case 'staff_cash':
        return this.staffCash();
      case 'attendance':
        return this.attendanceToday(user);
      case 'requests':
        return this.openRequests();
      case 'approvals':
        return this.approvals(user);
      case 'ready_orders':
        return this.readyOrders(user);
      case 'my_tasks':
        return this.myTasks(user);
      case 'my_pay':
        return this.myPay(user);
    }
  }

  private async dayResult(user: AuthUser, today: string): Promise<BuiltReport> {
    const [d] = await this.stats.range(user.companyId!, today, today);
    if (!d) throw new ReportUnavailable('Bugungi raqamlar hali yo‘q');
    // Pul — faqat rahbarga, «Tahlil» sahifasi bilan bir qoida.
    const money = (HEALTH_AREAS_BY_ROLE[user.role] ?? []).includes('money');
    return {
      title: `Bugungi natija: ${d.ordersCreated} ta yangi buyurtma`,
      body: parts(
        `Yopilgan: ${d.ordersCompleted} ta`,
        money && `Tushum: ${formatSom(d.revenue)}`,
        money && `Chiqim: ${formatSom(d.expenses)}`,
      ),
      data: {
        created: d.ordersCreated,
        closed: d.ordersCompleted,
        ...(money ? { revenueSum: d.revenue, expenseSum: d.expenses } : {}),
      },
      url: '/insights',
    };
  }

  /** Tugagan davr — kunlik qatorlar yig'indisi, bugun kirmaydi. */
  private async periodResult(
    user: AuthUser,
    from: string,
    to: string,
    name: string,
  ): Promise<BuiltReport> {
    const days = await this.stats.range(user.companyId!, from, to);
    if (!days.length)
      throw new ReportUnavailable('Bu davr raqamlari hali yo‘q');
    const sum = (pick: (d: (typeof days)[number]) => number) =>
      days.reduce((n, d) => n + Number(pick(d) ?? 0), 0);
    const created = sum((d) => d.ordersCreated);
    const closed = sum((d) => d.ordersCompleted);
    const money = (HEALTH_AREAS_BY_ROLE[user.role] ?? []).includes('money');
    const revenue = sum((d) => d.revenue);
    const expenses = sum((d) => d.expenses);
    return {
      title: `${name}: ${created} ta yangi buyurtma`,
      body: parts(
        `Yopilgan: ${closed} ta`,
        money && `Tushum: ${formatSom(revenue)}`,
        money && `Chiqim: ${formatSom(expenses)}`,
      ),
      data: {
        created,
        closed,
        ...(money ? { revenueSum: revenue, expenseSum: expenses } : {}),
      },
      url: '/insights',
    };
  }

  private async plan(
    user: AuthUser,
    day: string,
    name: string,
  ): Promise<BuiltReport> {
    const { pickups, deliveries, visits } = planCounts(
      await loadDayPlan(this.db, user.companyId!, day),
    );
    const count = pickups + deliveries + visits;
    return {
      title: `${name}: ${count} ta manzil`,
      body: parts(
        `Olib kelish: ${pickups} ta`,
        `Yetkazish: ${deliveries} ta`,
        `Joyida yuvish: ${visits} ta`,
      ),
      data: { count, pickups, deliveries, visits },
      url: '/operations/logistics',
    };
  }

  private async lateOrders(): Promise<BuiltReport> {
    const page = await this.orderQuery.findAll(
      Object.assign(new OrdersListQueryDto(), {
        page: 1,
        limit: 5,
        open: true,
        deadline: 'overdue',
      }),
    );
    const count = page.meta.total;
    const numbers = (page.data as Array<{ orderNumber: number }>)
      .map((o) => `№\u00a0${o.orderNumber}`)
      .join(', ');
    return {
      title: `Kechikkan buyurtmalar: ${count} ta`,
      body: numbers ? `Birinchi navbatda: ${numbers}` : '',
      data: { count, ...(numbers ? { numbers } : {}) },
      url: '/orders?deadline=overdue',
    };
  }

  private async debtors(): Promise<BuiltReport> {
    const d = await this.customers.getDebtorsSummary();
    return {
      title: `Qarzdorlar: ${d.debtorCount} ta mijoz`,
      body: parts(
        `Jami qarz: ${formatSom(Number(d.totalDebt))}`,
        `Muddati o‘tgan: ${d.overdueCount} ta`,
      ),
      data: {
        count: d.debtorCount,
        debtSum: Number(d.totalDebt),
        lateCount: d.overdueCount,
      },
      url: '/debtors',
    };
  }

  private async staffCash(): Promise<BuiltReport> {
    const rows = await this.payments.findPendingHandovers();
    const sum = rows.reduce((s, p) => s + Number(p.amount), 0);
    const count = new Set(rows.map((p) => p.collectedById)).size;
    return {
      title: `Xodimlar qo‘lida topshirilmagan pul: ${formatSom(sum)}`,
      body: `Xodimlar soni: ${count} ta`,
      data: { cashSum: sum, count },
      url: '/cash-handover',
    };
  }

  private async attendanceToday(user: AuthUser): Promise<BuiltReport> {
    const board = await this.attendance.today(user.companyId!);
    if (!board.enabled) {
      throw new ReportUnavailable('Korxonada davomat yuritilmaydi');
    }
    const s = board.summary;
    return {
      title: `Davomat: ${s.arrived} kishi keldi`,
      body: parts(`Kechikkan: ${s.late} kishi`, `Kelmagan: ${s.absent} kishi`),
      data: { arrived: s.arrived, lateCount: s.late, absent: s.absent },
      url: '/attendance',
    };
  }

  private async openRequests(): Promise<BuiltReport> {
    const c = await this.requests.counts();
    return {
      title: `Ochiq murojaatlar: ${c.open} ta`,
      body: `Hozir qilinadigani: ${c.due} ta`,
      data: { count: c.open, due: c.due },
      url: '/order-requests',
    };
  }

  /** Yuboriladigan son — «Mendan nima kutilyapti?» javobi bilan bir xil. */
  private async approvals(user: AuthUser): Promise<BuiltReport> {
    const groups = await this.desk.pendingGroups(user);
    const count = groups.reduce((s, g) => s + g.count, 0);
    const money = groups
      .filter((g) => g.sum != null)
      .reduce((s, g) => s + g.count, 0);
    const first = groups[0]?.key;
    return {
      title: `Qaroringizni kutayotgan ishlar: ${count} ta`,
      body: parts(
        `Pul bo‘yicha: ${money} ta`,
        `Boshqalari: ${count - money} ta`,
      ),
      data: { count, moneyCount: money, otherCount: count - money },
      url: first ? pendingPage(first) : '/',
    };
  }

  private async readyOrders(user: AuthUser): Promise<BuiltReport> {
    const c = await this.orderQuery.getOperatorReadyCounts(user);
    return {
      title: `Tayyor, vaqti kelishilmagan buyurtmalar: ${c.unscheduled} ta`,
      body: `Vaqti kelishilgan: ${c.scheduled} ta`,
      data: { count: c.unscheduled, scheduled: c.scheduled },
      url: '/ready-orders',
    };
  }

  private async myTasks(user: AuthUser): Promise<BuiltReport> {
    if (user.role === UserRole.DRIVER) {
      const [a, b, c, d, e] = await Promise.all([
        this.orderQuery.countDriverTasks(user.userId, 'pickup', 'en_route'),
        this.orderQuery.countDriverTasks(user.userId, 'pickup', 'assigned'),
        this.orderQuery.countDriverTasks(user.userId, 'delivery', 'en_route'),
        this.orderQuery.countDriverTasks(user.userId, 'delivery', 'in_van'),
        this.orderQuery.countDriverTasks(user.userId, 'delivery', 'assigned'),
      ]);
      const pickups = a + b;
      const deliveries = c + d + e;
      return {
        title: `Sizdagi ishlar: ${pickups + deliveries} ta`,
        body: parts(
          `Olib kelish: ${pickups} ta`,
          `Yetkazish: ${deliveries} ta`,
        ),
        data: { count: pickups + deliveries, pickups, deliveries },
        url: '/tasks',
      };
    }
    let count: number;
    let url = '/';
    if (user.role === UserRole.ON_SITE_WASHER) {
      const stages = await Promise.all(
        (['assigned', 'en_route', 'working'] as const).map((stage) =>
          this.orderQuery.findMyDriverTasks(user, {
            phase: 'on_site',
            stage,
            page: 1,
            limit: 1,
          } as never),
        ),
      );
      count = stages.reduce((s, p) => s + p.meta.total, 0);
      url = '/tasks';
    } else {
      const view = await this.operations.getMyWorkshop(user);
      count = view.orders
        .flatMap((o) => o.items)
        .filter((i) => i.mine !== null).length;
    }
    return {
      title: `Sizdagi ishlar: ${count} ta`,
      // Bo'sh: zaxira matn o'zbekcha, ruscha ilovada ham shundayligicha chiqardi.
      body: '',
      data: { count },
      url,
    };
  }

  private async myPay(user: AuthUser): Promise<BuiltReport> {
    const s = await this.payroll.getStatement(user.userId);
    const next = s.payout?.nextDay ?? null;
    return {
      title: `Hisobingizdagi qoldiq: ${formatSom(s.balance)}`,
      body: parts(
        `Shu davrda berilgan: ${formatSom(s.totals.paid)}`,
        next && `Keyingi to‘lov kuni: ${next.split('-').reverse().join('.')}`,
      ),
      data: {
        balanceSum: s.balance,
        paidSum: s.totals.paid,
        ...(next ? { nextDay: next } : {}),
      },
      url: '/my-account',
    };
  }
}
