import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { Promotion } from '../../entities/promotion.entity';
import type {
  CreatePromotionDto,
  UpdatePromotionDto,
} from './dto/promotions.dto';
import {
  normalizePromoCode,
  promotionShapeError,
  promotionStatus,
  type PromotionStatus,
} from './promotion-rules';

export interface PromotionStats {
  /** Ishlatilgan buyurtmalar (bekor qilinganlar va bo'linma bolalarisiz). */
  orders: number;
  /** Shulardan yopilgani — «ishlatildi». */
  completed: number;
  /** Amalda berilgan chegirma jami. */
  discountGiven: number;
}

export type PromotionListItem = Promotion & {
  status: PromotionStatus;
  stats: PromotionStats;
};

/** Bog'langandan keyin o'zgarmaydigan maydonlar (`UpdatePromotionDto`). */
const LOCKED_AFTER_USE = [
  'code',
  'rewardType',
  'rewardValue',
  'maxDiscount',
  'minOrderAmount',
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
      };
      return Object.assign(p, {
        status: promotionStatus(p, s.orders, now),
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
      isActive: dto.isActive ?? true,
      createdById: actorId,
    });
    this.assertShape(entity);
    await this.assertCodeFree(companyId, entity.code, null);
    const saved = await this.repo.save(entity);
    return this.get(saved.id);
  }

  async update(id: string, dto: UpdatePromotionDto) {
    const companyId = this.tenantService.requireCompanyId();
    const p = await this.repo.findOne({ where: { id, companyId } });
    if (!p) throw new NotFoundException('Aksiya topilmadi');

    const stats = (await this.statsFor(companyId)).get(id);
    if (stats && stats.orders > 0) {
      const touched = LOCKED_AFTER_USE.filter((k) => dto[k] !== undefined);
      const changed = touched.filter((k) => {
        const next =
          k === 'code' && dto.code
            ? normalizePromoCode(dto.code)
            : typeof dto[k] === 'number'
              ? dto[k].toFixed(2)
              : dto[k];
        return next !== p[k];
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
    if (dto.isActive !== undefined) p.isActive = dto.isActive;

    this.assertShape(p);
    await this.assertCodeFree(companyId, p.code, p.id);
    await this.repo.save(p);
    return this.get(p.id);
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
    });
    if (error) throw new BadRequestException(error);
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
  }

  /**
   * Natijalar `PromotionsService.usage` bilan bir qoidada: bekor qilingan
   * buyurtma kirmaydi. Berilgan chegirma bo'linma bolalarini ham qo'shadi —
   * pul ikkala yarmida ham berilgan.
   */
  private async statsFor(
    companyId: string,
  ): Promise<Map<string, PromotionStats>> {
    const rows = await this.repo.manager.query<
      {
        promotion_id: string;
        orders: number;
        completed: number;
        discount_given: string;
      }[]
    >(
      `SELECT op.promotion_id,
              COUNT(*) FILTER (WHERE op.split_from_order_id IS NULL)::int AS orders,
              COUNT(*) FILTER (WHERE op.split_from_order_id IS NULL
                                 AND o.status = 'completed')::int AS completed,
              COALESCE(SUM(o.promo_discount_amount), 0) AS discount_given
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
        },
      ]),
    );
  }
}
