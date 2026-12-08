import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import {
  MoneyPlaceKind,
  OrderFulfillmentMode,
  ServiceFulfillmentScope,
  UserRole,
} from '../../common/enums';
import { catalogUnitPrice } from '../../common/utils/order-pricing.util';
import { TenantService } from '../../common/services/tenant.service';
import {
  buildReadiness,
  earnsUnitRate,
  isPayPlanConfigured,
  readinessSummary,
  requiresPayPlan,
  serviceUsedBySide,
  workSidesForRole,
} from '../../common/settings/company-readiness';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import { PayrollService } from '../payroll/payroll.service';

/**
 * Xizmat qaysi bajarish turida NARXLI. «Ikkalasi» doirasida sex va joyida
 * narxi alohida bo'lishi mumkin — buyurtma ochishdagi tekshiruv
 * (`assertCanOpenOrder`) bilan bir xil qoida, aks holda ro'yxat «tayyor»
 * deb tursa-yu, buyurtma ochilmasdi.
 */
function pricedScopesOf(service: Service): ServiceFulfillmentScope[] {
  const workshop = catalogUnitPrice(service, OrderFulfillmentMode.WORKSHOP) > 0;
  if (service.fulfillmentScope !== ServiceFulfillmentScope.BOTH) {
    return workshop ? [service.fulfillmentScope] : [];
  }
  const onSite = catalogUnitPrice(service, OrderFulfillmentMode.ON_SITE) > 0;
  if (workshop && onSite) return [ServiceFulfillmentScope.BOTH];
  if (workshop) return [ServiceFulfillmentScope.WORKSHOP];
  return onSite ? [ServiceFulfillmentScope.ON_SITE] : [];
}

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
  ) {}

  async get() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');

    const [services, staff, cashWithoutOpening, ownerCashCount] = await Promise.all([
      this.serviceRepo.find({ where: { companyId, isActive: true } }),
      this.userRepo.find({ where: { companyId, isActive: true } }),
      this.placeRepo.find({
        where: {
          companyId,
          kind: In([MoneyPlaceKind.CASH_DRAWER, MoneyPlaceKind.OWNER_CASH]),
          archivedAt: IsNull(),
          // 0 so'm ham kiritilgan hisoblanadi (`opening_confirmed_at`).
          openingConfirmedAt: IsNull(),
        },
        relations: { user: true },
        order: { createdAt: 'ASC' },
      }),
      this.placeRepo.count({
        where: {
          companyId,
          kind: MoneyPlaceKind.OWNER_CASH,
          archivedAt: IsNull(),
        },
      }),
    ]);
    // Kassa nomi ekranda o'z tilida chiziladi — bu yerda faqat KOD yoki
    // kassaning o'z nomi (`ReadinessInput.cashPlacesWithoutOpening`).
    const placeCodes = cashWithoutOpening.map((p) => {
      if (p.kind === MoneyPlaceKind.OWNER_CASH) {
        return ownerCashCount > 1 && p.user?.fullName
          ? `owner_cash:${p.user.fullName}`
          : 'owner_cash';
      }
      return p.name?.trim() || 'cash_drawer';
    });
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
      for (const side of workSidesForRole(
        worker.role,
        worker.workshopExtraJobs,
      )) {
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
      pricedServiceScopes: services.flatMap(pricedScopesOf),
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
      activeCashiers: staff.filter((u) => u.role === UserRole.CASHIER).length,
      profile: {
        customerPhone: company.customerPhone,
        address: company.address,
      },
      cashPlacesWithoutOpening: placeCodes,
      workshopLocation: !!resolveAttendanceRules(company.attendanceRules)
        .location,
      clickEnabled: !!company.clickOnlineEnabled,
      customerBot: !!company.telegramBotToken,
    });
    return { items, ...readinessSummary(items) };
  }
}
