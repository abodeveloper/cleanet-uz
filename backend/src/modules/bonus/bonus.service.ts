import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  cashbackOn,
  normalizeBonusProgram,
  type BonusProgram,
} from '../../common/settings/bonus-program';
import { TenantService } from '../../common/services/tenant.service';
import { BonusLot } from '../../entities/bonus-lot.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  bonusBalance,
  bonusExpiresAt,
  type BonusBalance,
  type BonusKind,
} from './bonus-rules';
import {
  applyBonusToOpenOrders,
  releaseOrderBonus,
  settleOrderBonus,
} from './order-bonus';

export interface BonusHistoryRow {
  id: string;
  kind: BonusKind;
  amount: number;
  remaining: number;
  expiresAt: string;
  /** Muddati o'tib yonib ketgan qism (0 — yonmagan). */
  burned: number;
  /** Buyurtma puli qaytarilgani uchun qaytib olingani. */
  reclaimed: number;
  reclaimedAt: string | null;
  note: string | null;
  createdAt: string;
}

/** Bonus ishlatilgan buyurtma (bekor qilinganlar kirmaydi). */
export interface BonusSpentRow {
  orderNumber: number;
  amount: number;
  at: string;
}

export interface CustomerBonusView extends BonusBalance {
  history: BonusHistoryRow[];
  spent: BonusSpentRow[];
}

/** «Yaqinda muddati tugaydi» — shuncha kun ichida. */
export const BONUS_EXPIRING_DAYS = 30;

export interface BonusSummary {
  outstanding: number;
  customers: number;
  grantedThisMonth: number;
  /** Shu oy berilgani manba bo'yicha (berilmagani yo'q). */
  grantedByKind: Partial<Record<BonusKind, number>>;
  spentThisMonth: { amount: number; orders: number };
  burnedThisMonth: number;
  /** `BONUS_EXPIRING_DAYS` kun ichida yonadigani. */
  expiringSoon: { amount: number; customers: number };
}

/**
 * Bonus lotlari (`docs/agents/orders/bonus.md`). Kassaga TEGMAYDI: lot —
 * va'da, pul emas; `ledger_entries` ga hech narsa yozilmaydi.
 */
@Injectable()
export class BonusService {
  constructor(
    @InjectRepository(BonusLot)
    private readonly lotRepo: Repository<BonusLot>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    private readonly tenantService: TenantService,
  ) {}

  /** Xom so'rovlar uchun (Kabinet sovg'alari — `availableGifts`). */
  get manager(): EntityManager {
    return this.lotRepo.manager;
  }

  async program(companyId: string, m?: EntityManager): Promise<BonusProgram> {
    const repo = m ? m.getRepository(Company) : this.companyRepo;
    const row = await repo.findOne({
      where: { id: companyId },
      select: ['id', 'bonusProgram'],
    });
    return normalizeBonusProgram(row?.bonusProgram);
  }

  async currentProgram(): Promise<BonusProgram> {
    return this.program(this.tenantService.requireCompanyId());
  }

  async updateProgram(
    next: Omit<BonusProgram, 'enabledAt' | 'cashbackSince'>,
    now = new Date(),
  ): Promise<BonusProgram> {
    const companyId = this.tenantService.requireCompanyId();
    const prev = await this.program(companyId);
    const program = normalizeBonusProgram({
      ...next,
      enabledAt:
        next.enabled && !prev.enabled ? now.toISOString() : prev.enabledAt,
      cashbackSince:
        cashbackOn(next) && !cashbackOn(prev)
          ? now.toISOString()
          : prev.cashbackSince,
    });
    await this.companyRepo.update({ id: companyId }, { bonusProgram: program });
    return program;
  }

