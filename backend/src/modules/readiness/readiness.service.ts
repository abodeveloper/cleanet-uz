import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  MoneyPlaceKind,
  ServiceFulfillmentScope,
  UserRole,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import {
  buildReadiness,
  earnsUnitRate,
  isPayPlanConfigured,
  readinessSummary,
  requiresPayPlan,
  serviceUsedBySide,
  workSidesForRole,
} from '../../common/settings/company-readiness';
import { PayrollService } from '../payroll/payroll.service';
import { ReviewReadinessDto } from './dto/readiness.dto';

/**
 * Korxonaning ishga tayyorlik RO'YXATI — qoidalar
 * `common/settings/company-readiness.ts` da, bu yerda faqat ma'lumot
 * yig'iladi. To'siqlar (`PayReadinessService`, buyurtma ochish) bilan bir
 * manbaga qaraydi: ro'yxatda «tayyor» bo'lgan narsa ishda to'xtamasin.
 */
@Injectable()
export class ReadinessService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    @InjectRepository(MoneyPlace)
    private readonly placeRepo: Repository<MoneyPlace>,
    private readonly payrollService: PayrollService,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async get() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');

    const [services, staff, cashWithoutOpening] = await Promise.all([
      this.serviceRepo.find({ where: { companyId, isActive: true } }),
      this.userRepo.find({ where: { companyId, isActive: true } }),
      this.placeRepo.count({
        where: {
          companyId,
          kind: In([MoneyPlaceKind.CASH_DRAWER, MoneyPlaceKind.OWNER_CASH]),
          archivedAt: IsNull(),
          openingAt: IsNull(),
        },
      }),
    ]);
    const employees = staff.filter((u) => requiresPayPlan(u.role));
    const plans = employees.length
      ? await this.planRepo.find({
          where: { companyId, workerId: In(employees.map((u) => u.id)) },
        })
      : [];
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));

    // Tarif tekshiruvi to'siq bilan AYNAN bir funksiyadan
    // (`snapshotWorkCompletionRates`) — shaxsiy tarif ham hisobga olinadi.
    const settings = await this.payrollService.getSettings();
    const missingRates = new Set<string>();
    for (const worker of employees) {
      const plan = planByWorker.get(worker.id) ?? null;
      if (!earnsUnitRate(worker.role, plan)) continue;
      for (const side of workSidesForRole(worker.role)) {
        for (const service of services) {
          if (!serviceUsedBySide(service.fulfillmentScope, side)) continue;
          const { unitRate } = this.payrollService.snapshotWorkCompletionRates(
            worker,
            settings,
            plan,
            service,
            side,
          );
          if (!(Number(unitRate) > 0)) missingRates.add(service.name);
        }
      }
    }

    const items = buildReadiness({
      pricedServiceScopes: services
        .filter((s) => Number(s.pricePerUnit) > 0)
        .map((s) => s.fulfillmentScope),
      onSiteInUse:
        staff.some((u) => u.role === UserRole.ON_SITE_WASHER) ||
        services.some(
          (s) => s.fulfillmentScope === ServiceFulfillmentScope.ON_SITE,
        ),
      unconfiguredStaff: employees
        .filter((u) => !isPayPlanConfigured(planByWorker.get(u.id)))
        .map((u) => u.fullName),
      servicesMissingRates: [...missingRates].sort(),
      activeDrivers: staff.filter((u) => u.role === UserRole.DRIVER).length,
      profile: {
        customerPhone: company.customerPhone,
        address: company.address,
      },
      cashPlacesWithoutOpening: cashWithoutOpening,
      clickEnabled: !!company.clickOnlineEnabled,
      customerBot: !!company.telegramBotToken,
      reviewed: company.setupReviewed ?? {},
    });
    return { items, ...readinessSummary(items) };
  }

  async review(dto: ReviewReadinessDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');

    const next = { ...(company.setupReviewed ?? {}) };
    const before = !!next[dto.key];
    if (dto.reviewed) {
      next[dto.key] = { at: new Date().toISOString(), by: actor.userId };
    } else {
      delete next[dto.key];
    }
    if (before !== dto.reviewed) {
      await this.companyRepo.update({ id: companyId }, { setupReviewed: next });
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.COMPANY,
        entityId: companyId,
        action: DomainAuditAction.UPDATE,
        actor,
        // Jurnal sahifasi izohni xom ko'rsatadi — kod emas, o'qiladigan matn.
        note: "Ishga tayyorlik: «ko'rib chiqdim» belgisi",
        snapshot: {
          changes: { [dto.key]: { from: before, to: dto.reviewed } },
        },
      });
    }
    return this.get();
  }
}
