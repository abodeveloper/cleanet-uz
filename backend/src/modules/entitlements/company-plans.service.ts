import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  unmetRequirements,
  type CompanyFeature,
} from '../../common/entitlements/features';
import {
  brokenByOverride,
  sanitizeEntitlementOverrides,
  sanitizePlanFeatures,
  withOverride,
} from '../../common/entitlements/plan-features';
import { DomainAuditAction, DomainAuditEntityType } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { Company } from '../../entities/company.entity';
import { CompanyPlan } from '../../entities/company-plan.entity';
import {
  CreatePlanDto,
  SetCompanyPlanDto,
  SetOverrideDto,
  UpdatePlanDto,
} from './dto/plans.dto';

export interface PlanView {
  code: string;
  name: string;
  monthlyPrice: number | null;
  features: CompanyFeature[];
  /** `null` — platforma qiymati; 0 — cheklanmagan. */
  aiMonthlyUsd: number | null;
  aiDailyUserLimit: number | null;
  smsMonthlyLimit: number | null;
  sortOrder: number;
  /** Yangi korxonalar shu tarifga tushadi; o'chirilmaydi. */
  isDefault: boolean;
  /** Shu tarifdagi korxonalar (arxivdagilar ham — tarif ular uchun ham ishlaydi). */
  companies: number;
}

/**
 * Tariflar va korxonaga tarif berish — faqat super admin. Har o'zgarish
 * platforma jurnaliga (`actor_role = super_admin` — platforma dalili) va
 * kesh tozalanadi: eshiklar darhol yangi tarifni ko'radi.
 */
@Injectable()
export class CompanyPlansService {
  constructor(
    @InjectRepository(CompanyPlan)
    private readonly plans: Repository<CompanyPlan>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly features: CompanyFeaturesService,
    private readonly audit: DomainAuditService,
  ) {}

  async list(): Promise<PlanView[]> {
    const [rows, counts] = await Promise.all([
      this.plans.find({ order: { sortOrder: 'ASC', createdAt: 'ASC' } }),
      this.companies
        .createQueryBuilder('c')
        .select('c.plan_code', 'code')
        .addSelect('COUNT(*)::int', 'n')
        .groupBy('c.plan_code')
        .getRawMany<{ code: string; n: number }>(),
    ]);
    const byCode = new Map(counts.map((c) => [c.code, Number(c.n)]));
    return rows.map((p) => this.view(p, byCode.get(p.code) ?? 0));
  }

  async create(dto: CreatePlanDto, actor: AuthUser): Promise<PlanView> {
    if (await this.plans.exists({ where: { code: dto.code } })) {
      throw new ConflictException('Bu kodli tarif bor');
    }
    const max = await this.plans
      .createQueryBuilder('p')
      .select('COALESCE(MAX(p.sort_order), 0)', 'm')
      .getRawOne<{ m: number }>();
    const features = this.checkedFeatures(dto.features);
    const saved = await this.plans.manager.transaction(async (em) => {
      if (dto.isDefault) await this.clearDefault(em);
      return em.save(
        em.create(CompanyPlan, {
          code: dto.code,
          name: dto.name.trim(),
          monthlyPrice: this.money(dto.monthlyPrice),
          features,
          isDefault: dto.isDefault === true,
          aiMonthlyUsd: this.money(dto.aiMonthlyUsd),
          aiDailyUserLimit: dto.aiDailyUserLimit ?? null,
          smsMonthlyLimit: dto.smsMonthlyLimit ?? null,
          sortOrder: Number(max?.m ?? 0) + 1,
        }),
      );
    });
    await this.log(actor, actor.companyId, 'plan_create', {
      plan: saved.code,
      after: this.view(saved, 0),
    });
    this.features.invalidatePlans();
    return this.view(saved, 0);
  }

