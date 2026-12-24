import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../../common/permissions/action-permissions';
import { CompanyPermissionsService } from '../../../common/services/company-permissions.service';
import { resolveDateRange } from '../../../common/utils/date-range.util';
import { formatSom } from '../../../common/utils/money.util';
import { CustomerGiftsService } from '../../bonus/customer-gifts.service';
import { CustomersService } from '../../customers/customers.service';
import { ExpensesService } from '../../expenses/expenses.service';
import { MoneyPlacesService } from '../../ledger/money-places.service';
import {
  EXPENSE_CATEGORY_LABEL_UZ,
  PENALTY_TYPE_LABEL_UZ,
} from '../../notifications/notification-actor';
import { OperationsService } from '../../operations/operations.service';
import { OrderQueryService } from '../../orders/order-query.service';
import { WaiverRequestsService } from '../../payments/waiver-requests.service';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import { OrdersListQueryDto } from '../../orders/dto/orders-list-query.dto';
import { shortStamp } from './assistant-explore-tools.service';
import { sinceText } from '../health/business-health-rules';
import { clean, cleanNote } from './assistant-own-format';
import { customerNavLink, orderNavLink } from './assistant-nav-links';
import { resolveToolRange } from './assistant-period';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolCall,
} from './assistant-tool.types';

export const DESK_TOOL_NAMES = [
  'approvals_pending',
  'ready_orders',
  'my_recent_actions',
  'orders_by_month',
  'workshop_now',
  'customer_bonus',
  'staff_penalties',
] as const satisfies readonly AssistantDataToolName[];
export type DeskToolName = (typeof DESK_TOOL_NAMES)[number];

export function isDeskTool(name: string): name is DeskToolName {
  return (DESK_TOOL_NAMES as readonly string[]).includes(name);
}

type ToolPayload = { summary: string; links?: AssistantNavLink[] };

/** Bitta turdagi qaror kutayotgan ishlar: soni, puli, namunalari, sahifasi. */
export type PendingGroup = {
  key:
    | 'expenses'
    | 'waivers'
    | 'handovers'
    | 'transfers'
    | 'attendance'
    | 'vehicles'
    | 'returns';
  title: string;
  count: number;
  sum?: number;
  rows: string[];
};

/** `assistant_action_uses.type` → nima bo'lgani. */
const ACTION_DONE_UZ: Record<string, string> = {
  create_order_draft: 'Buyurtma ochildi:',
  cancel_order: 'Buyurtma bekor qilindi:',
  record_expense: 'Chiqim yozildi',
  receive_debt: 'Qarz to‘lovi qabul qilindi',
  send_pay_link: 'To‘lov havolasi yuborildi',
  lead_outcome: 'Murojaat natijasi yozildi',
};

const MONTHS_UZ =
  'yanvar fevral mart aprel may iyun iyul avgust sentabr oktabr noyabr dekabr'.split(
    ' ',
  );