  /**
   * Lot qo'shadi. `dedupeKey` berilsa — ikkinchi marta jim o'tadi (null
   * qaytaradi): sovg'a va keshbek qayta-qayta tushmasin.
   */
  async grant(
    m: EntityManager,
    input: {
      companyId: string;
      customerId: string;
      kind: BonusKind;
      amount: number;
      validMonths: number;
      dedupeKey?: string | null;
      orderId?: string | null;
      note?: string | null;
      createdById?: string | null;
      now?: Date;
    },
  ): Promise<string | null> {
    const amount = Math.floor(input.amount);
    if (amount <= 0) return null;
    const now = input.now ?? new Date();
    const rows: { id: string }[] = await m.query(
      `INSERT INTO bonus_lots
         (company_id, customer_id, kind, amount, remaining, expires_at,
          dedupe_key, order_id, note, created_by_id)
       VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (company_id, customer_id, dedupe_key)
         WHERE dedupe_key IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        input.companyId,
        input.customerId,
        input.kind,
        amount,
        bonusExpiresAt(now, input.validMonths),
        input.dedupeKey ?? null,
        input.orderId ?? null,
        input.note ?? null,
        input.createdById ?? null,
      ],
    );
    const id = rows[0]?.id ?? null;
    // Yangi bonus ochiq buyurtmaga darhol tushadi (`applyBonusToOpenOrders`).
    if (id) {
      const apply = (tx: EntityManager) =>
        applyBonusToOpenOrders(tx, input.companyId, input.customerId, now);
      if (m.queryRunner?.isTransactionActive) await apply(m);
      else await m.transaction(apply);
    }
    return id;
  }

  /**
   * Kabinetda ro'yxatdan o'tgani uchun sovg'a — bir marta. Eski mijoz ham
   * oladi: dastur yoqilgandan keyin Kabinetni birinchi ochganida (rahbar
   * 2026-12-03 — sovg'a mijozni ilovaga olib kelish uchun). Yangi tushgan
   * lot `id` si yoki `null` (oldin olgan). Xabar bilan berish —
   * `CustomerGiftsService.giveKabinetGift`.
   */
  async grantKabinetGift(
    companyId: string,
    customerId: string,
  ): Promise<string | null> {
    const program = await this.program(companyId);
    if (!program.enabled || program.kabinetGift <= 0) return null;
    return this.grant(this.lotRepo.manager, {
      companyId,
      customerId,
      kind: 'kabinet',
      amount: program.kabinetGift,
      validMonths: program.validMonths,
      dedupeKey: 'kabinet',
    });
  }

  /** Mijoz sahifasi uchun — dastur yoqilganmi ham (xodim sozlamani o'qiy olmaydi). */
  async customerView(
    customerId: string,
  ): Promise<CustomerBonusView & { enabled: boolean }> {
    const companyId = this.tenantService.requireCompanyId();
    await this.assertCustomer(companyId, customerId);
    const [view, program] = await Promise.all([
      this.viewFor(companyId, customerId),
      this.program(companyId),
    ]);
    return { ...view, enabled: program.enabled };
  }

  async viewFor(
    companyId: string,
    customerId: string,
    now = new Date(),
  ): Promise<CustomerBonusView> {
    const lots = await this.lotRepo.find({
      where: { companyId, customerId },
      order: { createdAt: 'DESC' },
      take: 200,
    });
    const views = lots.map((l) => ({
      id: l.id,
      remaining: Number(l.remaining),
      expiresAt: l.expiresAt,
    }));
    const spent: { order_number: number; amount: string; at: Date }[] =
      await this.lotRepo.query(
        `SELECT o.order_number, SUM(r.amount) AS amount, MIN(r.created_at) AS at
           FROM bonus_redemptions r JOIN orders o ON o.id = r.order_id
          WHERE r.company_id = $1 AND r.customer_id = $2 AND o.status <> 'cancelled'
          GROUP BY o.order_number ORDER BY at DESC LIMIT 100`,
        [companyId, customerId],
      );
    return {
      ...bonusBalance(views, now),
      spent: spent.map((r) => ({
        orderNumber: Number(r.order_number),
        amount: Number(r.amount),
        at: new Date(r.at).toISOString(),
      })),
      history: lots.map((l) => {
        const expired = l.expiresAt.getTime() <= now.getTime();
        return {
          id: l.id,
          kind: l.kind,
          amount: Number(l.amount),
          remaining: Number(l.remaining),
          expiresAt: l.expiresAt.toISOString(),
          burned: expired ? Number(l.remaining) : 0,
          reclaimed: Number(l.reclaimed),
          reclaimedAt: l.reclaimedAt?.toISOString() ?? null,
          note: l.note,
          createdAt: l.createdAt.toISOString(),
        };
      }),
    };
  }

  /**
   * Mijoz Kabinetda buyurtmaga bonusni ishlatish/ishlatmaslik. Buyurtma
   * qayta hisoblanmaydi — faqat bonus qismi: bonussiz summa = jami + bonus
   * (`recalculateOrderTotal` bilan bir formula). Yopilgan buyurtmada yo'q.
   */
  async setOrderBonusUse(
    companyId: string,
    customerId: string,
    orderNumber: number,
    use: boolean,
  ): Promise<{ amount: number; optOut: boolean }> {
    return this.lotRepo.manager.transaction(async (m) => {
      const [order]: {
        id: string;
        status: string;
        total_amount: string;
        bonus_amount: string;
        paid_amount: string;
      }[] = await m.query(
        `SELECT id, status, total_amount, bonus_amount, paid_amount FROM orders
          WHERE company_id = $1 AND customer_id = $2 AND order_number = $3
          FOR UPDATE`,
        [companyId, customerId, orderNumber],
      );
      if (!order) throw new NotFoundException('Buyurtma topilmadi');
      if (order.status === 'completed' || order.status === 'cancelled') {
        throw new BadRequestException('Buyurtma yopilgan');
      }
      const base =
        (Number(order.total_amount) || 0) + (Number(order.bonus_amount) || 0);
      await releaseOrderBonus(m, order.id);
      const amount = use
        ? await settleOrderBonus(
            m,
            {
              id: order.id,
              companyId,
              customerId,
              status: order.status,
              paidAmount: order.paid_amount,
              bonusOptOut: false,
            },
            base,
          )
        : 0;
      await m.query(
        `UPDATE orders SET bonus_opt_out = $2, bonus_amount = $3, total_amount = $4, updated_at = now()
          WHERE id = $1`,
        [
          order.id,
          !use,
          amount.toFixed(2),
          Math.max(0, base - amount).toFixed(2),
        ],
      );
      return { amount, optOut: !use };
    });
  }

  /**
   * Tug'ilgan kun — mijoz o'zi, BIR MARTA. Keyin o'zgartirib bo'lmaydi
   * (aks holda har oy sovg'a olinardi); xato kiritsa — korxonaga yozadi.
   */
  async setBirthDate(
    companyId: string,
    customerId: string,
    date: string,
    now = new Date(),
  ): Promise<{ birthDate: string }> {
    const d = new Date(`${date}T00:00:00Z`);
    const age = (now.getTime() - d.getTime()) / (365.25 * 86400_000);
    if (Number.isNaN(d.getTime()) || age < 5 || age > 110) {
      throw new BadRequestException('Sana noto‘g‘ri');
    }
    // UPDATE uchun TypeORM `[qatorlar, soni]` qaytaradi.
    const [, affected]: [unknown[], number] = await this.customerRepo.query(
      `UPDATE customers SET birth_date = $3, birth_date_set_at = $4
        WHERE company_id = $1 AND id = $2 AND birth_date IS NULL`,
      [companyId, customerId, date, now],
    );
    if (!affected) {
      throw new BadRequestException('Tug‘ilgan kun allaqachon kiritilgan');
    }
    return { birthDate: date };
  }

  async birthDateOf(companyId: string, customerId: string) {
    const row = await this.customerRepo.findOne({
      where: { id: customerId, companyId },
      select: ['id', 'birthDate'],
    });
    return row?.birthDate ?? null;
  }

  /**
   * «Bonus» sahifasi: mijozlardagi bonus (kompaniyaning va'dasi), bu oy
   * berilgani, ishlatilgani, yongani va 30 kunda yonadigani.
   *
   * «Ishlatildi» — bu oy yakunlangan VA hali ochiq buyurtmalardagi bonus:
   * ochiq buyurtma olgani balansdan allaqachon chiqqan, sanalmasa pul
   * qayerdaligi bilinmasdi.
   */
  async summary(now = new Date()): Promise<BonusSummary> {
    const companyId = this.tenantService.requireCompanyId();
    // Oy boshi — Toshkent vaqti bilan (UTC+5).
    const local = new Date(now.getTime() + 5 * 3600_000);
    const monthStart = new Date(
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - 5 * 3600_000,
    );
    const soon = new Date(now.getTime() + BONUS_EXPIRING_DAYS * 86_400_000);
    const [[row], kinds, [spent]] = await Promise.all([
      this.lotRepo.query<
        {
          outstanding: string;
          customers: string;
          burned: string;
          expiring: string;
          expiring_customers: string;
        }[]
      >(
        `SELECT COALESCE(SUM(remaining) FILTER (WHERE expires_at > $2), 0) AS outstanding,
                COUNT(DISTINCT customer_id) FILTER (WHERE expires_at > $2 AND remaining > 0) AS customers,
                COALESCE(SUM(remaining) FILTER (WHERE expires_at > $3 AND expires_at <= $2), 0) AS burned,
                COALESCE(SUM(remaining) FILTER (WHERE expires_at > $2 AND expires_at <= $4), 0) AS expiring,
                COUNT(DISTINCT customer_id) FILTER (
                  WHERE expires_at > $2 AND expires_at <= $4 AND remaining > 0) AS expiring_customers
           FROM bonus_lots WHERE company_id = $1`,
        [companyId, now, monthStart, soon],
      ),
      this.lotRepo.query<{ kind: BonusKind; amount: string }[]>(
        `SELECT kind, SUM(amount - reclaimed) AS amount FROM bonus_lots
          WHERE company_id = $1
            -- created_at mintaqasiz ustun: solishtirish baza vaqtida bo'lsin.
            AND created_at::timestamptz >= $2::timestamptz
            AND created_at::timestamptz <= $3::timestamptz
          GROUP BY kind`,
        [companyId, monthStart, now],
      ),
      this.lotRepo.query<{ amount: string; orders: string }[]>(
        `SELECT COALESCE(SUM(r.amount), 0) AS amount, COUNT(DISTINCT o.id) AS orders
           FROM bonus_redemptions r JOIN orders o ON o.id = r.order_id
          WHERE r.company_id = $1 AND o.status <> 'cancelled'
            AND (o.status <> 'completed' OR o.completed_at >= $2)`,
        [companyId, monthStart],
      ),
    ]);
    const granted: Partial<Record<BonusKind, number>> = {};
    for (const k of kinds) granted[k.kind] = Number(k.amount);
    return {
      outstanding: Number(row?.outstanding ?? 0),
      customers: Number(row?.customers ?? 0),
      grantedThisMonth: Object.values(granted).reduce((s, v) => s + v, 0),
      grantedByKind: granted,
      spentThisMonth: {
        amount: Number(spent?.amount ?? 0),
        orders: Number(spent?.orders ?? 0),
      },
      burnedThisMonth: Number(row?.burned ?? 0),
      expiringSoon: {
        amount: Number(row?.expiring ?? 0),
        customers: Number(row?.expiring_customers ?? 0),
      },
    };
  }

  private async assertCustomer(companyId: string, customerId: string) {
    const exists = await this.customerRepo.exist({
      where: { id: customerId, companyId },
    });
    if (!exists) throw new NotFoundException('Mijoz topilmadi');
  }
}
