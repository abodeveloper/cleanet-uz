import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { Service } from '../../entities/service.entity';
import { WorkLogRole } from '../../common/enums';
import {
  earnsUnitRate,
  isPayPlanConfigured,
  payPlanMissingMessage,
  requiresPayPlan,
  workRateMissingMessage,
} from '../../common/settings/company-readiness';
import { PayrollService } from './payroll.service';

export interface WorkPayCheck {
  /** Bajariladigan ish turi — tarif shu tomon bo'yicha olinadi. */
  role: WorkLogRole;
  /** Ish qilinadigan buyumlarning xizmatlari. */
  serviceIds: string[];
}

/**
 * Xodimni ishga qo'yishdan OLDIN ish haqi tayyorligini tekshiradi
 * (qoidalar: `common/settings/company-readiness.ts`).
 *
 * Tekshiruv ish BOSHLANGANDA va TAYINLASHDA chaqiriladi, tugashda emas:
 * gilam yuvib bo'lingach to'siq qo'yish buyumni oqimda qotirib qo'yardi.
 * Allaqachon jamoada turgan xodim qayta tekshirilmaydi — chaqiruvchi faqat
 * YANGI qo'shilayotganlarni uzatadi.
 */
@Injectable()
export class PayReadinessService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly payrollService: PayrollService,
  ) {}

  async assertCanWork(
    companyId: string,
    workerIds: (string | null | undefined)[],
    actorId: string | null,
    work?: WorkPayCheck,
  ): Promise<void> {
    const ids = [...new Set(workerIds.filter((id): id is string => !!id))];
    if (!ids.length) return;

    const workers = (
      await this.userRepo.find({ where: { id: In(ids), companyId } })
    ).filter((w) => requiresPayPlan(w.role));
    if (!workers.length) return;

    const plans = await this.planRepo.find({
      where: { companyId, workerId: In(workers.map((w) => w.id)) },
    });
    const planByWorker = new Map(plans.map((p) => [p.workerId, p]));

    for (const worker of workers) {
      if (!isPayPlanConfigured(planByWorker.get(worker.id))) {
        throw new BadRequestException(
          payPlanMissingMessage(worker.fullName, worker.id === actorId),
        );
      }
    }

    const serviceIds = [...new Set(work?.serviceIds.filter(Boolean) ?? [])];
    if (!work || !serviceIds.length) return;
    const earners = workers.filter((w) =>
      earnsUnitRate(w.role, planByWorker.get(w.id)),
    );
    if (!earners.length) return;

    const services = await this.serviceRepo.find({
      where: { id: In(serviceIds), companyId },
    });
    const settings = await this.payrollService.getSettings();
    for (const worker of earners) {
      const plan = planByWorker.get(worker.id) ?? null;
      for (const service of services) {
        // Muzlatiladigan tarif AYNAN shu funksiyadan — tekshiruv va hisob
        // bir manbaga qaraydi (shaxsiy tarif ham hisobga olinadi).
        const { unitRate } = this.payrollService.snapshotWorkCompletionRates(
          worker,
          settings,
          plan,
          service,
          work.role,
        );
        if (!(Number(unitRate) > 0)) {
          throw new BadRequestException(
            workRateMissingMessage(service.name, work.role, worker.fullName),
          );
        }
      }
    }
  }
}