/** «2026-12» → «dekabr 2026». */
const monthUz = (m: string): string =>
  `${MONTHS_UZ[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;

const ROWS_MAX = 5;
const READY_MAX = 12;
const HOUR = 3_600_000;

const ago = (at: Date | string) => {
  const hours = (Date.now() - new Date(at).getTime()) / HOUR;
  return hours < 1 ? 'bir soat ichida' : sinceText(hours);
};

/** Har guruhning ekrani — javob ostidagi tugma va hisobot xabari shu yerga olib boradi. */
const PAGES: Record<PendingGroup['key'], AssistantNavLink> = {
  expenses: { kind: 'page', label: 'Chiqim', href: '/finance/expenses' },
  waivers: { kind: 'page', label: 'Kechishlar', href: '/finance/waivers' },
  handovers: {
    kind: 'page',
    label: 'To‘lov qabul qilish',
    href: '/cash-handover',
  },
  transfers: { kind: 'page', label: 'Kassalar', href: '/finance/cashboxes' },
  attendance: { kind: 'page', label: 'Davomat', href: '/attendance' },
  vehicles: { kind: 'page', label: 'Mashinalar', href: '/vehicles' },
  returns: { kind: 'page', label: 'Logistika', href: '/operations/logistics' },
};
export const pendingPage = (key: PendingGroup['key']) => PAGES[key].href;

/** «Nima mendan qaror kutyapti», «nima tayyor», «tsexda kim nima qilyapti». */
@Injectable()
export class AssistantDeskToolsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly permissions: CompanyPermissionsService,
    private readonly expenses: ExpensesService,
    private readonly waivers: WaiverRequestsService,
    private readonly moneyPlaces: MoneyPlacesService,
    private readonly orderQuery: OrderQueryService,
    private readonly operations: OperationsService,
    private readonly customers: CustomersService,
    private readonly gifts: CustomerGiftsService,
  ) {}

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as DeskToolName) {
      case 'approvals_pending':
        return this.approvalsPending(user);
      case 'ready_orders':
        return this.readyOrders(user);
      case 'my_recent_actions':
        return this.recentActions(user);
      case 'orders_by_month':
        return this.ordersByMonth(user);
      case 'workshop_now':
        return this.workshopNow(user);
      case 'customer_bonus':
        return this.customerBonus(call);
      case 'staff_penalties':
        return this.staffPenalties(user, call);
    }
  }

  /** Ochilgan oyi bo'yicha (Toshkent vaqti); bo'linma buyurtmalar sanalmaydi. */
  private async ordersByMonth(user: AuthUser): Promise<ToolPayload> {
    const rows = await this.db.query<
      {
        month: string;
        created: number;
        completed: number;
        cancelled: number;
        first_orders: number;
      }[]
    >(
      `SELECT to_char(o.created_at + interval '5 hours', 'YYYY-MM') AS month,
              COUNT(*)::int AS created,
              COUNT(*) FILTER (WHERE o.status = 'completed')::int AS completed,
              COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled,
              COUNT(*) FILTER (WHERE NOT EXISTS (
                SELECT 1 FROM orders p
                 WHERE p.company_id = o.company_id AND p.customer_id = o.customer_id
                   AND p.parent_order_id IS NULL AND p.created_at < o.created_at))::int AS first_orders
         FROM orders o
        WHERE o.company_id = $1 AND o.parent_order_id IS NULL
          AND o.created_at >= date_trunc('month', now() + interval '5 hours') - interval '11 months 5 hours'
        GROUP BY 1 ORDER BY 1`,
      [user.companyId],
    );
    if (!rows.length) return { summary: 'Oxirgi 12 oyda buyurtma yo‘q.' };
    const best = [...rows].sort((a, b) => b.created - a.created)[0];
    return {
      summary: [
        'Buyurtmalar OCHILGAN oyi bo‘yicha (oxirgi 12 oy; ro‘yxatda yo‘q oyda buyurtma bo‘lmagan):',
        ...rows.map(
          (r) =>
            `- ${monthUz(r.month)}: ${r.created} ta ochilgan, shundan yopilgan ${r.completed}, bekor bo‘lgan ${r.cancelled}, birinchi marta kelgan mijoz ${r.first_orders}`,
        ),
        rows.length > 1
          ? `Eng ko‘pi: ${monthUz(best.month)}, ${best.created} ta.`
          : '',
        'Oxirgi oy hali tugamagan bo‘lishi mumkin.',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  }

  /**
   * «Yaratildimi?» — bazadan. AI kartasi izi (`assistant_action_uses`) va
   * oxirgi buyurtmalar: qo'lda ochilgani yoki boshqa suhbatdagi karta ham
   * topilsin.
   */
  private async recentActions(user: AuthUser): Promise<ToolPayload> {
    const [uses, latest] = await Promise.all([
      this.db.query<
        {
          type: string;
          ref_id: string | null;
          created_at: Date;
          order_number: number | null;
          full_name: string | null;
        }[]
      >(
        `SELECT u.type, u.ref_id, u.created_at, o.order_number, c.full_name
           FROM assistant_action_uses u
           LEFT JOIN orders o ON o.id::text = u.ref_id AND o.company_id = u.company_id
           LEFT JOIN customers c ON c.id = o.customer_id
          WHERE u.company_id = $1 AND u.user_id = $2
            AND u.created_at > now() - interval '24 hours'
          ORDER BY u.created_at DESC LIMIT 6`,
        [user.companyId, user.userId],
      ),
      this.orderQuery.findAll(
        Object.assign(new OrdersListQueryDto(), {
          page: 1,
          limit: 3,
          sortBy: 'createdAt',
          sortOrder: 'DESC',
        }),
      ),
    ]);
    const rows = latest.data as Array<{
      id: string;
      orderNumber: number;
      status: string;
      createdAt: Date;
      customer?: { fullName?: string } | null;
    }>;
    return {
      summary: [
        uses.length
          ? 'Savol bergan xodim oxirgi 24 soatda AI kartasi orqali tasdiqlab BAJARGAN amallar (yangisi birinchi):'
          : 'Oxirgi 24 soatda AI kartasi orqali buyurtma, pul yoki murojaat amali TASDIQLANMAGAN (karta chiqqan bo‘lsa ham, «Bajarish» bosilmaguncha hech narsa yozilmaydi).',
        ...uses.map(
          (u) =>
            `- ${ACTION_DONE_UZ[u.type] ?? 'Amal bajarildi'}${u.order_number ? ` № ${u.order_number}` : ''}${u.full_name ? `, mijoz ${clean(u.full_name, 40)}` : ''}, ${shortStamp(u.created_at)}`,
        ),
        rows.length ? 'Korxonada eng oxirgi ochilgan buyurtmalar:' : '',
        ...rows.map(
          (o) =>
            `- № ${o.orderNumber}, mijoz ${clean(o.customer?.fullName, 40) || 'yozilmagan'}, holat: ${ORDER_STAGE_LABEL_UZ[o.status] ?? o.status}, ochilgan ${shortStamp(o.createdAt)}`,
        ),
        'Shoshilinch qilish, haydovchi tayinlash, vaqt ko‘chirish kabi amallar bu ro‘yxatda yo‘q — ularning natijasi suhbatdagi karta yonida yozilgan.',
      ]
        .filter(Boolean)
        .join('\n'),
      links: rows.slice(0, 2).map((o) => orderNavLink(o.id, o.orderNumber)),
    };
  }

  private async approvalsPending(user: AuthUser): Promise<ToolPayload> {
    const groups = await this.pendingGroups(user);
    if (!groups.length) {
      return {
        summary:
          'Savol bergan xodimdan qaror kutayotgan ish yo‘q (faqat uning huquqi yetadigan so‘rovlar tekshirildi).',
      };
    }
    return {
      summary: [
        `Savol bergan xodimdan qaror kutyapti: jami ${groups.reduce((s, g) => s + g.count, 0)} ta.`,
        ...groups.flatMap((g) => [
          `${g.title}: ${g.count} ta${g.sum != null ? `, jami ${formatSom(g.sum)}` : ''} (sahifasi: ${PAGES[g.key].label})`,
          ...g.rows.map((r) => `- ${r}`),
          g.count > g.rows.length ? `(yana ${g.count - g.rows.length} ta)` : '',
        ]),
      ]
        .filter(Boolean)
        .join('\n'),
      links: groups.slice(0, 4).map((g) => PAGES[g.key]),
    };
  }

  /**
   * Har guruh o'z ekranining huquqi bilan: kassir davomat qarorini, operator
   * kechishni ko'rmaydi. Faqat O'QIYDI — `findPendingHandovers` eski to'lovni
   * yo'l-yo'lakay tuzatib yozadi, shuning uchun topshirish SQL bilan sanaladi.
   */
  async pendingGroups(user: AuthUser): Promise<PendingGroup[]> {
    const companyId = user.companyId!;
    const can = (action: Parameters<CompanyPermissionsService['can']>[3]) =>
      this.permissions.can(companyId, user.userId, user.role, action);
    const owner = user.role === UserRole.COMPANY_ADMIN;
    const manager = user.role === UserRole.MANAGER;
    const holdsMoney = owner || user.role === UserRole.CASHIER;
    const [mayAttendance, mayVehicle, mayReturn] = await Promise.all([
      owner || (manager && can(COMPANY_ACTIONS.MANAGER_ATTENDANCE)),
      can(COMPANY_ACTIONS.VEHICLE_MANAGE),
      owner ||
        user.role === UserRole.OPERATOR ||
        (manager && can(COMPANY_ACTIONS.MANAGER_ORDERS)),
    ]);
    const groups = await Promise.all([
      this.pendingExpenses(user),
      holdsMoney ? this.pendingWaivers() : null,
      holdsMoney ? this.pendingHandovers(companyId) : null,
      holdsMoney ? this.pendingTransfers(user) : null,
      mayAttendance ? this.pendingAttendance(user) : null,
      mayVehicle ? this.pendingVehicles(companyId) : null,
      mayReturn ? this.pendingReturns(companyId) : null,
    ]);
    return groups.filter((g): g is PendingGroup => !!g && g.count > 0);
  }

  /** Faqat SHU odam hal qila oladigani: kassadagi pulni uni ushlab turgan odam. */
  private async pendingExpenses(user: AuthUser): Promise<PendingGroup> {
    const all = await this.expenses.listDecidable(user);
    return {
      key: 'expenses',
      title: 'Chiqim tasdig‘i',
      count: all.length,
      sum: all.reduce((s, e) => s + e.amount, 0),
      rows: all
        .slice(0, ROWS_MAX)
        .map(
          (e) =>
            `${formatSom(e.amount)}, ${EXPENSE_CATEGORY_LABEL_UZ[e.category] ?? 'boshqa'}, yozgan: ${clean(e.byName, 30) || 'noma’lum'}, ${ago(e.spentAt)}${e.note ? `, izoh: ${cleanNote(e.note, 60)}` : ''}`,
        ),
    };
  }

  private async pendingWaivers(): Promise<PendingGroup> {
    const all = await this.waivers.findPendingRequests();
    return {
      key: 'waivers',
      title: 'Kechish so‘rovi (mijozdan olinmaydigan pul)',
      count: all.length,
      sum: all.reduce((s, r) => s + Number(r.amount), 0),
      rows: all
        .slice(0, ROWS_MAX)
        .map(
          (r) =>
            `№\u00a0${r.orderNumber ?? '?'}: ${formatSom(Number(r.amount))}, so‘ragan: ${clean(r.requestedByName, 30) || 'noma’lum'}, ${ago(r.createdAt)}${r.reason ? `, sababi: ${cleanNote(r.reason, 60)}` : ''}`,
        ),
    };
  }

  private async pendingHandovers(companyId: string): Promise<PendingGroup> {
    const rows = await this.db.query<
      { name: string | null; n: string; sum: string; since: Date }[]
    >(
      `SELECT u.full_name AS name, COUNT(*) AS n, SUM(p.amount) AS sum,
              MIN(p.created_at) AS since
         FROM payments p LEFT JOIN users u ON u.id = p.collected_by_id
        WHERE p.company_id = $1 AND p.status = 'pending'
          AND p.external_provider IS NULL
        GROUP BY u.id, u.full_name ORDER BY SUM(p.amount) DESC`,
      [companyId],
    );
    return {
      key: 'handovers',
      title: 'Xodim yig‘gan, kassaga qabul qilinmagan to‘lovlar',
      count: rows.reduce((s, r) => s + Number(r.n), 0),
      sum: rows.reduce((s, r) => s + Number(r.sum), 0),
      rows: rows
        .slice(0, ROWS_MAX)
        .map(
          (r) =>
            `${clean(r.name, 30) || 'noma’lum'}: ${formatSom(Number(r.sum))}, ${r.n} ta to‘lov, eng eskisi ${ago(r.since)}`,
        ),
    };
  }

  private async pendingTransfers(user: AuthUser): Promise<PendingGroup> {
    const all = (await this.moneyPlaces.listTransfers(user, 'pending')).filter(
      (t) => t.canConfirm,
    );
    return {
      key: 'transfers',
      title: 'Kassalar orasidagi o‘tkazma (qabul qilish kerak)',
      count: all.length,
      sum: all.reduce((s, t) => s + Number(t.amount), 0),
      rows: all
        .slice(0, ROWS_MAX)
        .map(
          (t) =>
            `${formatSom(Number(t.amount))}, yuborgan: ${clean(t.createdByName, 30) || 'noma’lum'}, ${ago(t.createdAt)}`,
        ),
    };
  }

  private async pendingAttendance(user: AuthUser): Promise<PendingGroup> {
    // O'z yozuviga hech kim qaror bera olmaydi (`assertNotOwnRecord`).
    const rows = await this.db.query<{ name: string; day: string }[]>(
      `SELECT u.full_name AS name, to_char(r.work_date, 'DD.MM') AS day
         FROM attendance_records r JOIN users u ON u.id = r.user_id
         JOIN companies c ON c.id = r.company_id
        WHERE r.company_id = $1 AND r.review_status = 'pending'
          AND r.user_id <> $2 AND c.attendance_enabled
        ORDER BY r.work_date DESC`,
      [user.companyId, user.userId],
    );
    return {
      key: 'attendance',
      title: 'Davomat: joyi shubhali belgilash',
      count: rows.length,
      rows: rows
        .slice(0, ROWS_MAX)
        .map((r) => `${clean(r.name, 30)}, ${r.day} kuni`),
    };
  }

  private async pendingVehicles(companyId: string): Promise<PendingGroup> {
    const rows = await this.db.query<
      { car: string; name: string; at: Date; note: string | null }[]
    >(
      `SELECT v.name AS car, u.full_name AS name, h.created_at AS at, h.note
         FROM vehicle_handover_requests h
         JOIN vehicles v ON v.id = h.vehicle_id
         JOIN users u ON u.id = h.requester_id
        WHERE h.company_id = $1 AND h.status = 'pending' AND h.expires_at > now()
        ORDER BY h.created_at`,
      [companyId],
    );
    return {
      key: 'vehicles',
      title: 'Mashina so‘rovi',
      count: rows.length,
      rows: rows
        .slice(0, ROWS_MAX)
        .map(
          (r) =>
            `${clean(r.name, 30)} «${clean(r.car, 30)}» mashinasini so‘rayapti, ${ago(r.at)}${r.note ? `, izoh: ${cleanNote(r.note, 60)}` : ''}`,
        ),
    };
  }

  private async pendingReturns(companyId: string): Promise<PendingGroup> {
    const rows = await this.db.query<
      { n: number; name: string; at: Date; note: string | null }[]
    >(
      `SELECT o.order_number AS n, u.full_name AS name, r.created_at AS at, r.note
         FROM order_return_requests r
         JOIN orders o ON o.id = r.order_id
         JOIN users u ON u.id = r.driver_id
        WHERE r.company_id = $1 AND r.resolved_at IS NULL
          AND o.status NOT IN ('completed', 'cancelled')
        ORDER BY r.created_at`,
      [companyId],
    );
    return {
      key: 'returns',
      title: 'Haydovchi buyurtmani qaytarmoqchi',
      count: rows.length,
      rows: rows
        .slice(0, ROWS_MAX)
        .map(
          (r) =>
            `№\u00a0${r.n}, haydovchi ${clean(r.name, 30)}, ${ago(r.at)}${r.note ? `, izoh: ${cleanNote(r.note, 60)}` : ''}`,
        ),
    };
  }

  /** «Tayyor buyurtmalar» sahifasining o'zi: vaqt kelishilmagan va kelishilgan. */
  private async readyOrders(user: AuthUser): Promise<ToolPayload> {
    const [waiting, counts] = await Promise.all([
      this.orderQuery.findOperatorReadyQueue(
        { page: 1, limit: READY_MAX, scheduled: 'unscheduled' },
        user,
      ),
      this.orderQuery.getOperatorReadyCounts(user),
    ]);
    const total = waiting.meta.total;
    return {
      summary: [
        total
          ? `Tayyor, lekin mijoz bilan yetkazish vaqti KELISHILMAGAN: ${total} ta (shu mijozlarga qo‘ng‘iroq qilish kerak).`
          : 'Tayyor bo‘lib, yetkazish vaqti kelishilmagan buyurtma yo‘q.',
        ...waiting.data.map((o) => {
          const due =
            Number(o.totalAmount) -
            Number(o.paidAmount) -
            Number(o.waivedAmount);
          return `- № ${o.orderNumber}${o.isUrgent ? ' (SHOSHILINCH)' : ''}, ${clean(o.customer?.fullName, 30) || 'mijoz ismi yozilmagan'}${o.readyAt ? `, tayyor bo‘lgan: ${ago(o.readyAt)}` : ''}, ${due > 0 ? `olinadigan pul ${formatSom(due)}` : 'to‘langan'}`;
        }),
        total > waiting.data.length
          ? `(yana ${total - waiting.data.length} ta)`
          : '',
        `Vaqti kelishilgan, yetkazishni kutyapti: ${counts.scheduled} ta.`,
        counts.dispatchCustomer
          ? `Mijoz o‘zi olib ketadigan: ${counts.dispatchCustomer} ta.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      links: waiting.data
        .slice(0, 4)
        .map((o) => orderNavLink(o.id, o.orderNumber)),
    };
  }

  /** «Buyumlar» sahifasi bilan bir hisob: hozir kimning qo'lida nima bor. */
  private async workshopNow(user: AuthUser): Promise<ToolPayload> {
    const { items, lines } = await this.operations.getWorkshopItems(user);
    if (!items.length) {
      return { summary: 'Tsexda hozir bironta buyum yo‘q.' };
    }
    const of = (g: (typeof items)[number]['group']) =>
      items.filter((i) => i.group === g);
    const active = of('active');
    const byPerson = new Map<string, typeof items>();
    for (const i of active) {
      const who = i.who?.people.map((p) => clean(p.name, 30)).join(' va ');
      const key = who || 'kim boshlagani yozilmagan';
      byPerson.set(key, [...(byPerson.get(key) ?? []), i]);
    }
    const doing = (i: (typeof items)[number]) =>
      i.workName
        ? clean(i.workName, 24)
        : i.step === 'packaging'
          ? 'qadoqlash'
          : 'yuvish';
    const waiting = of('waiting');
    const lineName = (id: string) =>
      clean(lines.find((l) => l.id === id)?.name, 30) || 'bo‘limsiz';
    const perLine = new Map<string, number>();
    for (const i of waiting) {
      perLine.set(i.lineId, (perLine.get(i.lineId) ?? 0) + 1);
    }
    return {
      summary: [
        `Tsexda hozir: ishlanmoqda ${active.length} ta, navbatda kutyapti ${waiting.length} ta, qurimoqda ${of('drying').length} ta, tayyor ${of('ready').length} ta buyum.`,
        active.length
          ? 'Hozir kim nima qilyapti:'
          : 'Hozir hech kim bironta ishni boshlamagan.',
        ...[...byPerson].slice(0, READY_MAX).map(([name, list]) => {
          // «№ 2 Gilam, № 2 Gilam» emas, «№ 2: 2 ta Gilam».
          const same = new Map<string, { n: number; since: string | null }>();
          for (const i of list) {
            const key = `№\u00a0${i.orderNumber}: % ta ${clean(i.kindName, 24)}, ${doing(i)}`;
            const was = same.get(key);
            same.set(key, {
              n: (was?.n ?? 0) + 1,
              since: was?.since ?? i.who?.since ?? null,
            });
          }
          const rows = [...same].map(
            ([key, v]) =>
              key.replace('%', String(v.n)) +
              (v.since ? ` (${ago(v.since)})` : ''),
          );
          return `- ${name}: ${rows.slice(0, 5).join('; ')}${rows.length > 5 ? ' va boshqalar' : ''}`;
        }),
        perLine.size > 1
          ? `Navbat bo‘limlar bo‘yicha: ${[...perLine].map(([id, n]) => `${lineName(id)} ${n} ta`).join(', ')}.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      links: [
        ...new Map(active.map((i) => [i.orderId, i.orderNumber])).entries(),
      ]
        .slice(0, 3)
        .map(([id, n]) => orderNavLink(id, n)),
    };
  }

  /** Mijoz sahifasidagi «Sovg'alar» bilan bir hisob (`CustomerGiftsService.view`). */
  private async customerBonus(call: AssistantToolCall): Promise<ToolPayload> {
    const search = call.params?.customerSearch?.trim();
    if (!search || search.length < 2) {
      throw new Error('customerSearch kamida 2 belgi bo‘lishi kerak');
    }
    const found = await this.customers.findAll({ page: 1, limit: 5, search });
    const list = found.data as Array<{ id: string; fullName: string }>;
    if (!list.length) {
      return { summary: `«${clean(search, 30)}» bo‘yicha mijoz topilmadi.` };
    }
    if (list.length > 1) {
      return {
        summary: `«${clean(search, 30)}» bo‘yicha ${found.meta.total} ta mijoz topildi: ${list.map((c) => clean(c.fullName, 30)).join(', ')}. Qaysi biri ekanini aniqlashtiring (to‘liq ism yoki telefon).`,
        links: list.slice(0, 4).map((c) => customerNavLink(c.id, c.fullName)),
      };
    }
    const c = list[0];
    const v = await this.gifts.view(c.id);
    if (!v.enabled && !v.available) {
      return {
        summary: `Mijoz ${clean(c.fullName, 40)}: bonusi yo‘q. Korxonada bonus dasturi yoqilmagan (rahbar «Aksiya va bonus» da yoqadi).`,
        links: [customerNavLink(c.id, c.fullName)],
      };
    }
    const live = v.gifts.filter((g) =>
      ['waiting', 'in_order'].includes(g.status),
    );
    return {
      summary: [
        `Mijoz ${clean(c.fullName, 40)}: hozirgi bonusi ${formatSom(v.available)}.`,
        v.nextExpiry
          ? `- Yaqin orada yonadigani: ${formatSom(v.nextExpiry.amount)}, muddati ${v.nextExpiry.at.slice(0, 10).split('-').reverse().join('.')}.`
          : '',
        `- Buyurtmaning ko‘pi bilan ${v.maxGiftPercent}% i bonus bilan to‘lanadi.`,
        v.openOrders.length
          ? `- Hozir bonus ishlatsa bo‘ladigan ochiq buyurtmasi: ${v.openOrders.length} ta.`
          : '',
        v.spent.length
          ? `- Oxirgi ishlatgani: ${v.spent
              .slice(0, 3)
              .map((s) => `№\u00a0${s.orderNumber} da ${formatSom(s.amount)}`)
              .join(', ')}.`
          : '- Bonusdan hali foydalanmagan.',
        `- Berilgan, kuchda turgan sovg‘alar: ${live.length} ta.`,
      ]
        .filter(Boolean)
        .join('\n'),
      links: [customerNavLink(c.id, c.fullName)],
    };
  }

  /** Bekor qilingani hech bir yig'indiga kirmaydi — xodim hisobidagi qoida. */
  private async staffPenalties(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const range = resolveToolRange(call.params, DateRangePeriod.THIS_MONTH);
    const dates = resolveDateRange(range.query);
    const search = call.params?.staffSearch?.trim().replace(/[%_\\]/g, '');
    const rows = await this.db.query<
      {
        name: string;
        amount: string;
        kind: string | null;
        note: string | null;
        n: number | null;
        order_id: string | null;
        day: string;
      }[]
    >(
      `SELECT u.full_name AS name, a.amount, a.penalty_type AS kind, a.note,
              o.order_number AS n, o.id AS order_id,
              to_char(a.recorded_at AT TIME ZONE 'Asia/Tashkent', 'DD.MM') AS day
         FROM payroll_adjustments a
         JOIN users u ON u.id = a.worker_id
         LEFT JOIN orders o ON o.id = a.order_id
        WHERE a.company_id = $1 AND a.type = 'penalty' AND a.cancelled_at IS NULL
          AND ($2::timestamptz IS NULL OR a.recorded_at >= $2)
          AND ($3::timestamptz IS NULL OR a.recorded_at <= $3)
          AND ($4::text IS NULL OR u.full_name ILIKE '%' || $4 || '%')
        ORDER BY a.recorded_at DESC`,
      [user.companyId, dates?.from ?? null, dates?.to ?? null, search || null],
    );
    const who = search ? `, xodim «${clean(search, 30)}»` : '';
    if (!rows.length) {
      return {
        summary: `Jarimalar (davr: ${range.label}${who}): bironta ham yozilmagan.`,
      };
    }
    const byStaff = new Map<string, { n: number; sum: number }>();
    for (const r of rows) {
      const s = byStaff.get(r.name) ?? { n: 0, sum: 0 };
      byStaff.set(r.name, { n: s.n + 1, sum: s.sum + Number(r.amount) });
    }
    return {
      summary: [
        `Jarimalar (davr: ${range.label}${who}): ${rows.length} ta, jami ${formatSom(rows.reduce((s, r) => s + Number(r.amount), 0))}.`,
        'Xodimlar bo‘yicha:',
        ...[...byStaff]
          .sort((a, b) => b[1].sum - a[1].sum)
          .slice(0, 10)
          .map(
            ([name, s]) =>
              `- ${clean(name, 30)}: ${s.n} ta, ${formatSom(s.sum)}`,
          ),
        'Oxirgilari:',
        ...rows
          .slice(0, 8)
          .map(
            (r) =>
              `- ${r.day}, ${clean(r.name, 30)}: ${formatSom(Number(r.amount))}, ${PENALTY_TYPE_LABEL_UZ[r.kind ?? 'other'] ?? 'Boshqa'}${r.n ? `, № ${r.n}` : ''}${r.note ? `, izoh: ${cleanNote(r.note, 70)}` : ''}`,
          ),
      ].join('\n'),
      links: rows
        .filter((r) => r.order_id && r.n)
        .slice(0, 3)
        .map((r) => orderNavLink(r.order_id!, r.n!)),
    };
  }
}
