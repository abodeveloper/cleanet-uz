import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CompanyPlan } from '../../entities/company-plan.entity';
import type { CompanyFeature } from '../entitlements/features';
import {
  hasFeature,
  sanitizeEntitlementOverrides,
  sanitizePlanFeatures,
  type PlanAccess,
} from '../entitlements/plan-features';
import { PlatformTenantService } from './platform-tenant.service';

/**
 * Tarif eshigi: korxonada funksiya OCHIQMI (tarif + super admin qo'shimchasi).
 * Har eshik (AI, bot, SMS, Kabinet …) shu bitta chaqiruvni qiladi; qaror sof
 * funksiyada (`hasFeature`). Keshlanadi: bot va SMS har xabarda so'raydi.
 * Tarif yoki qo'shimcha o'zgarganda `invalidate` / `invalidatePlans`.
 *
 * Platformaning o'z korxonasi va yo'q tarif kodi — hammasi ochiq: xato
 * sozlama korxonani jim o'chirib qo'ymasin (FK buni bazada ham to'sadi).
 */
@Injectable()
export class CompanyFeaturesService {
  private readonly ttlMs = 60_000;
  private readonly cache = new Map<
    string,
    { access: PlanAccess | null; expiresAt: number }
  >();
  private plans: { byCode: Map<string, string[]>; expiresAt: number } | null =
    null;

  constructor(
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(CompanyPlan)
    private readonly planRepo: Repository<CompanyPlan>,
    private readonly platformTenant: PlatformTenantService,
  ) {}

  invalidate(companyId?: string): void {
    if (companyId) this.cache.delete(companyId);
    else this.cache.clear();
  }

  invalidatePlans(): void {
    this.plans = null;
    this.cache.clear();
  }

  async has(companyId: string, feature: CompanyFeature): Promise<boolean> {
    const access = await this.access(companyId);
    return access === null || hasFeature(access, feature);
  }

  /**
   * Yoqish eshigi: tarif bermagan funksiyani rahbar YOQA olmaydi (o'chirishi
   * doim mumkin). Kod `FEATURE_NOT_IN_PLAN` — ekran shu bo'yicha taniydi.
   */
  async assert(companyId: string, feature: CompanyFeature): Promise<void> {
    if (await this.has(companyId, feature)) return;
    throw new ForbiddenException({
      message:
        'Bu imkoniyat tarifingizda yo‘q. Ulash uchun Cleanet bilan bog‘laning.',
      code: 'FEATURE_NOT_IN_PLAN',
      feature,
    });
  }

  /**
   * Mijoz boti / Kabinet sozlamasi tarif bilan: «buyurtma» va bot AI tarifda
   * bo'lmasa o'chiq ko'rinadi (`withCustomerChannels` obuna uchun qilgani kabi;
   * rahbarning saqlangan tanlovi o'zgarmaydi).
   */
  async withPlan<T extends { ordering: boolean; ai: { enabled: boolean } }>(
    companyId: string,
    settings: T,
  ): Promise<T> {
    const [ordering, ai] = await Promise.all([
      this.has(companyId, 'bot_ordering'),
      this.has(companyId, 'customer_bot_ai'),
    ]);
    if (ordering && ai) return settings;
    return {
      ...settings,
      ordering: settings.ordering && ordering,
      ai: { ...settings.ai, enabled: settings.ai.enabled && ai },
    };
  }

  /** `null` — cheklov yo'q (platforma korxonasi, noma'lum tarif). */
  async access(companyId: string): Promise<PlanAccess | null> {
    const hit = this.cache.get(companyId);
    if (hit && hit.expiresAt > Date.now()) return hit.access;
    const access = await this.load(companyId);
    this.cache.set(companyId, { access, expiresAt: Date.now() + this.ttlMs });
    return access;
  }

  private async load(companyId: string): Promise<PlanAccess | null> {
    if (await this.platformTenant.isPlatform(companyId)) return null;
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'planCode', 'entitlementOverrides'],
    });
    if (!company) return null;
    const features = (await this.planMap()).get(company.planCode);
    if (!features) return null;
    return {
      code: company.planCode,
      features: sanitizePlanFeatures(features),
      overrides: sanitizeEntitlementOverrides(company.entitlementOverrides),
    };
  }

  private async planMap(): Promise<Map<string, string[]>> {
    if (this.plans && this.plans.expiresAt > Date.now())
      return this.plans.byCode;
    const rows = await this.planRepo.find({ select: ['code', 'features'] });
    const byCode = new Map(rows.map((r) => [r.code, r.features ?? []]));
    this.plans = { byCode, expiresAt: Date.now() + this.ttlMs };
    return byCode;
  }
}