  async update(code: string, dto: UpdatePlanDto, actor: AuthUser) {
    const plan = await this.require(code);
    const before = this.view(plan, 0);
    if (dto.name !== undefined) plan.name = dto.name.trim();
    if (dto.monthlyPrice !== undefined)
      plan.monthlyPrice = this.money(dto.monthlyPrice);
    if (dto.features !== undefined)
      plan.features = this.checkedFeatures(dto.features);
    if (dto.isDefault === false && plan.isDefault) {
      throw new BadRequestException(
        'Yangi korxonalar uchun boshqa tarifni belgilang — bu belgi o‘zi o‘tadi',
      );
    }
    if (dto.aiMonthlyUsd !== undefined)
      plan.aiMonthlyUsd = this.money(dto.aiMonthlyUsd);
    if (dto.aiDailyUserLimit !== undefined)
      plan.aiDailyUserLimit = dto.aiDailyUserLimit;
    if (dto.smsMonthlyLimit !== undefined)
      plan.smsMonthlyLimit = dto.smsMonthlyLimit;
    if (dto.sortOrder !== undefined) plan.sortOrder = dto.sortOrder;
    const makeDefault = dto.isDefault === true && !plan.isDefault;
    if (makeDefault) plan.isDefault = true;
    await this.plans.manager.transaction(async (em) => {
      if (makeDefault) await this.clearDefault(em);
      await em.save(plan);
    });
    this.features.invalidatePlans();
    await this.log(actor, actor.companyId, 'plan_update', {
      plan: code,
      before,
      after: this.view(plan, 0),
    });
    return (await this.list()).find((p) => p.code === code);
  }

  /**
   * Tarifni o'chirish. Korxonasi bor tarif faqat `moveTo` bilan — avval hamma
   * korxona shu tarifga o'tadi, keyin tarif o'chadi (2026-12-05, egasi: «tarifni
   * o'chirish degan narsa yo'q»). Korxonaning oylik summasi O'ZGARMAYDI: o'chirish
   * — tarif ro'yxatini tozalash, pulni jimgina o'zgartirish emas (rad etilgan:
   * `setCompanyPlan` kabi yangi tarif narxini qo'yish). FK ham bandini to'sadi.
   */
  async remove(code: string, actor: AuthUser, moveTo?: string) {
    const plan = await this.require(code);
    // Yangi korxonalar shu tarifga tushadi — o'chsa korxona ochilmay qolardi.
    if (plan.isDefault) {
      throw new BadRequestException(
        'Yangi korxonalar shu tarifga tushadi — avval boshqa tarifni belgilang',
      );
    }
    // Oxirgi tarif qolishi shart (egasi, 2026-12-05): tarifsiz platformada yangi
    // korxonani hech qaysi tarifga qo'yib bo'lmaydi. Rad etilgan: bo'sh bo'lsa
    // oxirgisini ham o'chirishga ruxsat (#134 dagi holat).
    if ((await this.plans.count()) <= 1) {
      throw new BadRequestException('Oxirgi tarifni o‘chirib bo‘lmaydi');
    }
    const used = await this.companies.find({
      where: { planCode: code },
      select: { id: true, planCode: true },
    });
    if (used.length > 0 && !moveTo) {
      throw new BadRequestException(
        'Bu tarifda korxonalar bor — avval ularni boshqa tarifga o‘tkazing',
      );
    }
    if (used.length > 0 && moveTo) {
      if (moveTo === code) {
        throw new BadRequestException('Boshqa tarifni tanlang');
      }
      await this.require(moveTo);
    }
    await this.plans.manager.transaction(async (em) => {
      if (used.length > 0) {
        await em.update(Company, { planCode: code }, { planCode: moveTo });
      }
      await em.delete(CompanyPlan, { code });
    });
    this.features.invalidatePlans();
    for (const c of used) {
      this.features.invalidate(c.id);
      await this.log(actor, c.id, 'plan_change', {
        before: { plan: code },
        after: { plan: moveTo },
        reason: 'plan_delete',
      });
    }
    await this.log(actor, actor.companyId, 'plan_delete', {
      plan: code,
      movedTo: used.length > 0 ? moveTo : null,
      companies: used.length,
      before: this.view(plan, used.length),
    });
    return { deleted: true, moved: used.length };
  }

  async setCompanyPlan(
    companyId: string,
    dto: SetCompanyPlanDto,
    actor: AuthUser,
  ) {
    const [company, plan] = await Promise.all([
      this.requireCompany(companyId),
      this.require(dto.planCode),
    ]);
    const before = { plan: company.planCode, monthlyFee: company.monthlyFee };
    company.planCode = plan.code;
    // Summa — taklif: berilmasa tarif narxi; aniq berilsa (yoki null) — shu.
    if (dto.monthlyFee !== undefined) {
      company.monthlyFee = this.money(dto.monthlyFee);
    } else if (plan.monthlyPrice != null) {
      company.monthlyFee = plan.monthlyPrice;
    }
    await this.companies.save(company);
    this.features.invalidate(companyId);
    await this.log(actor, companyId, 'plan_change', {
      before,
      after: { plan: company.planCode, monthlyFee: company.monthlyFee },
    });
    return { planCode: company.planCode, monthlyFee: company.monthlyFee };
  }

