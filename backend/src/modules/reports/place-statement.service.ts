import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Brackets, DataSource, EntityManager, In } from 'typeorm';
import {
  DateRangePeriod,
  DateRangeQueryDto,
} from '../../common/dto/date-range-query.dto';
import {
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
  MoneyPlaceKind,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { isCollectedByStaff } from './payment-source';
import { TenantService } from '../../common/services/tenant.service';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { Expense } from '../../entities/expense.entity';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { OwnerMovement } from '../../entities/owner-movement.entity';
import { Payment } from '../../entities/payment.entity';
import { User } from '../../entities/user.entity';
import { MoneyPlaceResolver } from '../ledger/money-place-resolver.service';
import { canManagePlace, canSeePlaceBalance, placeUserName } from '../ledger/money-place-rules';

const CENT = 0.005;
const MAX_ROWS = 500;

/** Harakat turi — ekranda nima deb yozilishini frontend shundan tanlaydi. */
export type PlaceMovementType =
  | 'payment'
  | 'refund'
  | 'expense'
  | 'salary'
  | 'transfer_in'
  | 'transfer_out'
  | 'owner_draw'
  | 'owner_contribution'
  | 'opening'
  | 'cash_difference'
  | 'other';

/**
 * Kassa (pul joyi) TARIXI — «bu pul bu yerga qanday kelib qoldi?».
 *
 * «Kassalar» sahifasi faqat QOLDIQNI ko'rsatardi: kassirning kassasida
 * 750 000 so'm turganini ko'rgan odam uning qaysi to'lovlardan
 * yig'ilganini, undan nima chiqqanini hech qayerdan bila olmasdi
 * (foydalanuvchi: «bu pullar qanday kelib qoldi — tushuntiradigan qism
 * yo'q»). Bu servis o'sha qoldiqni tashkil qilgan har bir harakatni
 * qaytaradi: nima bo'ldi, kim qildi, qancha va shundan keyin qancha qoldi.
 *
 * Manba — DAFTAR (balans ham o'sha yerdan), shuning uchun oxirgi qatordagi
 * qoldiq kartadagi balans bilan har doim mos. Qatorlar MANBA bo'yicha sof:
 * tuzatish (teskari yozuv + yangisi) bitta qator, to'liq bekor qilingan
 * yozuv esa umuman ko'rinmaydi.
 */
@Injectable()
export class PlaceStatementService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly resolver: MoneyPlaceResolver,
  ) {}

  async get(placeId: string, query: DateRangeQueryDto, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.dataSource.manager;
    const place = await manager.findOne(MoneyPlace, {
      where: { id: placeId, companyId },
      relations: ['user'],
    });
    if (!place) throw new NotFoundException('Kassa topilmadi');
    if (!canSeePlaceBalance(place, user)) {
      throw new ForbiddenException('Bu kassani ko‘rish huquqingiz yo‘q');
    }
    const range = resolveDateRange(
      query.period ? query : { ...query, period: DateRangePeriod.THIS_MONTH },
    )!;

    // Daftarning qaysi qatorlari shu joyniki.
    const account =
      place.kind === MoneyPlaceKind.BANK
        ? LedgerAccount.BANK
        : place.kind === MoneyPlaceKind.CLICK
          ? LedgerAccount.CLICK
          : place.kind === MoneyPlaceKind.RAHMAT
            ? LedgerAccount.RAHMAT
            : place.kind === MoneyPlaceKind.CARD
            ? LedgerAccount.CARD
            : LedgerAccount.CASH;
    const byPlace = account === LedgerAccount.CASH || account === LedgerAccount.CARD;
    const isMain =
      place.kind === MoneyPlaceKind.CASH_DRAWER &&
      !place.userId &&
      place.id ===
        (await this.resolver.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER));
    const scope = <T extends { andWhere: (w: Brackets) => unknown }>(qb: T): T => {
      if (!byPlace) return qb;
      qb.andWhere(
        new Brackets((w) => {
          w.where('l.place_id = :placeId', { placeId: place.id });
          // Joysiz eski naqd qatorlar — «Asosiy kassa»niki.
          if (isMain) w.orWhere('l.place_id IS NULL');
        }),
      );
      return qb;
    };
    const base = () =>
      scope(
        manager
          .createQueryBuilder(LedgerEntry, 'l')
          .where('l.company_id = :companyId', { companyId })
          .andWhere('l.account = :account', { account }),
      );
    const NET = 'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)';

    const opening = Number(
      (
        await base()
          .select(NET, 'bal')
          .andWhere('l.occurred_at < :from', { from: range.from })
          .getRawOne<{ bal: string }>()
      )?.bal ?? 0,
    );
    const balance = Number((await base().select(NET, 'bal').getRawOne<{ bal: string }>())?.bal ?? 0);

    const raw = await base()
      .select('l.ref_type', 'refType')
      .addSelect('COALESCE(l.ref_id, l.transaction_id)', 'refKey')
      .addSelect('l.ref_id', 'refId')
      .addSelect(NET, 'net')
      .addSelect('MAX(l.occurred_at)', 'at')
      .addSelect('(ARRAY_AGG(l.entry_type ORDER BY l.created_at ASC))[1]', 'entryType')
      .addSelect('(ARRAY_AGG(l.created_by_id ORDER BY l.created_at ASC))[1]', 'actorId')
      .addSelect('(ARRAY_AGG(l.note ORDER BY l.created_at ASC))[1]', 'note')
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from: range.from, to: range.to })
      .groupBy('l.ref_type')
      .addGroupBy('COALESCE(l.ref_id, l.transaction_id)')
      .addGroupBy('l.ref_id')
      .getRawMany<{
        refType: LedgerRefType | null;
        refKey: string;
        refId: string | null;
        net: string;
        at: Date;
        entryType: LedgerEntryType;
        actorId: string | null;
        note: string | null;
      }>();

    const moves = raw
      .map((r) => ({ ...r, net: Number(r.net), at: new Date(r.at) }))
      .filter((r) => Math.abs(r.net) >= CENT)
      .sort((a, b) => a.at.getTime() - b.at.getTime());

    const idsOf = (t: LedgerRefType) =>
      moves.filter((m) => m.refType === t && m.refId).map((m) => m.refId as string);
    const [payments, expenses, salaries, transfers, ownerMoves, closes, actors] =
      await Promise.all([
        this.byId(manager, Payment, idsOf(LedgerRefType.PAYMENT), [
          'order',
          'order.customer',
          'collectedBy',
        ]),
        this.byId(manager, Expense, idsOf(LedgerRefType.EXPENSE), []),
        this.byId(manager, EmployeePayment, idsOf(LedgerRefType.EMPLOYEE_PAYMENT), ['worker']),
        this.byId(manager, MoneyTransfer, idsOf(LedgerRefType.MONEY_TRANSFER), [
          'fromPlace',
          'fromPlace.user',
          'toPlace',
          'toPlace.user',
        ]),
        this.byId(manager, OwnerMovement, idsOf(LedgerRefType.OWNER_MOVEMENT), []),
        this.byId(manager, CashCloseRecord, idsOf(LedgerRefType.CASH_CLOSE), []),
        this.byId(
          manager,
          User,
          [...new Set(moves.map((m) => m.actorId).filter((x): x is string => !!x))],
          [],
        ),
      ]);
    const shared = await this.resolver.sharedOwnerCash(manager, companyId);
    const ref = (p: MoneyPlace) => ({
      id: p.id,
      kind: p.kind,
      name: p.name,
      userName: placeUserName(p, shared),
    });

    let running = opening;
    let totalIn = 0;
    let totalOut = 0;
    const rows = moves.map((m) => {
      running += m.net;
      if (m.net > 0) totalIn += m.net;
      else totalOut -= m.net;
      const inflow = m.net > 0;
      let type: PlaceMovementType = 'other';
      let detail: Record<string, unknown> = {};

      if (m.refType === LedgerRefType.PAYMENT) {
        const p = payments.get(m.refId ?? '');
        type = inflow ? 'payment' : 'refund';
        detail = {
          orderId: p?.orderId ?? null,
          orderNumber: p?.order?.orderNumber ?? null,
          customerName: p?.order?.customer?.fullName ?? null,
          paymentType: p?.type ?? null,
          // Haydovchi yig'ib, kassir tasdiqlagan bo'lsa — kim yig'gani ham ko'rinsin.
          collectedByName: p?.collectedBy?.fullName ?? null,
          collectedByRole: p?.collectedBy?.role ?? null,
          fromStaff: p ? isCollectedByStaff(p) : false,
        };
      } else if (m.refType === LedgerRefType.EXPENSE) {
        const e = expenses.get(m.refId ?? '');
        type = 'expense';
        detail = { category: e?.category ?? null, note: e?.note ?? null };
      } else if (m.refType === LedgerRefType.EMPLOYEE_PAYMENT) {
        const s = salaries.get(m.refId ?? '');
        type = 'salary';
        detail = { workerName: s?.worker?.fullName ?? null, paymentType: s?.type ?? null };
      } else if (m.refType === LedgerRefType.MONEY_TRANSFER) {
        const t = transfers.get(m.refId ?? '');
        type = inflow ? 'transfer_in' : 'transfer_out';
        detail = {
          from: t ? ref(t.fromPlace) : null,
          to: t ? ref(t.toPlace) : null,
          note: t?.note ?? null,
        };
      } else if (m.refType === LedgerRefType.OWNER_MOVEMENT) {
        type = inflow ? 'owner_contribution' : 'owner_draw';
        detail = { note: ownerMoves.get(m.refId ?? '')?.note ?? null };
      } else if (m.refType === LedgerRefType.MONEY_PLACE) {
        type = 'opening';
      } else if (m.refType === LedgerRefType.CASH_SHIFT) {
        // Smena topshirishdagi sanoq farqi — kassa farqi bilan bir xil
        // ko'rinish, faqat «kun yopish» emas, «smena» deb yoziladi.
        type = 'cash_difference';
        detail = { shift: true, note: m.note };
      } else if (m.refType === LedgerRefType.CASH_CLOSE) {
        type = 'cash_difference';
        detail = { businessDate: closes.get(m.refId ?? '')?.businessDate ?? null };
      } else {
        // Eski inkassatsiya va qo'lda yozuvlar — izohi bilan.
        detail = { note: m.note, encashment: m.entryType === LedgerEntryType.ENCASHMENT };
      }

      return {
        key: `${m.refType}:${m.refKey}`,
        at: m.at,
        type,
        amount: m.net.toFixed(2),
        balanceAfter: running.toFixed(2),
        actorName: m.actorId ? (actors.get(m.actorId)?.fullName ?? null) : null,
        detail,
      };
    });

    return {
      place: {
        ...ref(place),
        userId: place.userId,
        mine: place.userId === user.userId,
        canSend: canManagePlace(place, user),
      },
      from: range.from,
      to: range.to,
      balance: balance.toFixed(2),
      opening: opening.toFixed(2),
      closing: running.toFixed(2),
      totalIn: totalIn.toFixed(2),
      totalOut: totalOut.toFixed(2),
      // Eng yangisi tepada; juda uzun davrda eng oxirgi harakatlar qoladi.
      rows: rows.slice(-MAX_ROWS).reverse(),
      truncated: rows.length > MAX_ROWS,
    };
  }

  private async byId<T extends { id: string }>(
    manager: EntityManager,
    entity: new () => T,
    ids: string[],
    relations: string[],
  ): Promise<Map<string, T>> {
    if (!ids.length) return new Map();
    const rows = await manager.find(entity, {
      where: { id: In(ids) } as never,
      relations,
      withDeleted: true,
    });
    return new Map(rows.map((r) => [r.id, r]));
  }
}
