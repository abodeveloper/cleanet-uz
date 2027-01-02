import {
  activeDeclineReasons,
  readLeadDeclineReasons,
} from '../../../common/settings/lead-decline-reasons';
import { nearStaffText } from './near-staff';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { CompanyFieldRulesService } from '../../../common/services/company-field-rules.service';
import { CompanyPermissionsService } from '../../../common/services/company-permissions.service';
import { CompanyTimingsService } from '../../../common/services/company-timings.service';
import { resolveDispatchRules } from '../../../common/settings/dispatch-rules';
import { workCalendarOf } from '../../../common/settings/work-calendar';
import { Company } from '../../../entities/company.entity';
import { User } from '../../../entities/user.entity';
import { PayrollService } from '../../payroll/payroll.service';
import { ReportsService } from '../../reports/reports.service';
import { formatCompanySettings } from './assistant-company-settings';
import { formatWorkerStats } from './assistant-work-format';
import { DomainAuditService } from '../../../common/services/domain-audit.service';
import { formatAuditRows, type AuditRow } from './assistant-audit-format';

import { TenantContext } from '../../../common/context/tenant.context';
import {
  DomainAuditEntityType,
  OrderLifecycleStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../../common/services/order-activity-log.service';
import { BUSINESS_UTC_OFFSET_MINUTES } from '../../../common/utils/date-range.util';
import { formatSom } from '../../../common/utils/money.util';
import { CustomersService } from '../../customers/customers.service';
import { OrderQueryService } from '../../orders/order-query.service';
import { OrdersListQueryDto } from '../../orders/dto/orders-list-query.dto';
import { maskPhone } from './assistant-message.util';
import { customerNavLink, orderNavLink } from './assistant-nav-links';
import { resolveToolRange } from './assistant-period';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import { ROLE_LABELS } from './role-labels';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolCall,
  AssistantToolParams,
} from './assistant-tool.types';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';

/** Soha → jurnal turi; `settings` / `all` — guruh filtri. */
const AUDIT_AREA_TYPES: Record<string, DomainAuditEntityType | undefined> = {
  services: DomainAuditEntityType.SERVICE,
  payroll: DomainAuditEntityType.COMPENSATION_PLAN,
  customers: DomainAuditEntityType.CUSTOMER,
  rules: DomainAuditEntityType.COMPANY_RULES,
  company: DomainAuditEntityType.COMPANY,
};

/** B bosqichi tool'lari — `AssistantDataToolsService` shu yerga yo'naltiradi. */
export const EXPLORE_TOOL_NAMES = [
  'orders_search',
  'customer_history',
  'order_timeline',
  'company_settings',
  'staff_detail',
  'audit_search',
] as const satisfies readonly AssistantDataToolName[];
export type ExploreToolName = (typeof EXPLORE_TOOL_NAMES)[number];

export function isExploreTool(name: string): name is ExploreToolName {
  return (EXPLORE_TOOL_NAMES as readonly string[]).includes(name);
}

type ToolPayload = { summary: string; links?: AssistantNavLink[] };

/** Ro'yxatda ko'pi bilan — promptni shishirmaslik uchun. */
const LIST_MAX = 15;
const TIMELINE_MAX = 40;

/** UTC lahza → Toshkent «14.11 10:20». */
export function shortStamp(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const iso = new Date(
    d.getTime() + BUSINESS_UTC_OFFSET_MINUTES * 60_000,
  ).toISOString();
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)} ${iso.slice(11, 16)}`;
}

/** Ism/izoh promptga tushadi — tuzilma belgilari va uzunlik cheklanadi. */
function clean(value: unknown, max = 40): string {
  const text =
    typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return (
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x1f\x7f`*_#>|\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max)
  );
}

const money = (v: unknown) => formatSom(Number(v ?? 0));

/**
 * «Buyurtmalar» sahifasi AYNAN shu filtr bilan — URL parametrlari sahifaning
 * `useListFilters` kalitlari (`OrdersPage.tsx`): stage (bo'sh = jarayonda |
 * closed | all), status, orderType, urgent, deadline, search, period /
 * dateFrom / dateTo. Odam AI aytgan ro'yxatni o'zi ko'rib tekshiradi.
 */
