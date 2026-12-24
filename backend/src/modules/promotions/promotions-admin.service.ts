import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Not, Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { Promotion } from '../../entities/promotion.entity';
import type {
  CreatePromotionDto,
  UpdatePromotionDto,
} from './dto/promotions.dto';
import { DateRangePeriod } from '../../common/dto/date-range-query.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { findGiftByCode } from '../bonus/order-gift';
import {
  normalizePromoCode,
  PROMO_SMS_ATTRIBUTION_SQL,
  promotionShapeError,
  promotionStatus,
  type PromotionStatus,
} from './promotion-rules';

export interface PromotionStats {
  /**
   * Aksiya QO'LLANGAN buyurtmalar (`wins`; bekor qilinganlar va bo'linma
   * bolalarisiz). Kattaroq chegirmaga yutqazgan nomzod va taklif qilganning
   * mukofoti bu yerga kirmaydi.
   */
  orders: number;
  /** Shulardan yopilgani — «ishlatildi». */
  completed: number;
  /** Amalda berilgan chegirma jami (faqat qo'llangan qatorlardan). */
  discountGiven: number;
  /**
   * Limitni band qilgani — `PromotionsService.usage` bilan bir qoida; «Do'st
   * tavsiyasi»da faqat do'stlar (`activeReferralProgram`).
   */
  used: number;
  /** Bog'langan buyurtmalar (yutqazganlari ham) — qoida qulfi uchun. */
  attached: number;
  /**
   * Oxirgi QO'LLANGAN buyurtma ochilgan vaqt (`orders` bilan bir qoida).
   * «Aksiyalar» ro'yxati «N kundan beri ishlatilmadi» deb ogohlantiradi —
   * davr hisobotidan bilib bo'lmaydi (u faqat tanlangan oyni ko'radi).
   */
  lastUsedAt: Date | null;
}

export type PromotionListItem = Promotion & {
  status: PromotionStatus;
  stats: PromotionStats;
};

/**
 * «Aksiyalar nima berdi?» davri. «3 oy» — bugun bilan 90 kun. `all` — aksiya
 * sahifasidagi «Hammasi» (aksiya ochilgandan beri; ro'yxat sahifasi uni
 * so'ramaydi).
 */
export const PROMOTION_REPORT_PERIODS = [
  'thisMonth',
  'lastMonth',
  'last90',
  'all',
] as const;
export type PromotionReportPeriod = (typeof PROMOTION_REPORT_PERIODS)[number];

export interface PromotionReportNumbers {
  /** Aksiya qo'llangan buyurtmalar (bekor qilingan va bo'linma bolalarisiz). */
  orders: number;
  /** Shulardan mijozning birinchi buyurtmasi. */
  newCustomers: number;
  /** Amalda berilgan chegirma. */
  discount: number;
  /**
   * Shundan yopilgan buyurtmalardagisi. Tushum faqat yopilganlardan
   * sanaladi — «har 100 so'm chegirmaga …» nisbati ham shu qismga bo'linadi,
   * aks holda ochiq buyurtmalar aksiyani zararli ko'rsatardi.
   */
  discountCompleted: number;
  /**
   * Yopilgan buyurtmalar tushumi. Faqat rahbar va menejerga — boshqa rolda
   * `null` (operator ham aksiyani boshqarishi mumkin, korxona tushumi esa
   * «Natijalar» dagi kabi faqat ularga; qaror SERVERDA).
   */
  revenue: number | null;
}

export interface PromotionReportRow extends PromotionReportNumbers {
  promotionId: string;
  /** Qayerdan: xodim, bot, Kabinet; `sms` — SMS olgandan keyin (kesishadi). */
  sources: { operator: number; bot: number; app: number; sms: number };
  /** Nomzod bo'lgan, lekin boshqa chegirma kattaroq chiqqan buyurtmalar. */
  lost: number;
  /** Buyurtma eng kam summaga yetmagani uchun qo'llanmagan. */
  belowMin: number;
  /**
   * «Do'st tavsiyasi»: taklif qilganlar mukofotini ishlatgan buyurtmalar.
   * `orders` ga KIRMAYDI — bu eski mijozning buyurtmasi, uni aksiya olib
   * kelmagan. Chegirma puli esa `discount` da bor (u ham aksiya xarajati).
   */
  rewards: number;
}

export interface PromotionReport {
  period: PromotionReportPeriod;
  from: Date;
  to: Date;
  totals: PromotionReportNumbers;
  rows: PromotionReportRow[];
}

