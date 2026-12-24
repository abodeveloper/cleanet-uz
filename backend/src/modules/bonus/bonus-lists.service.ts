import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  buildPaginatedResult,
  resolvePagination,
  type PaginatedResult,
  type PaginationQueryDto,
} from '../../common/dto/pagination.dto';
import type { SearchPaginationQueryDto } from '../../common/dto/search-query.dto';
import { TenantService } from '../../common/services/tenant.service';
import type { BonusKind } from './bonus-rules';
import type { GiftReason } from './gift-rules';
import { giftStatus, GIFT_USE_SQL, type GiftStatus } from './order-gift';

export interface BonusCustomerRow {
  customerId: string;
  /** Ismi noma'lum mijozda `null`. */
  name: string | null;
  phone: string;
  balance: number;
  /** Oxirgi tushgan bonus — nima uchun va qachon. */
  lastKind: BonusKind;
  lastAt: string;
  /** Eng yaqin yonadigan qism (shu KUNI yonadiganlar yig'indisi). */
  nextExpiry: { amount: number; at: string };
}

export interface GivenGiftRow {
  id: string;
  customerId: string;
  customerName: string | null;
  kind: 'discount' | 'bonus';
  rewardType: 'percent' | 'amount';
  rewardValue: number;
  reason: GiftReason;
  note: string | null;
  givenByName: string | null;
  givenByRole: string | null;
  createdAt: string;
  status: GiftStatus;
  usedOrderNumber: number | null;
}

/**
 * «Bonus» sahifasidagi ro'yxatlar (rahbar A chizmani tanladi, 2026-12-24):
 * kimda qancha bonus bor va xodimlar kimga sovg'a bergan. Faqat o'qiydi.
 */
@Injectable()
export class BonusListsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
  ) {}

  /** Tirik bonusi bor mijozlar, ko'pi tepada. */
  async customers(
    query: SearchPaginationQueryDto,
    now = new Date(),
  ): Promise<PaginatedResult<BonusCustomerRow>> {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const term = query.search?.trim();
    // Telefon bo'sh joy va «+» bilan yozilsa ham topilsin.
    const digits = term?.replace(/\D/g, '') ?? '';
    const rows = await this.dataSource.query<
      {
        id: string;
        name: string | null;
        phone: string;
        balance: string;
        last_kind: BonusKind;
        last_at: Date;
        next_at: Date;
        next_amount: string;
        total: number;
      }[]
    >(
      `WITH live AS (
         SELECT l.customer_id, l.remaining, l.expires_at,
                MIN(l.expires_at) OVER (PARTITION BY l.customer_id) AS next_at
           FROM bonus_lots l
          WHERE l.company_id = $1 AND l.remaining > 0 AND l.expires_at > $2
       ), have AS (
         SELECT customer_id, SUM(remaining) AS balance, MIN(next_at) AS next_at,
                SUM(remaining) FILTER (
                  WHERE (expires_at AT TIME ZONE 'Asia/Tashkent')::date
                      = (next_at AT TIME ZONE 'Asia/Tashkent')::date) AS next_amount
           FROM live GROUP BY customer_id
       )
       SELECT c.id, CASE WHEN c.name_unknown THEN NULL ELSE c.full_name END AS name,
              c.phone_number AS phone, h.balance, h.next_at, h.next_amount,
              last.kind AS last_kind, last.created_at AS last_at,
              COUNT(*) OVER ()::int AS total
         FROM have h
         JOIN customers c ON c.id = h.customer_id
         JOIN LATERAL (
           SELECT l.kind, l.created_at FROM bonus_lots l
            WHERE l.company_id = $1 AND l.customer_id = h.customer_id
            ORDER BY l.created_at DESC LIMIT 1
         ) last ON true
        WHERE $3::text IS NULL
           OR c.full_name ILIKE '%' || $3 || '%'
           OR ($4 <> '' AND (regexp_replace(c.phone_number, '\\D', '', 'g') LIKE '%' || $4 || '%'
                OR regexp_replace(COALESCE(c.phone_number2, ''), '\\D', '', 'g') LIKE '%' || $4 || '%'))
        ORDER BY h.balance DESC, c.id
        LIMIT $5 OFFSET $6`,
      [companyId, now, term || null, digits, limit, skip],
    );
    return buildPaginatedResult(
      rows.map((r) => ({
        customerId: r.id,
        name: r.name,
        phone: r.phone,
        balance: Number(r.balance),
        lastKind: r.last_kind,
        lastAt: new Date(r.last_at).toISOString(),
        nextExpiry: {
          amount: Number(r.next_amount),
          at: new Date(r.next_at).toISOString(),
        },
      })),
      rows[0]?.total ?? 0,
      page,
      limit,
    );
  }

  /** Xodimlar bergan sovg'alar, yangisi tepada. */
  async gifts(
    query: PaginationQueryDto,
    now = new Date(),
  ): Promise<PaginatedResult<GivenGiftRow>> {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);
    const rows = await this.dataSource.query<
      {
        id: string;
        customer_id: string;
        customer_name: string | null;
        kind: 'discount' | 'bonus';
        reward_type: 'percent' | 'amount';
        reward_value: string;
        reason: GiftReason;
        note: string | null;
        giver: string | null;
        giver_role: string | null;
        created_at: Date;
        code: string | null;
        expires_at: Date | null;
        revoked_at: Date | null;
        use_status: string | null;
        use_order: number | null;
        total: number;
      }[]
    >(
      `SELECT g.id, g.customer_id,
              CASE WHEN c.name_unknown THEN NULL ELSE c.full_name END AS customer_name,
              g.kind, g.code, g.reward_type, g.reward_value, g.reason, g.note,
              u.full_name AS giver, u.role AS giver_role,
              g.created_at, g.expires_at, g.revoked_at,
              gu.status AS use_status, gu.order_number AS use_order,
              COUNT(*) OVER ()::int AS total
         FROM customer_gifts g
         JOIN customers c ON c.id = g.customer_id
         LEFT JOIN users u ON u.id = g.given_by_id
         ${GIFT_USE_SQL}
        WHERE g.company_id = $1
        ORDER BY g.created_at DESC, g.id
        LIMIT $2 OFFSET $3`,
      [companyId, limit, skip],
    );
    return buildPaginatedResult(
      rows.map((r) => ({
        id: r.id,
        customerId: r.customer_id,
        customerName: r.customer_name,
        kind: r.kind,
        code: r.code,
        rewardType: r.reward_type,
        rewardValue: Number(r.reward_value),
        reason: r.reason,
        note: r.note,
        givenByName: r.giver,
        givenByRole: r.giver_role,
        createdAt: new Date(r.created_at).toISOString(),
        status: giftStatus(r, now),
        usedOrderNumber: r.use_order == null ? null : Number(r.use_order),
      })),
      rows[0]?.total ?? 0,
      page,
      limit,
    );
  }
}