export function ordersListLink(
  p: AssistantToolParams,
  query: OrdersListQueryDto,
): AssistantNavLink {
  const qs = new URLSearchParams();
  if (p.orderStage === 'closed') qs.set('stage', 'closed');
  else if (p.orderStage === 'all' || (!p.orderStage && !query.open)) {
    qs.set('stage', 'all');
  }
  if (query.status) qs.set('status', query.status);
  if (query.orderType) qs.set('orderType', query.orderType);
  if (query.urgent) qs.set('urgent', 'true');
  if (query.deadline) qs.set('deadline', query.deadline);
  if (query.search) qs.set('search', query.search);
  if (query.period) qs.set('period', query.period);
  if (query.dateFrom) qs.set('dateFrom', query.dateFrom);
  if (query.dateTo) qs.set('dateTo', query.dateTo);
  const tail = qs.toString();
  return {
    href: tail ? `/orders?${tail}` : '/orders',
    label: 'Buyurtmalar ro‘yxati (shu filtr)',
    kind: 'page',
  };
}

const PAYMENT_METHOD_UZ: Record<PaymentMethod, string> = {
  [PaymentMethod.CASH]: 'naqd',
  [PaymentMethod.CLICK]: 'Click yoki karta',
  [PaymentMethod.RAHMAT]: 'Rahmat (onlayn)',
};
/** Tasdiqlangan to'lov — izohsiz; qolgani «to'langan» deb o'qilmasin. */
const PAYMENT_NOTE_UZ: Partial<Record<PaymentStatus, string>> = {
  [PaymentStatus.PENDING]: ' (kassir hali qabul qilmagan)',
  [PaymentStatus.FAILED]: ' (o‘tmagan)',
  [PaymentStatus.REFUNDED]: ' (mijozga QAYTARILGAN)',
  [PaymentStatus.REJECTED]: ' (kassir RAD ETGAN)',
};

/**
 * Qidiruv va tafsilot tool'lari. Raqamlar ekran ishlatadigan servislardan
 * (`OrderQueryService.findAll` — «Buyurtmalar» ro'yxati bilan bir filtr,
 * `CustomersService`, buyurtma jurnali) — sahifa bilan bir xil chiqadi.
 */
@Injectable()
export class AssistantExploreToolsService {
  constructor(
    private readonly orderQuery: OrderQueryService,
    private readonly customers: CustomersService,
    private readonly activity: OrderActivityLogService,
    private readonly permissions: CompanyPermissionsService,
    private readonly timings: CompanyTimingsService,
    private readonly fieldRules: CompanyFieldRulesService,
    private readonly reports: ReportsService,
    private readonly payroll: PayrollService,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly domainAudit: DomainAuditService,
  ) {}

  /** «Kim o'zgartirdi?» — Nazorat jurnali, soha va davr bo'yicha. */
  private async auditSearch(call: AssistantToolCall): Promise<ToolPayload> {
    const p = call.params ?? {};
    const range = resolveToolRange(p, DateRangePeriod.LAST30);
    const area = p.auditArea ?? 'all';
    const result = await this.domainAudit.findPaginated({
      page: 1,
      limit: 15,
      ...range.query,
      ...(AUDIT_AREA_TYPES[area]
        ? { entityType: AUDIT_AREA_TYPES[area] }
        : { category: area === 'settings' ? 'settings' : 'all' }),
      ...(p.staffSearch ? { search: p.staffSearch } : {}),
    });
    return {
      summary: formatAuditRows(
        result.data as unknown as AuditRow[],
        result.meta.total,
        `${range.label}${area !== 'all' ? `, soha: ${area}` : ''}`,
        shortStamp,
      ),
    };
  }