/** Aksiya sahifasidagi ro'yxat — shuncha oxirgi buyurtma. */
export const PROMOTION_ORDERS_LIMIT = 100;

export interface PromotionOrderRow {
  orderId: string;
  orderNumber: number;
  status: string;
  /** Holat matni sex / joyida bo'yicha farq qiladi (`OrderStatusBadge`). */
  fulfillmentMode: string | null;
  createdAt: Date;
  source: 'operator' | 'bot' | 'app';
  /** Mijoz aksiya SMS'ini olgandan keyin (`PROMO_SMS_ATTRIBUTION_SQL`). */
  viaSms: boolean;
  /** Amalda berilgan chegirma; o'lchanmagan buyurtmada 0. */
  discount: number;
  customerId: string;
  /** Ismi noma'lum mijozda `null`. */
  customerName: string | null;
  /** Mijozning birinchi buyurtmasi — hisobotdagi «yangi mijoz» qoidasi. */
  newCustomer: boolean;
  /** Taklif qilganning mukofoti (hisobotda `orders` ga kirmaydi). */
  referrerReward: boolean;
}

export interface PromotionOrdersResult {
  /** Jami (ro'yxat `PROMOTION_ORDERS_LIMIT` bilan kesiladi). */
  total: number;
  orders: PromotionOrderRow[];
}

/** Bog'langandan keyin o'zgarmaydigan maydonlar (`UpdatePromotionDto`). */
const LOCKED_AFTER_USE = [
  'code',
  'rewardType',
  'rewardValue',
  'maxDiscount',
  'minOrderAmount',
  // Do'sti buyurtma bergan mijozga «30 000, 90 kun» deb aytilgan: mukofot
  // do'stning buyurtmasi yakunlanganda shu maydonlardan yoziladi.
  'referrerRewardAmount',
  'referrerValidDays',
] as const;

const toNum = (v: number | null | undefined) =>
  v == null ? null : v.toFixed(2);

/** «Aksiyalar» sahifasi: yaratish, tahrirlash, ro'yxat (natijalari bilan). */
@Injectable()
export class PromotionsAdminService {
  constructor(
    @InjectRepository(Promotion)
    private readonly repo: Repository<Promotion>,
    private readonly tenantService: TenantService,
  ) {}

