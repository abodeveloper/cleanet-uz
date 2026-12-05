import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SubscriptionInvoiceStatus } from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import {
  PlatformPaymentsQueryDto,
  type PlatformPaymentKind,
} from './dto/platform-payments-query.dto';

/**
 * Cleanet'ga kelgan pul — qaysi korxonadan qancha: obuna to‘lovlari
 * (`subscription_invoices`) va SMS balansini to‘ldirish (`sms_topups`) BITTA
 * ro‘yxatda (2026-12-06). Rad etilgan: alohida «SMS to‘lovlar» tabi — kelgan
 * pul ikki joyga bo‘linardi, jami summani qo‘lda qo‘shish kerak bo‘lardi.
 *
 * SMS'dan faqat Click'ga yetgan (`external_prepare_id`) yoki qo‘lda
 * qo‘shilgan to‘ldirishlar: «To‘lash» bosilib, Click ochilmagan urinishlar
 * pulsiz va o‘zi bekor bo‘ladi (`expireStale`) — «Bekor» ularga to‘lib
 * ketardi. Platformaning o‘z korxonasi mijoz emas — hisobga kirmaydi.
 */
const SOURCE = `(
  SELECT i.id, 'subscription'::text AS kind, i.company_id, i.amount,
         i.status::text AS status, i.method::text AS method,
         i.period_start, i.period_end, i.paid_at, i.note, i.created_at,
         i.created_by_id, i.external_provider::text AS external_provider,
         i.external_id
    FROM subscription_invoices i
  UNION ALL
  SELECT t.id, 'sms', t.company_id, t.amount,
         t.status::text, t.method::text,
         NULL, NULL, t.paid_at, t.note::text, t.created_at,
         t.created_by_id, NULL, t.external_id
    FROM sms_topups t
   WHERE t.method = 'manual' OR t.external_prepare_id IS NOT NULL
)`;

type Row = {
  id: string;
  kind: PlatformPaymentKind;
  company_id: string;
  company_name: string | null;
  amount: string;
  status: string;
  method: string;
  period_start: Date | null;
  period_end: Date | null;
  paid_at: Date | null;
  note: string | null;
  created_at: Date;
  created_by_name: string | null;
  external_provider: string | null;
  external_id: string | null;
};

type SummaryRow = {
  kind: PlatformPaymentKind;
  status: string;
  amount: string;
  count: number;
};

@Injectable()
export class PlatformPaymentsService {
  constructor(
    private readonly db: DataSource,
    private readonly platformTenant: PlatformTenantService,
  ) {}

  async findPaginated(query: PlatformPaymentsQueryDto) {
    const { page, limit, skip } = resolvePagination(query);
    const { where, params } = await this.filters(query);
    const from = `${SOURCE} p LEFT JOIN companies c ON c.id = p.company_id`;

    const [{ n }] = await this.db.query<{ n: number }[]>(
      `SELECT COUNT(*)::int AS n FROM ${from} ${where}`,
      params,
    );

    const rows = await this.db.query<Row[]>(
      `SELECT p.*, c.name AS company_name, u.full_name AS created_by_name
         FROM ${from}
         LEFT JOIN users u ON u.id = p.created_by_id
         ${where}
        ORDER BY p.paid_at DESC NULLS LAST, p.created_at DESC, p.id
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, skip],
    );

    return buildPaginatedResult(
      rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        companyId: r.company_id,
        companyName: r.company_name,
        amount: r.amount,
        status: r.status,
        method: r.method,
        periodStart: r.period_start,
        periodEnd: r.period_end,
        paidAt: r.paid_at,
        note: r.note,
        createdAt: r.created_at,
        createdByName: r.created_by_name,
        externalProvider: r.external_provider,
        externalId: r.external_id,
      })),
      n,
      page,
      limit,
    );
  }

  /**
   * Filtrlangan to‘lovlar bo‘yicha jami.
   * Holat filtri bu yerda QO‘LLANMAYDI — kartalar «to‘langan / kutilmoqda»
   * bo‘yicha ajratiladi; aks holda «To‘langan» filtrida kutilayotgan
   * kartasi doim 0 bo‘lib qolardi.
   */
  async getSummary(query: PlatformPaymentsQueryDto) {
    const { where, params } = await this.filters(query, {
      ignoreStatus: true,
    });
    const rows = await this.db.query<SummaryRow[]>(
      `SELECT p.kind, p.status,
              COALESCE(SUM(p.amount), 0)::text AS amount,
              COUNT(*)::int AS count
         FROM ${SOURCE} p LEFT JOIN companies c ON c.id = p.company_id
         ${where}
        GROUP BY p.kind, p.status`,
      params,
    );

    const total = (status: string, kind?: PlatformPaymentKind) => {
      const hit = rows.filter(
        (r) => r.status === status && (!kind || r.kind === kind),
      );
      return {
        amount: hit.reduce((a, r) => a + Number(r.amount), 0),
        count: hit.reduce((a, r) => a + r.count, 0),
      };
    };
    const money = (v: number) => v.toFixed(2);
    const paid = total(SubscriptionInvoiceStatus.PAID);
    const pending = total(SubscriptionInvoiceStatus.PENDING);

    return {
      paidAmount: money(paid.amount),
      paidCount: paid.count,
      pendingAmount: money(pending.amount),
      pendingCount: pending.count,
      cancelledCount: total(SubscriptionInvoiceStatus.CANCELLED).count,
      // «Kelgan pul» kartasi ostidagi bo‘linish.
      paidByKind: {
        subscription: money(
          total(SubscriptionInvoiceStatus.PAID, 'subscription').amount,
        ),
        sms: money(total(SubscriptionInvoiceStatus.PAID, 'sms').amount),
      },
    };
  }

  private async filters(
    query: PlatformPaymentsQueryDto,
    opts?: { ignoreStatus?: boolean },
  ): Promise<{ where: string; params: unknown[] }> {
    const conds: string[] = [];
    const params: unknown[] = [];
    const add = (sql: (n: string) => string, value: unknown) => {
      params.push(value);
      conds.push(sql(`$${params.length}`));
    };

    const platformIds = await this.platformTenant.getIds();
    if (platformIds.length > 0) {
      add((n) => `p.company_id <> ALL(${n}::uuid[])`, platformIds);
    }
    if (query.kind) add((n) => `p.kind = ${n}`, query.kind);
    if (!opts?.ignoreStatus && query.status) {
      add((n) => `p.status = ${n}`, query.status);
    }
    if (query.method) add((n) => `p.method = ${n}`, query.method);
    if (query.companyId) add((n) => `p.company_id = ${n}`, query.companyId);

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      // To‘langanlarda to‘lov sanasi, aks holda yaratilgan sana.
      add((n) => `COALESCE(p.paid_at, p.created_at) >= ${n}`, dateRange.from);
      add((n) => `COALESCE(p.paid_at, p.created_at) <= ${n}`, dateRange.to);
    }

    const search = query.search?.trim();
    if (search) {
      add(
        (n) =>
          `(c.name ILIKE ${n} OR p.note ILIKE ${n} OR p.external_id ILIKE ${n})`,
        `%${search}%`,
      );
    }

    return {
      where: conds.length ? `WHERE ${conds.join(' AND ')}` : '',
      params,
    };
  }
}