  /** Korxonaning O'Z qoidalari — umumiy qo'llanmadan ustun. */
  private async companySettings(user: AuthUser): Promise<ToolPayload> {
    const companyId = user.companyId;
    if (!companyId) throw new Error('Korxona konteksti yo‘q');
    const [actions, timings, fields, company] = await Promise.all([
      this.permissions.resolveAll(companyId),
      this.timings.resolveAll(companyId),
      this.fieldRules.resolveAll(companyId),
      this.companyRepo.findOne({ where: { id: companyId } }),
    ]);
    if (!company) throw new Error('Korxona topilmadi');
    const calendar = workCalendarOf(company.attendanceRules);
    const dispatch = resolveDispatchRules(company.dispatchRules);
    return {
      summary: formatCompanySettings({
        actions,
        timings,
        fields,
        workDays: calendar?.workDays ?? null,
        holidays: calendar?.holidays ?? [],
        dispatch,
        leads: {
          autoAssign: company.leadAutoAssign,
          declineReasons: activeDeclineReasons(
            readLeadDeclineReasons(company.leadDeclineReasons),
          ).map((r) => r.name),
        },
        flags: {
          autoPromise: company.autoPromiseEnabled,
          attendance: company.attendanceEnabled,
          itemLabels: company.itemLabelsEnabled,
          pickupContract: company.pickupContractRequired,
          internalRules: company.internalRulesEnabled,
          qualityCall: company.qualityCallEnabled,
        },
      }),
    };
  }

  /**
   * Bitta xodim: ish statistikasi («Ish statistikasi» sahifasi bilan bir
   * manba) va — faqat rahbarga — ish haqi qoldig'i. Bir nechta odam
   * topilsa — aniqlashtirish so'raladi.
   */
  private async staffDetail(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const search = call.params?.staffSearch?.trim();
    if (!search || search.length < 2) {
      throw new Error('staffSearch kamida 2 belgi bo‘lishi kerak');
    }
    const people = await this.userRepo
      .createQueryBuilder('u')
      .where('u.companyId = :companyId', { companyId: user.companyId })
      .andWhere('u.isActive = true')
      .andWhere('u.role != :owner', { owner: UserRole.COMPANY_ADMIN })
      .andWhere('u.fullName ILIKE :q', {
        q: `%${search.replace(/[%_\\]/g, '')}%`,
      })
      .orderBy('u.fullName', 'ASC')
      .take(5)
      .getMany();
    if (people.length === 0) {
      const staff = await this.userRepo.find({
        where: { companyId: user.companyId!, isActive: true },
        select: ['id', 'fullName', 'role'],
      });
      return {
        summary: `«${clean(search, 30)}» ismli faol xodim topilmadi.${nearStaffText(search, staff, user)}`,
      };
    }
    if (people.length > 1) {
      return {
        summary: `«${clean(search, 30)}» bo‘yicha ${people.length} ta xodim: ${people
          .map(
            (p) =>
              `${clean(p.fullName, 30)} (${ROLE_LABELS[p.role] ?? p.role})`,
          )
          .join(', ')}. Qaysi biri ekanini aniqlashtiring.`,
      };
    }
    const person = people[0];
    const range = resolveToolRange(call.params, DateRangePeriod.THIS_MONTH);
    const isOwner = user.role === UserRole.COMPANY_ADMIN;
    const detail = await this.reports.getWorkforceDetail(person.id, {
      ...range.query,
    });
    const lines = [
      formatWorkerStats(detail, range.label, {
        title: `${ROLE_LABELS[person.role] ?? person.role} ${clean(person.fullName, 40)} ish statistikasi`,
        // Ish haqi — faqat rahbarga (menejerda «Ish haqi» bo'limi yo'q).
        showPay: isOwner,
      }),
    ];
    if (isOwner) {
      const accounts = await this.payroll.getAccounts(undefined, {
        withPeriod: false,
      });
      const acc = (
        accounts.rows as Array<{ workerId?: string; balance?: string | number }>
      ).find((a) => a.workerId === person.id);
      if (acc) {
        const bal = Number(acc.balance ?? 0);
        lines.push(
          `- Ish haqi qoldig‘i: ${bal >= 0 ? `${money(bal)} to‘lanishi kerak` : `${money(-bal)} ortiqcha olgan`}`,
        );
      }
    }
    return { summary: lines.join('\n') };
  }

  run(user: AuthUser, call: AssistantToolCall): Promise<ToolPayload> {
    switch (call.name as ExploreToolName) {
      case 'orders_search':
        return this.ordersSearch(user, call);
      case 'customer_history':
        return this.customerHistory(call);
      case 'order_timeline':
        return this.orderTimeline(user, call);
      case 'company_settings':
        return this.companySettings(user);
      case 'staff_detail':
        return this.staffDetail(user, call);
      case 'audit_search':
        return this.auditSearch(call);
    }
  }