  async list(): Promise<PromotionListItem[]> {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.repo.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
    });
    const stats = await this.statsFor(companyId);
    const now = new Date();
    return rows.map((p) => {
      const s = stats.get(p.id) ?? {
        orders: 0,
        completed: 0,
        discountGiven: 0,
        used: 0,
        attached: 0,
        lastUsedAt: null,
      };
      return Object.assign(p, {
        status: promotionStatus(p, s.used, now),
        stats: s,
      });
    });
  }

  async get(id: string): Promise<PromotionListItem> {
    const item = (await this.list()).find((p) => p.id === id);
    if (!item) throw new NotFoundException('Aksiya topilmadi');
    return item;
  }

  async create(dto: CreatePromotionDto, actorId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const entity = this.repo.create({
      companyId,
      name: dto.name.trim(),
      kind: dto.kind,
      code:
        dto.kind === 'code' && dto.code ? normalizePromoCode(dto.code) : null,
      rewardType: dto.rewardType,
      rewardValue: dto.rewardValue.toFixed(2),
      maxDiscount: dto.rewardType === 'percent' ? toNum(dto.maxDiscount) : null,
      minOrderAmount: toNum(dto.minOrderAmount),
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      totalLimit: dto.totalLimit ?? null,
      // Bo'sh qoldirilsa — bir mijozga bir marta (eng xavfsiz standart).
      perCustomerLimit:
        dto.perCustomerLimit === undefined ? 1 : dto.perCustomerLimit,
      newCustomersOnly: dto.newCustomersOnly ?? false,
      channels: dto.kind === 'channel' ? (dto.channels ?? null) : null,
      referrerRewardAmount:
        dto.kind === 'referral' ? toNum(dto.referrerRewardAmount) : null,
      referrerValidDays:
        dto.kind === 'referral' ? (dto.referrerValidDays ?? 90) : null,
      // Do'st tavsiyasi — faqat birinchi buyurtma (qoidaning o'zi), bir
      // mijozga bir marta.
      ...(dto.kind === 'referral'
        ? { newCustomersOnly: false, perCustomerLimit: null }
        : {}),
      isActive: dto.isActive ?? true,
      createdById: actorId,
    });
    this.assertShape(entity);
    // Faqat YARATISHDA: tahrirda o'tgan sana — aksiyani muddatidan oldin
    // tugatishning qonuniy yo'li. Yangi aksiya esa «Tugagan» bo'lib tug'ilardi.
    if (entity.endsAt && entity.endsAt.getTime() <= Date.now()) {
      throw new BadRequestException(
        'Tugash sanasi o‘tib ketgan — bugundan keyingi kunni tanlang',
      );
    }
    await this.assertCodeFree(companyId, entity.code, null);
    await this.assertOneReferral(entity);
    const saved = await this.saveUnique(entity);
    return this.get(saved.id);
  }

  async update(id: string, dto: UpdatePromotionDto) {
    const companyId = this.tenantService.requireCompanyId();
    const p = await this.repo.findOne({ where: { id, companyId } });
    if (!p) throw new NotFoundException('Aksiya topilmadi');

    const stats = (await this.statsFor(companyId)).get(id);
    // Yutqazgan nomzod ham qulflaydi: ochiq buyurtmada qoida o'zgarsa g'olib
    // almashib, mijozga aytilgan chegirma o'zgarardi.
    if (stats && stats.attached > 0) {
      const touched = LOCKED_AFTER_USE.filter((k) => dto[k] !== undefined);
      const changed = touched.filter((k) => {
        const next =
          k === 'code' && dto.code ? normalizePromoCode(dto.code) : dto[k];
        // Summa bazadan matn («30000.00»), kun soni — son bo'lib keladi.
        return typeof next === 'number'
          ? p[k] == null || Number(p[k]) !== next
          : next !== p[k];
      });
      if (changed.length) {
        throw new BadRequestException(
          'Aksiya buyurtmalarda ishlatilgan — kod va chegirmani o‘zgartirib bo‘lmaydi. Yangi aksiya oching yoki buni to‘xtating.',
        );
      }
    }

    if (dto.name !== undefined) p.name = dto.name.trim();
    if (dto.code !== undefined && p.kind === 'code') {
      p.code = normalizePromoCode(dto.code);
    }
    if (dto.rewardType !== undefined) p.rewardType = dto.rewardType;
    if (dto.rewardValue !== undefined)
      p.rewardValue = dto.rewardValue.toFixed(2);
    if (dto.maxDiscount !== undefined) p.maxDiscount = toNum(dto.maxDiscount);
    if (p.rewardType === 'amount') p.maxDiscount = null;
    if (dto.minOrderAmount !== undefined) {
      p.minOrderAmount = toNum(dto.minOrderAmount);
    }
    if (dto.startsAt !== undefined) {
      p.startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    }
    if (dto.endsAt !== undefined) {
      p.endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    }
    if (dto.totalLimit !== undefined) p.totalLimit = dto.totalLimit;
    if (dto.perCustomerLimit !== undefined) {
      p.perCustomerLimit = dto.perCustomerLimit;
    }
    if (dto.newCustomersOnly !== undefined) {
      p.newCustomersOnly = dto.newCustomersOnly;
    }
    if (dto.channels !== undefined && p.kind === 'channel') {
      p.channels = dto.channels;
    }
    if (p.kind === 'referral') {
      if (dto.referrerRewardAmount !== undefined) {
        p.referrerRewardAmount = toNum(dto.referrerRewardAmount);
      }
      if (dto.referrerValidDays !== undefined) {
        p.referrerValidDays = dto.referrerValidDays;
      }
    }
    if (dto.isActive !== undefined) p.isActive = dto.isActive;

    this.assertShape(p);
    await this.assertCodeFree(companyId, p.code, p.id);
    await this.assertOneReferral(p);
    await this.saveUnique(p);
    return this.get(p.id);
  }

  /**
   * `assertCodeFree` bilan saqlash orasida boshqasi shu kodni olishi mumkin
   * (tugma ikki marta bosildi) — indeks xatosi o'rniga tushunarli javob.
   */
  private async saveUnique(p: Promotion): Promise<Promotion> {
    try {
      return await this.repo.save(p);
    } catch (err) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException('Bu kod boshqa aksiyada band');
      }
      throw err;
    }
  }

  private assertShape(p: Promotion) {
    const error = promotionShapeError({
      kind: p.kind,
      code: p.code,
      rewardType: p.rewardType,
      rewardValue: Number(p.rewardValue),
      maxDiscount: p.maxDiscount == null ? null : Number(p.maxDiscount),
      minOrderAmount:
        p.minOrderAmount == null ? null : Number(p.minOrderAmount),
      startsAt: p.startsAt,
      endsAt: p.endsAt,
      channels: p.channels,
      referrerRewardAmount:
        p.referrerRewardAmount == null ? null : Number(p.referrerRewardAmount),
      referrerValidDays: p.referrerValidDays,
    });
    if (error) throw new BadRequestException(error);
  }

  /**
   * Bir vaqtda bitta faol «Do'st tavsiyasi»: havola bitta, mijozga «unga
   * 20 000, sizga 30 000» deb bitta va'da aytiladi. Ikkitasi bo'lsa qaysi
   * biri ishlashini mijoz ham, xodim ham bilmasdi.
   */
  private async assertOneReferral(p: Promotion) {
    const now = new Date();
    const ended = (x: Promotion) => x.endsAt != null && x.endsAt <= now;
    if (p.kind !== 'referral' || !p.isActive || ended(p)) return;
    // Muddati o'tgani `isActive` bo'lib qoladi — u yangisini to'smaydi.
    const base = {
      companyId: p.companyId,
      kind: 'referral' as const,
      isActive: true,
      ...(p.id ? { id: Not(p.id) } : {}),
    };
    const other = await this.repo.findOne({
      where: [
        { ...base, endsAt: IsNull() },
        { ...base, endsAt: MoreThan(now) },
      ],
    });
    if (other) {
      throw new ConflictException(
        `«${other.name}» allaqachon faol — avval uni to‘xtating`,
      );
    }
  }

  private async assertCodeFree(
    companyId: string,
    code: string | null,
    selfId: string | null,
  ) {
    if (!code) return;
    const other = await this.repo.findOne({
      where: { companyId, code },
      select: ['id'],
    });
    if (other && other.id !== selfId) {
      throw new ConflictException('Bu kod boshqa aksiyada band');
    }
    // Shaxsiy promokod bilan bir xil bo'lsa, mijoz o'z sovg'asi o'rniga aksiyani olardi.
    const gift = await findGiftByCode(
      this.repo.manager,
      companyId,
      code,
      false,
    );
    if (gift) {
      throw new ConflictException('Bu kod bitta mijozga shaxsiy berilgan');
    }
  }

  /**
   * Natijalar `PromotionsService.usage` bilan bir qoidada: bekor qilingan
   * buyurtma kirmaydi. Berilgan chegirma bo'linma bolalarini ham qo'shadi —
   * pul ikkala yarmida ham berilgan.
   */
  /**
   * «Aksiyalar nima berdi?» — davr buyurtma OCHILGAN kun bo'yicha. Faqat
   * qo'llangan nomzod (`wins`) sanaladi: o'lchanmagan buyurtmada ikkala
   * nomzod ham band (har birida sanaladi, jami esa buyurtma bo'yicha bitta).
   * Tushum faqat yopilganlardan — o'lchanmagan summa yakuniy emas.
   */
  async report(
    period: PromotionReportPeriod,
    seesRevenue: boolean,
    now = new Date(),
  ): Promise<PromotionReport> {
    const companyId = this.tenantService.requireCompanyId();
    const range =
      period === 'all'
        ? { from: new Date(0), to: now }
        : period === 'last90'
          ? (() => {
              const r = resolveDateRange(
                { period: DateRangePeriod.LAST30 },
                now,
              )!;
              return {
                from: new Date(r.from.getTime() - 60 * 24 * 3600 * 1000),
                to: r.to,
              };
            })()
          : resolveDateRange(
              {
                period:
                  period === 'lastMonth'
                    ? DateRangePeriod.LAST_MONTH
                    : DateRangePeriod.THIS_MONTH,
              },
              now,
            )!;
    const base = `WITH r AS (
      SELECT op.promotion_id, op.source, op.wins,
             op.split_from_order_id IS NOT NULL AS split,
             op.referral_role IS NOT DISTINCT FROM 'referrer' AS reward,
             o.id AS order_id, o.status, o.total_amount, o.promo_discount_amount,
             op.referral_role IS DISTINCT FROM 'referrer'
               AND o.subtotal_amount < COALESCE(p.min_order_amount, 0) AS below_min,
             ${PROMO_SMS_ATTRIBUTION_SQL} AS via_sms,
             NOT EXISTS (
               SELECT 1 FROM orders o2
                WHERE o2.company_id = o.company_id
                  AND o2.customer_id = o.customer_id
                  AND o2.status <> 'cancelled'
                  AND o2.parent_order_id IS NULL
                  AND o2.created_at < o.created_at) AS first_order
        FROM order_promotions op
        JOIN orders o ON o.id = op.order_id
        LEFT JOIN promotions p ON p.id = op.promotion_id
       WHERE op.company_id = $1 AND op.removed_at IS NULL
         -- Xodim sovg'asi ham shu jadvalda, lekin u aksiya emas.
         AND op.promotion_id IS NOT NULL
         AND o.status <> 'cancelled'
         AND o.created_at >= $2 AND o.created_at <= $3)`;
    const params = [companyId, range.from, range.to];
    type Raw = {
      orders: number;
      new_customers: number;
      discount: string;
      discount_completed: string;
      revenue: string;
    };
    const numbers = `
      COUNT(DISTINCT order_id) FILTER (WHERE wins AND NOT split AND NOT reward)::int AS orders,
      COUNT(DISTINCT order_id) FILTER (WHERE wins AND NOT split AND NOT reward AND first_order)::int AS new_customers,
      COALESCE(SUM(promo_discount_amount) FILTER (WHERE wins), 0) AS discount,
      COALESCE(SUM(promo_discount_amount) FILTER (WHERE wins AND status = 'completed'), 0) AS discount_completed,
      COALESCE(SUM(total_amount) FILTER (WHERE wins AND NOT reward AND status = 'completed'), 0) AS revenue`;
    const [rows, [total]] = await Promise.all([
      this.repo.manager.query<
        (Raw & {
          promotion_id: string;
          operator: number;
          bot: number;
          app: number;
          sms: number;
          lost: number;
          below_min: number;
          rewards: number;
        })[]
      >(
        `${base} SELECT promotion_id, ${numbers},
           COUNT(*) FILTER (WHERE wins AND NOT split AND NOT reward AND source = 'operator')::int AS operator,
           COUNT(*) FILTER (WHERE wins AND NOT split AND NOT reward AND source = 'bot')::int AS bot,
           COUNT(*) FILTER (WHERE wins AND NOT split AND NOT reward AND source = 'app')::int AS app,
           COUNT(*) FILTER (WHERE wins AND NOT split AND NOT reward AND via_sms)::int AS sms,
           COUNT(*) FILTER (WHERE NOT wins AND NOT split AND NOT reward AND NOT below_min)::int AS lost,
           COUNT(*) FILTER (WHERE NOT wins AND NOT split AND below_min)::int AS below_min,
           COUNT(DISTINCT order_id) FILTER (WHERE wins AND NOT split AND reward)::int AS rewards
          FROM r GROUP BY promotion_id`,
        params,
      ),
      this.repo.manager.query<Raw[]>(
        `${base} SELECT ${numbers} FROM r`,
        params,
      ),
    ]);
    const nums = (x: Raw | undefined): PromotionReportNumbers => ({
      orders: x?.orders ?? 0,
      newCustomers: x?.new_customers ?? 0,
      discount: Number(x?.discount) || 0,
      discountCompleted: Number(x?.discount_completed) || 0,
      revenue: seesRevenue ? Number(x?.revenue) || 0 : null,
    });
    return {
      period,
      from: range.from,
      to: range.to,
      totals: nums(total),
      rows: rows.map((x) => ({
        promotionId: x.promotion_id,
        ...nums(x),
        sources: { operator: x.operator, bot: x.bot, app: x.app, sms: x.sms },
        lost: x.lost,
        belowMin: x.below_min,
        rewards: x.rewards,
      })),
    };
  }

  /**
   * Aksiya QO'LLANGAN buyurtmalar (aksiya sahifasi, rahbar 2026-12-03). Hisobot
   * bilan bir qoida: `wins`, bo'linma bolasi va bekor qilingan kirmaydi.
   * Yutqazgan nomzodlar ro'yxatga kirmaydi — ular hisobotda `lost` soni bilan
   * aytiladi. Rejected: ularni ham kulrang qator qilish — ro'yxat «aksiya
   * nima berdi» degan savoldan chalg'irdi. Oxirgi `PROMOTION_ORDERS_LIMIT` ta.
   */
  async orders(id: string): Promise<PromotionOrdersResult> {
    const companyId = this.tenantService.requireCompanyId();
    const exists = await this.repo.exist({ where: { id, companyId } });
    if (!exists) throw new NotFoundException('Aksiya topilmadi');
    const rows = await this.repo.manager.query<
      {
        order_id: string;
        order_number: number;
        status: string;
        fulfillment_mode: string | null;
        created_at: Date;
        source: 'operator' | 'bot' | 'app';
        discount: string;
        customer_id: string;
        customer_name: string | null;
        first_order: boolean;
        referrer_reward: boolean;
        via_sms: boolean;
        total: number;
      }[]
    >(
      `SELECT o.id AS order_id, o.order_number, o.status, o.fulfillment_mode, o.created_at,
              op.source, o.promo_discount_amount AS discount,
              c.id AS customer_id,
              CASE WHEN c.name_unknown THEN NULL ELSE c.full_name END AS customer_name,
              NOT EXISTS (
                SELECT 1 FROM orders o2
                 WHERE o2.company_id = o.company_id
                   AND o2.customer_id = o.customer_id
                   AND o2.status <> 'cancelled'
                   AND o2.parent_order_id IS NULL
                   AND o2.created_at < o.created_at) AS first_order,
              op.referral_role IS NOT DISTINCT FROM 'referrer' AS referrer_reward,
              ${PROMO_SMS_ATTRIBUTION_SQL} AS via_sms,
              COUNT(*) OVER ()::int AS total
         FROM order_promotions op
         JOIN orders o ON o.id = op.order_id
         JOIN customers c ON c.id = o.customer_id
        WHERE op.company_id = $1 AND op.promotion_id = $2
          AND op.removed_at IS NULL AND op.wins
          AND op.split_from_order_id IS NULL
          AND o.status <> 'cancelled'
        ORDER BY o.created_at DESC
        LIMIT ${PROMOTION_ORDERS_LIMIT}`,
      [companyId, id],
    );
    return {
      total: rows[0]?.total ?? 0,
      orders: rows.map((r) => ({
        orderId: r.order_id,
        orderNumber: r.order_number,
        status: r.status,
        fulfillmentMode: r.fulfillment_mode,
        createdAt: new Date(r.created_at),
        source: r.source,
        viaSms: r.via_sms,
        discount: Number(r.discount) || 0,
        customerId: r.customer_id,
        customerName: r.customer_name,
        newCustomer: r.first_order && !r.referrer_reward,
        referrerReward: r.referrer_reward,
      })),
    };
  }

  private async statsFor(
    companyId: string,
  ): Promise<Map<string, PromotionStats>> {
    const rows = await this.repo.manager.query<
      {
        promotion_id: string;
        orders: number;
        completed: number;
        discount_given: string;
        used: number;
        attached: number;
        last_used_at: Date | null;
      }[]
    >(
      `SELECT op.promotion_id,
              COUNT(*) FILTER (WHERE op.split_from_order_id IS NULL AND op.wins
                                 AND op.referral_role IS DISTINCT FROM 'referrer')::int AS orders,
              COUNT(*) FILTER (WHERE op.split_from_order_id IS NULL AND op.wins
                                 AND op.referral_role IS DISTINCT FROM 'referrer'
                                 AND o.status = 'completed')::int AS completed,
              COALESCE(SUM(o.promo_discount_amount) FILTER (WHERE op.wins), 0) AS discount_given,
              COUNT(*) FILTER (WHERE op.split_from_order_id IS NULL
                                 AND op.referral_role IS DISTINCT FROM 'referrer'
                                 AND (op.wins OR o.status <> 'completed'))::int AS used,
              COUNT(*) FILTER (WHERE op.split_from_order_id IS NULL)::int AS attached,
              MAX(o.created_at) FILTER (WHERE op.split_from_order_id IS NULL AND op.wins) AS last_used_at
         FROM order_promotions op
         JOIN orders o ON o.id = op.order_id
        WHERE op.company_id = $1
          AND op.removed_at IS NULL
          AND o.status <> 'cancelled'
        GROUP BY op.promotion_id`,
      [companyId],
    );
    return new Map(
      rows.map((r) => [
        r.promotion_id,
        {
          orders: r.orders,
          completed: r.completed,
          discountGiven: Number(r.discount_given) || 0,
          used: r.used,
          attached: r.attached,
          lastUsedAt: r.last_used_at ? new Date(r.last_used_at) : null,
        },
      ]),
    );
  }
}