  async setOverride(companyId: string, dto: SetOverrideDto, actor: AuthUser) {
    const company = await this.requireCompany(companyId);
    const plan = await this.require(company.planCode);
    const feature = dto.feature as CompanyFeature;
    const before = sanitizeEntitlementOverrides(company.entitlementOverrides);
    const access = {
      code: plan.code,
      features: sanitizePlanFeatures(plan.features),
      overrides: before,
    };
    const after = withOverride(access, feature, dto.mode);
    // Bog'liqlik zanjir bo'lib avtomatik yoqilmaydi/o'chmaydi: qo'shimcha
    // saqlanib qoladi — kerakli qaytgach ham bog'liqi o'chiq turardi
    // (2026-12-06). Super admin tartibni o'zi tanlaydi, server faqat rad etadi.
    const broken = brokenByOverride(access, after);
    if (broken.length > 0) {
      throw new BadRequestException({
        message:
          'Bu o‘zgarish bog‘liq imkoniyatni ishlamay qoldiradi — avval kerakli imkoniyatni yoqing yoki bog‘liqini o‘chiring',
        code: 'FEATURE_REQUIRES',
        features: broken,
      });
    }
    company.entitlementOverrides = after;
    await this.companies.save(company);
    this.features.invalidate(companyId);
    await this.log(actor, companyId, 'entitlement_override', {
      feature,
      mode: dto.mode,
      before: before[feature] ?? null,
      after: after[feature] ?? null,
    });
    return { overrides: after };
  }

  private view(p: CompanyPlan, companies: number): PlanView {
    return {
      code: p.code,
      name: p.name,
      monthlyPrice: p.monthlyPrice == null ? null : Number(p.monthlyPrice),
      features: sanitizePlanFeatures(p.features),
      aiMonthlyUsd: p.aiMonthlyUsd == null ? null : Number(p.aiMonthlyUsd),
      aiDailyUserLimit: p.aiDailyUserLimit ?? null,
      smsMonthlyLimit: p.smsMonthlyLimit ?? null,
      sortOrder: p.sortOrder,
      isDefault: p.isDefault === true,
      companies,
    };
  }

  /** Noma'lum kod tashlanadi; bog'liq funksiyasiz funksiya rad etiladi (`FEATURE_REQUIRES`). */
  private checkedFeatures(raw: string[]): CompanyFeature[] {
    const features = sanitizePlanFeatures(raw);
    const unmet = unmetRequirements(features);
    if (unmet.length > 0) {
      throw new BadRequestException({
        message:
          'Ba’zi imkoniyatlar kerakli boshqa imkoniyatsiz yoqilgan — tahrir oynasidagi ogohlantirishni ko‘ring',
        code: 'FEATURE_REQUIRES',
        features: unmet,
      });
    }
    return features;
  }

  private async clearDefault(em: EntityManager) {
    await em.update(CompanyPlan, { isDefault: true }, { isDefault: false });
  }

  private money(v: number | null | undefined): string | null {
    return v == null ? null : v.toFixed(2);
  }

  private async require(code: string): Promise<CompanyPlan> {
    const plan = await this.plans.findOne({ where: { code } });
    if (!plan) throw new NotFoundException('Tarif topilmadi');
    return plan;
  }

  private async requireCompany(id: string): Promise<Company> {
    const company = await this.companies.findOne({
      where: { id },
      select: ['id', 'planCode', 'monthlyFee', 'entitlementOverrides'],
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    return company;
  }

  /**
   * Korxonaga tegishli yozuv shu korxonaga (uning sahifasidagi jurnalda
   * ko'rinadi); tarifning o'zi — platformaning o'z korxonasiga.
   */
  private async log(
    actor: AuthUser,
    companyId: string | null | undefined,
    note: string,
    snapshot: Record<string, unknown>,
  ) {
    await this.audit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: companyId ?? actor.companyId ?? '',
      action: DomainAuditAction.UPDATE,
      actor,
      note,
      snapshot,
      companyId: companyId ?? actor.companyId ?? undefined,
    });
  }
}