  /** «Buyurtmalar» ro'yxatining o'zi — filtrlar bilan. */
  private async ordersSearch(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    // Tsex xodimining ishiga summa kerak emas: ro'yxat unga pulsiz beriladi.
    const seesMoney =
      user.role !== UserRole.WASHER && user.role !== UserRole.PACKAGER;
    const p = call.params ?? {};
    const query: OrdersListQueryDto = Object.assign(new OrdersListQueryDto(), {
      page: 1,
      limit: Math.min(p.limit ?? 10, LIST_MAX),
      sortBy: 'createdAt',
      sortOrder: 'DESC',
    });
    const filters: string[] = [];
    if (p.orderStage === 'open') {
      query.open = true;
      filters.push('jarayondagi');
    } else if (p.orderStage === 'closed') {
      query.closed = true;
      filters.push('yopilgan');
    }
    if (p.orderStatus) {
      query.status = p.orderStatus;
      filters.push(`holat: ${p.orderStatus}`);
    }
    if (p.orderType) {
      query.orderType = p.orderType;
      filters.push(p.orderType === OrderType.EXPRESS ? 'tezkor' : 'standart');
    }
    if (p.urgentOnly) {
      query.urgent = true;
      filters.push('shoshilinch');
    }
    if (p.deadline) {
      query.deadline = p.deadline;
      filters.push(
        p.deadline === 'overdue' ? 'muddati o‘tgan' : 'muddati bugun',
      );
    }
    if (p.customerSearch) {
      query.search = p.customerSearch;
      filters.push(`qidiruv: «${clean(p.customerSearch, 30)}»`);
    }
    let periodLabel = 'butun davr';
    if (p.period || p.dateFrom) {
      const range = resolveToolRange(p, DateRangePeriod.LAST30);
      Object.assign(query, range.query);
      periodLabel = range.label;
    }
    // Saralash `open` da ish tartibi (shoshilinch → kechikkan …) bo'lsin.
    if (query.open) delete query.sortBy;

    const result = await this.orderQuery.findAll(query);
    const rows = result.data as Array<{
      id: string;
      orderNumber: number;
      status: OrderLifecycleStatus;
      totalAmount: string;
      paidAmount: string;
      waivedAmount: string;
      promisedAt: Date | null;
      isUrgent: boolean;
      orderType: OrderType | null;
      createdAt: Date;
      operatorId?: string | null;
      operator?: { fullName?: string } | null;
      customer?: { fullName?: string } | null;
    }>;
    // «Bugun kim nechta buyurtma ochdi», «men nechta ochdim» — savol berganning
    // o'zi belgilanadi: model o'z ismini ro'yxatdan qidirib adashmasin.
    const opener = (o: (typeof rows)[number]) => {
      const name = clean(o.operator?.fullName, 30);
      if (!name) return null;
      return o.operatorId === user.userId
        ? `${name} (savol bergan xodim)`
        : name;
    };
    const total =
      (result as { meta?: { total?: number }; total?: number }).meta?.total ??
      (result as { total?: number }).total ??
      rows.length;

    const head = `Buyurtmalar (yaratilgan: ${periodLabel}${filters.length ? `; ${filters.join(', ')}` : ''}): jami ${total} ta.`;
    if (rows.length === 0) return { summary: `${head} Mos buyurtma yo‘q.` };
    const lines = rows.map((o) => {
      // Bekor qilingan buyurtma to'lanmaydi — qoldiq aytilmaydi.
      const due =
        o.status === OrderLifecycleStatus.CANCELLED
          ? 0
          : Number(o.totalAmount) -
            Number(o.paidAmount) -
            Number(o.waivedAmount);
      return [
        `- № ${o.orderNumber}`,
        clean(o.customer?.fullName, 30) || 'mijozsiz',
        `holat: ${ORDER_STAGE_LABEL_UZ[o.status] ?? o.status}`,
        seesMoney ? `summa ${money(o.totalAmount)}` : null,
        seesMoney && due > 0 ? `qoldiq ${money(due)}` : null,
        o.isUrgent ? 'SHOSHILINCH' : null,
        o.orderType === OrderType.EXPRESS ? 'tezkor' : null,
        o.promisedAt ? `muddat ${shortStamp(o.promisedAt)}` : null,
        `ochilgan ${shortStamp(o.createdAt)}`,
        opener(o) ? `ochgan: ${opener(o)}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
    });
    const byOpener = new Map<string, number>();
    for (const o of rows) {
      const who = opener(o) ?? 'xodimsiz (bot yoki eski yozuv)';
      byOpener.set(who, (byOpener.get(who) ?? 0) + 1);
    }
    return {
      summary: [
        head,
        // Ro'yxat to'liq bo'lsagina: kesilgan ro'yxatdan son chiqarilmaydi.
        total === rows.length
          ? `Kim ochgan: ${[...byOpener].map(([w, n]) => `${w} — ${n} ta`).join(', ')}`
          : '',
        ...lines,
        total > rows.length
          ? `(yana ${total - rows.length} ta — ro‘yxatda ko‘rsatilmadi)`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      links: [
        ordersListLink(p, query),
        ...rows.slice(0, 3).map((o) => orderNavLink(o.id, o.orderNumber)),
      ],
    };
  }

  /** Mijoz: karta, qarz, baholar va oxirgi buyurtmalari. */
  private async customerHistory(call: AssistantToolCall): Promise<ToolPayload> {
    const search = call.params?.customerSearch?.trim();
    if (!search || search.length < 2) {
      throw new Error('customerSearch kamida 2 belgi bo‘lishi kerak');
    }
    const found = await this.customers.findAll({ page: 1, limit: 3, search });
    const list = found.data as Array<{ id: string; fullName: string }>;
    if (list.length === 0) {
      return { summary: `«${clean(search, 30)}» bo‘yicha mijoz topilmadi.` };
    }
    if (list.length > 1) {
      return {
        summary: `«${clean(search, 30)}» bo‘yicha ${list.length} ta mijoz topildi: ${list
          .map((c) => clean(c.fullName, 30))
          .join(
            ', ',
          )}. Qaysi biri ekanini aniqlashtiring (to‘liq ism yoki telefon).`,
        links: list.map((c) => customerNavLink(c.id, c.fullName)),
      };
    }

    const c = (await this.customers.findOne(list[0].id)) as {
      id: string;
      fullName: string;
      phoneNumber?: string;
      debtBalance?: string;
      debtDueAt?: Date | null;
      createdAt?: Date;
      ratings?: { average: number; count: number } | null;
    };
    const orders = await this.orderQuery.findAll(
      Object.assign(new OrdersListQueryDto(), {
        customerId: c.id,
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'DESC',
      }),
    );
    const rows = orders.data as Array<{
      id: string;
      orderNumber: number;
      status: OrderLifecycleStatus;
      totalAmount: string;
      createdAt: Date;
      customerRating: number | null;
    }>;
    const total =
      (orders as { meta?: { total?: number } }).meta?.total ?? rows.length;
    const debt = Number(c.debtBalance ?? 0);
    const paid = await this.paymentsOf(c.id);

    const lines = [
      `Mijoz: ${clean(c.fullName, 40)}${c.phoneNumber ? ` (${maskPhone(c.phoneNumber)})` : ''}`,
      `Qarzi: ${debt > 0 ? money(debt) : 'yo‘q'}${debt > 0 && c.debtDueAt ? `, to‘lash muddati ${shortStamp(c.debtDueAt)}` : ''}`,
      c.ratings && c.ratings.count > 0
        ? `Botdagi bahosi: o‘rtacha ${c.ratings.average} (${c.ratings.count} ta)`
        : '',
      c.createdAt
        ? `Mijoz bo‘lgan: ${shortStamp(c.createdAt).slice(0, 8)} dan`
        : '',
      `Buyurtmalari: jami ${total} ta${rows.length ? ', oxirgilari:' : '.'}`,
      ...rows.map(
        (o) =>
          `- № ${o.orderNumber} · ${shortStamp(o.createdAt).slice(0, 8)} · holat: ${ORDER_STAGE_LABEL_UZ[o.status] ?? o.status} · ${money(o.totalAmount)}${o.customerRating ? ` · baho ${o.customerRating}` : ''}`,
      ),
      paid.length
        ? 'To‘lovlari (eng yangisi birinchi, ko‘pi bilan 8 ta):'
        : 'To‘lovlari: hali yo‘q',
      ...paid,
    ].filter(Boolean);

    return {
      summary: lines.join('\n'),
      links: [
        customerNavLink(c.id, c.fullName),
        ...rows.slice(0, 2).map((o) => orderNavLink(o.id, o.orderNumber)),
      ],
    };
  }

  /** «Kamola qachon qancha to'lagan» — sana va summa bilan (2026-12-25). */
  private async paymentsOf(customerId: string): Promise<string[]> {
    const rows: Array<{
      at: Date;
      amount: string;
      method: PaymentMethod;
      status: PaymentStatus;
      order_number: number | null;
    }> = await this.companyRepo.manager.query(
      `SELECT COALESCE(p.confirmed_at, p.created_at) AS at, p.amount,
              p.payment_method AS method, p.status, o.order_number
         FROM payments p JOIN orders o ON o.id = p.order_id
        WHERE p.company_id = $1 AND o.customer_id = $2
        ORDER BY COALESCE(p.confirmed_at, p.created_at) DESC
        LIMIT 8`,
      [TenantContext.getCompanyId(), customerId],
    );
    return rows.map(
      (p) =>
        `- ${shortStamp(p.at)}: ${money(p.amount)}, ${PAYMENT_METHOD_UZ[p.method] ?? p.method}${p.order_number ? `, № ${p.order_number}` : ''}${PAYMENT_NOTE_UZ[p.status] ?? ''}`,
    );
  }

  /** Buyurtma tarixi: kim, qachon, nima qildi (jurnaldan). */
  private async orderTimeline(
    user: AuthUser,
    call: AssistantToolCall,
  ): Promise<ToolPayload> {
    const ref = call.params?.orderRef?.trim();
    if (!ref) throw new Error('orderRef parametri kerak');
    const order = await this.orderQuery.findAssistantSummary(ref, user);
    const rows = (await this.activity.findByOrderId(order.id)) as Array<{
      createdAt: Date;
      activityType: string;
      fromStatus: string | null;
      toStatus: string | null;
      shortId: string | null;
      performedByRole: string | null;
      performedBy?: { fullName?: string; role?: string } | null;
      metadata?: Record<string, unknown> | null;
    }>;
    if (rows.length === 0) {
      return {
        summary: `Buyurtma № ${order.orderNumber}: jurnalda yozuv yo‘q.`,
        links: [orderNavLink(order.id, order.orderNumber)],
      };
    }
    // Eng eskisidan — voqealar ketma-ketligi o'qilsin; ko'p bo'lsa oxirgilari.
    const ordered = [...rows].reverse().slice(-TIMELINE_MAX);
    const lines = ordered.map((r) => {
      const role = r.performedBy?.role ?? r.performedByRole ?? '';
      const who = r.performedBy?.fullName
        ? `${ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role} ${clean(r.performedBy.fullName, 30)}`.trim()
        : 'tizim';
      const move =
        r.fromStatus || r.toStatus
          ? ` (${r.fromStatus ?? '—'} → ${r.toStatus ?? '—'})`
          : '';
      const reason = clean(
        r.metadata?.reason ?? r.metadata?.note ?? r.metadata?.comment ?? '',
        60,
      );
      return `- ${shortStamp(r.createdAt)} · ${who} · ${r.activityType}${move}${r.shortId ? ` · buyum ${clean(r.shortId, 12)}` : ''}${reason ? ` · sabab: ${reason}` : ''}`;
    });
    return {
      summary: [
        `Buyurtma № ${order.orderNumber} tarixi (${rows.length} ta yozuv${rows.length > TIMELINE_MAX ? `, oxirgi ${TIMELINE_MAX} tasi` : ''}; vaqt — Toshkent):`,
        ...lines,
      ].join('\n'),
      links: [orderNavLink(order.id, order.orderNumber)],
    };
  }
}
