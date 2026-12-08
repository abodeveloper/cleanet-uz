import {
  isWorkshopLeg,
  withAddonPay,
} from '../../../common/utils/service-addons.util';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { NotificationCategory, UserRole,
  ServiceUnitType,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { TenantService } from '../../../common/services/tenant.service';
import { TenantContext } from '../../../common/context/tenant.context';
import { hasWorkRates, isPayrollStaff } from '../../../common/settings/role-pay';
import {
  businessDateLabel,
  businessDayKeyOf,
  businessDayStartUtc,
} from '../../../common/utils/business-time.util';
import { formatSom } from '../../../common/utils/money.util';
import {
  CompensationPlan,
  WageType,
} from '../../../entities/compensation-plan.entity';
import {
  PayRateChange,
  PayRateChangeSource,
  PayRateChangeStatus,
} from '../../../entities/pay-rate-change.entity';
import { PayrollSettings } from '../../../entities/payroll-settings.entity';
import { Service } from '../../../entities/service.entity';
import { User } from '../../../entities/user.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import { NotificationRecipientsService } from '../../notifications/notification-recipients.service';
import { actorLabelUz } from '../../notifications/notification-actor';
import type { RoutedNotification } from '../../notifications/notification.types';
import {
  UpdateCompensationPlanDto,
  UpdatePayrollSettingsDto,
} from '../dto/payroll.dto';
import {
  BaseRateChangeInfo,
  PayrollService,
  ServiceRatePatchRow,
} from '../payroll.service';
import {
  PLAN_RATE_FIELDS,
  SERVICE_RATE_FIELDS,
  SETTINGS_RATE_FIELDS,
  diffWorkRates,
  hasReduction,
  resolveRateEffective,
  splitFields,
  type RateEffectiveInput,
  type ResolvedRateEffective,
  type WorkRateDiff,
  type WorkRateEntry,
} from './rate-change-rules';
import { rateDiffLabelUz } from './rate-change-text';

/** Saqlash javobiga qo'shiladi — ekran nima bo'lganini aytishi uchun. */
export interface RateChangeOutcome {
  /**
   * `applied` — darhol kuchga kirdi; `scheduled` — `effectiveAt` da
   * kuchga kiradi; `none` — hech bir xodimning tarifi o'zgarmadi (darhol
   * saqlandi, sana ahamiyatsiz).
   */
  status: 'applied' | 'scheduled' | 'none';
  id: string | null;
  effectiveAt: string | null;
  /** Tarifi o'zgargan xodimlar soni. */
  affectedCount: number;
}

const NONE: RateChangeOutcome = {
  status: 'none',
  id: null,
  effectiveAt: null,
  affectedCount: 0,
};

type PlanSaveResult = Awaited<
  ReturnType<PayrollService['updateCompensationPlan']>
>;

/** Hisob konteksti — bir marta o'qiladi, simulyatsiya xotirada. */
interface RateContext {
  settings: PayrollSettings;
  workers: User[];
  plans: Map<string, CompensationPlan>;
  services: Service[];
}

/**
 * ISH TARIFI o'zgarishining YAGONA eshigi: xizmat tarifi, korxona
 * foizlari va xodimning shaxsiy tarifi shu yerdan o'tadi.
 *
 * Har o'zgarishda uch savolga javob beriladi:
 * 1. **Kimga ta'sir qiladi?** — har xodimning amaldagi tariflari
 *    o'zgarishdan OLDIN va KEYIN solishtiriladi (`workRateEntries`).
 *    Shaxsiy tarifi bor xodimga korxona tarifi o'zgarganda farq chiqmaydi
 *    va unga xabar bormaydi.
 * 2. **Qachondan?** — `now` darhol qo'llaydi, sana esa `pay_rate_changes`
 *    ga rejalashtiradi; joriy qiymat o'sha paytgacha ESKI qoladi, ya'ni
 *    ish eski narxda yoziladi. Kuchga kirganda scheduler `patch` ni
 *    manbaning o'z yo'li bilan qo'llaydi — ikkinchi yozish yo'li yo'q.
 * 3. **Xabar** — tarifi o'zgargan har bir xodimga.
 *
 * Ish tarifiga tegmaydigan maydonlar (to'lov jadvali, qayta yuvish
 * jarimasi, xizmat nomi/narxi, asosiy maosh) DARHOL saqlanadi.
 */
@Injectable()
export class PayRateChangeService {
  private readonly logger = new Logger(PayRateChangeService.name);

  constructor(
    @InjectRepository(PayRateChange)
    private readonly changeRepo: Repository<PayRateChange>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(CompensationPlan)
    private readonly planRepo: Repository<CompensationPlan>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly tenantService: TenantService,
    private readonly payroll: PayrollService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  // ─── Kirish nuqtalari ─────────────────────────────────────────

  /** `PUT /payroll/settings` — korxona foizlari va hisoblash usuli. */
  async updateSettings(dto: UpdatePayrollSettingsDto, actor: AuthUser) {
    const { rateEffectiveFrom, ...fields } = dto;
    const { rate, rest } = splitFields(fields, SETTINGS_RATE_FIELDS);

    let outcome = NONE;
    if (Object.keys(rate).length) {
      const model = await this.modelFor(PayRateChangeSource.SETTINGS, null);
      outcome = await this.submitChange(model, rate, rateEffectiveFrom, actor, {
        applyNow: async (flat) => {
          await this.payroll.updateSettings(flat);
        },
      });
    }
    // Qolgan maydonlar tarifdan KEYIN: pasaytirish rad etilsa forma yarim
    // saqlanib qolmasin (to'lov jadvali yozilib, tarif yozilmay).
    if (Object.keys(rest).length) await this.payroll.updateSettings(rest);
    return { ...(await this.payroll.getSettings()), rateChange: outcome };
  }

  /** `PUT /payroll/service-rates` — xizmat tariflari jadvali. */
  async updateServiceRates(
    rows: ServiceRatePatchRow[],
    effective: RateEffectiveInput,
    actor: AuthUser,
  ) {
    const outcome = await this.changeServiceRates(rows, effective, actor);
    return { ...(await this.payroll.getServiceRates()), rateChange: outcome };
  }

  /** Xizmat tariflari (jadval ham, xizmat tahriri ham shu yerdan). */
  async changeServiceRates(
    rows: ServiceRatePatchRow[],
    effective: RateEffectiveInput,
    actor: AuthUser,
  ): Promise<RateChangeOutcome> {
    if (!rows.length) return NONE;
    const ids = [...new Set(rows.map((r) => r.serviceId))];
    const known = await this.serviceRepo.count({
      where: { id: In(ids), companyId: this.tenantService.requireCompanyId() },
    });
    if (known !== ids.length) throw new NotFoundException('Xizmat topilmadi');

    const model = await this.modelFor(PayRateChangeSource.SERVICE_RATES, null);
    return this.submitChange(model, serviceFlat(rows), effective, actor, {
      applyNow: async (flat) => {
        await this.payroll.updateServiceRates({ rates: serviceRows(flat) });
      },
    });
  }

  /**
   * `PUT /payroll/plans/:workerId` — xodimning shaxsiy tarifi.
   *
   * Asosiy maosh (oylik/kunlik) bu yerda REJALASHTIRILMAYDI — uning o'z
   * tarixi va o'z sanasi bor (`baseEffectiveFrom`). Lekin o'zgargani
   * haqida xodim BARIBIR xabar oladi.
   */
  async updateCompensationPlan(
    workerId: string,
    dto: UpdateCompensationPlanDto,
    actor: AuthUser,
  ) {
    const { rateEffectiveFrom, ...fields } = dto;
    const companyId = this.tenantService.requireCompanyId();

    // Xodimda bir vaqtda BITTA kelgusi shart. Uning ustiga yana shart
    // qo'yish forma qaysi holatni ko'rsatishi, qaysi sana va «qaytarish»
    // qanday ishlashi haqida hal qilib bo'lmaydigan savollar tug'dirardi
    // (foydalanuvchi: «o'zgartirdim, saqlanmadi», «chalkashib ketdim»).
    // Tuzatish kerak bo'lsa — avval bekor qilinadi, keyin yangisi.
    const pendingPlan = await this.changeRepo.findOne({
      where: {
        companyId,
        workerId,
        source: PayRateChangeSource.PLAN,
        status: PayRateChangeStatus.SCHEDULED,
      },
      order: { effectiveAt: 'ASC' },
    });
    const baseDay = await this.payroll.upcomingBaseRateDay(workerId);
    if (pendingPlan || baseDay) {
      const day =
        [baseDay, pendingPlan ? businessDayKeyOf(pendingPlan.effectiveAt) : null]
          .filter((d): d is string => !!d)
          .sort()[0] ?? '';
      throw new BadRequestException(
        `Xodimda ${businessDateLabel(new Date(`${day}T12:00:00Z`))} dan boshlanadigan yangi shart bor. Boshqa shart qo'yish uchun avval uni bekor qiling.`,
      );
    }
    const { rate, rest } = splitFields(fields, PLAN_RATE_FIELDS);

    let saved: PlanSaveResult | undefined;
    const save = async (patch: Partial<UpdateCompensationPlanDto>) => {
      saved = await this.payroll.updateCompensationPlan(workerId, patch, actor);
    };

    // Solishtirish asosiy qism (oklad, maosh turi) qo'llangan holat ustida:
    // «faqat ish» ga o'tish ish tarifini o'zi yoqadi va u o'zgarish emas.
    const model = await this.modelFor(PayRateChangeSource.PLAN, workerId, rest);
    const outcome = await this.submitChange(
      model,
      rate,
      rateEffectiveFrom,
      actor,
      {
        // Darhol — hammasi BIRGA (ish tarifi o'chirilganda to'lanmagan haq
        // shu chaqiruvda yoziladi).
        applyNow: (flat) => save({ ...rest, ...flat }),
        // Rejalashtirilsa — hozir faqat asosiy qism.
        beforeSchedule: () => save(rest),
      },
    );
    if (!saved) await save(rest);
    if (!saved) throw new Error('Reja saqlanmadi');

    if (saved.baseChange) {
      await this.notifyBaseChange(companyId, workerId, saved.baseChange, actor);
    }

    const { baseChange: _omit, ...plan } = saved;
    void _omit;
    return { ...plan, rateChange: outcome };
  }

  /**
   * Manba MODELI — holatni o'qish, unga o'zgarish yozish (simulyatsiya)
   * va xodimlar farqini hisoblash. Uch manba bitta oqimdan o'tadi
   * (`submitChange`), shuning uchun «rejalashtirilganini hisobga olish»
   * qoidasi ham bitta joyda.
   */
  private async modelFor(
    source: PayRateChangeSource,
    workerId: string | null,
    planRest: Partial<UpdateCompensationPlanDto> = {},
  ): Promise<SourceModel<unknown>> {
    const ctx = await this.loadContext();
    const workerDiffsFor =
      (
        over: (s: unknown) => {
          settings?: PayrollSettings;
          services?: Service[];
        },
      ) =>
      (a: unknown, b: unknown) => {
        const before = this.entriesAll(ctx, over(a));
        const after = this.entriesAll(ctx, over(b));
        const out: Record<string, WorkRateDiff[]> = {};
        for (const [id, entries] of after) {
          const diffs = diffWorkRates(before.get(id) ?? [], entries);
          if (diffs.length) out[id] = diffs;
        }
        return out;
      };

    if (source === PayRateChangeSource.SETTINGS) {
      const model: SourceModel<PayrollSettings> = {
        source,
        workerId: null,
        current: ctx.settings,
        load: () => this.payroll.getSettings(),
        apply: (state, flat) =>
          this.payroll.applySettingsDto({ ...state }, flat),
        read: (state, key) => {
          const v = (state as unknown as Record<string, unknown>)[key];
          return Number(v) || 0;
        },
        fieldChanges: (before, _after, flat) =>
          settingsFieldChanges(before, flat),
        workerDiffs: workerDiffsFor((s) => ({
          settings: s as PayrollSettings,
        })),
        toPatch: (flat) => flat,
        fromPatch: (patch) => patch,
        correctionScope: () => true,
      };
      return model;
    }

    if (source === PayRateChangeSource.SERVICE_RATES) {
      const model: SourceModel<Service[]> = {
        source,
        workerId: null,
        current: ctx.services,
        load: () =>
          this.serviceRepo.find({
            where: { companyId: this.tenantService.requireCompanyId() },
          }),
        apply: (state, flat) => applyServiceFlat(state, flat),
        read: (state, key) => {
          const [id, field] = key.split('|');
          const service = state.find((s) => s.id === id);
          return service ? readRate(service, field) : null;
        },
        fieldChanges: serviceFieldChanges,
        workerDiffs: workerDiffsFor((s) => ({ services: s as Service[] })),
        toPatch: (flat) => ({ rates: serviceRows(flat) }),
        fromPatch: (patch) =>
          serviceFlat((patch.rates as ServiceRatePatchRow[]) ?? []),
        correctionScope: () => true,
      };
      return model;
    }

    // PLAN — bitta xodim.
    const companyId = this.tenantService.requireCompanyId();
    const worker = await this.userRepo.findOne({
      where: { id: workerId!, companyId },
    });
    if (!worker) throw new NotFoundException('Xodim topilmadi');
    // Rahbarga ish haqi hisoblanmaydi — kelgusi shart ham qo'yilmaydi.
    if (!isPayrollStaff(worker.role)) {
      throw new BadRequestException(
        "Korxona rahbariga ish haqi hisoblanmaydi — o'zingizga pulni «Rahbar hisobi» dagi «Pul olish» bilan olasiz",
      );
    }
    const loadPlan = async () =>
      (await this.planRepo.findOne({
        where: { companyId, workerId: worker.id },
      })) ?? this.payroll.newPlanFor(worker, ctx.settings);
    const apply = (state: CompensationPlan, flat: Flat) =>
      this.payroll.applyPlanDto(clonePlan(state), flat, worker, ctx.settings);
    const diffOne = (a: CompensationPlan, b: CompensationPlan) =>
      diffWorkRates(
        this.payroll.workRateEntries(worker, ctx.settings, a, ctx.services),
        this.payroll.workRateEntries(worker, ctx.settings, b, ctx.services),
      );
    const model: SourceModel<CompensationPlan> = {
      source,
      workerId: worker.id,
      current: apply(await loadPlan(), planRest),
      load: loadPlan,
      apply,
      read: (state, key) => {
        const v = (state as unknown as Record<string, unknown>)[key];
        if (key === 'serviceRateOverrides') {
          return JSON.stringify(
            [
              ...((v as { serviceId: string; side?: string; rate: number }[]) ??
                []),
            ]
              .map(
                (o) => `${o.serviceId}:${o.side ?? ''}:${Number(o.rate) || 0}`,
              )
              .sort(),
          );
        }
        if (typeof v === 'boolean') return v ?? null;
        return Number(v) || 0;
      },
      fieldChanges: (before, after) => diffOne(before, after),
      workerDiffs: (a, b) => {
        const diffs = diffOne(a, b);
        return diffs.length ? { [worker.id]: diffs } : {};
      },
      toPatch: (flat) => flat,
      fromPatch: (patch) => patch,
      correctionScope: (change) => change.workerId === worker.id,
    };
    return model;
  }

  // ─── O'qish va bekor qilish ───────────────────────────────────

  /** Rahbar ro'yxati — odatiy: hali kuchga kirmaganlar. */
  async list(status?: PayRateChangeStatus, workerId?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.changeRepo.find({
      where: {
        companyId,
        ...(status ? { status } : {}),
        ...(workerId ? { workerId } : {}),
      },
      order: { effectiveAt: 'ASC', createdAt: 'ASC' },
      take: 100,
    });
    const names = await this.userNames(
      companyId,
      rows.flatMap((r) => [r.workerId, r.createdById]),
    );
    return rows.map((r) => ({
      id: r.id,
      source: r.source,
      status: r.status,
      workerId: r.workerId,
      workerName: r.workerId ? (names.get(r.workerId) ?? null) : null,
      effectiveAt: r.effectiveAt,
      appliedAt: r.appliedAt,
      createdAt: r.createdAt,
      createdByName: r.createdById ? (names.get(r.createdById) ?? null) : null,
      changes: r.fieldChanges,
      affectedCount: Object.keys(r.workerChanges ?? {}).length,
      // Shaxsiy reja o'zgarishining o'zi — tahrir oynasi formani
      // REJALASHTIRILGAN holat bilan to'ldiradi. Aks holda forma bugungi
      // ish tarifini ko'rsatar va o'zgartirmasdan «Saqlash» rejani jimgina
      // bekor qilardi (so'ralgan = hozirgi ≠ kutilgan).
      patch: r.source === PayRateChangeSource.PLAN ? r.patch : null,
    }));
  }

  /**
   * Bitta xodimga TEGISHLI o'zgarishlar — uning o'z farqi bilan
   * (korxona tarifi o'zgarganda ham). Xodimning «tarifim qachon, qanday
   * o'zgargan?» degan savoliga javob; bekor qilinganlari ko'rsatilmaydi.
   */
  async forWorker(workerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.changeRepo
      .createQueryBuilder('c')
      .where('c.company_id = :companyId', { companyId })
      .andWhere('c.status IN (:...statuses)', {
        statuses: [PayRateChangeStatus.SCHEDULED, PayRateChangeStatus.APPLIED],
      })
      .andWhere('jsonb_exists(c.worker_changes, :workerId)', { workerId })
      .orderBy('c.effective_at', 'DESC')
      .addOrderBy('c.created_at', 'DESC')
      .take(50)
      .getMany();
    // Bir lahzadagi o'zgarishlar (korxona tarifi + shaxsiy tarif) xodim
    // uchun BITTA natija: «nimadan» — birinchisidan, «nimaga» —
    // oxirgisidan. Aks holda ertaga «5 → 4» va «5 → 10» ikkalasi turardi,
    // holbuki xodim 10% oladi.
    const groups = new Map<string, PayRateChange[]>();
    for (const r of [...rows].reverse()) {
      const key = `${r.status}:${new Date(r.effectiveAt).getTime()}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.values()]
      .map((group) => ({
        id: group[group.length - 1].id,
        source: group[group.length - 1].source,
        status: group[0].status,
        effectiveAt: group[0].effectiveAt,
        appliedAt: group[group.length - 1].appliedAt,
        changes: netDiffs(group.map((r) => r.workerChanges[workerId] ?? [])),
      }))
      .filter((g) => g.changes.length)
      .reverse();
  }

  /**
   * Kuchga kirmagan o'zgarishni bekor qilish. Xodimlar allaqachon
   * «ertadan 1700» deb xabar olgan — ularga «bekor qilindi» ham boradi,
   * aks holda odam kutgan oshirishni ko'rmay hayron bo'lardi.
   */
  async cancel(id: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const res = await this.changeRepo.update(
      { id, companyId, status: PayRateChangeStatus.SCHEDULED },
      {
        status: PayRateChangeStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledById: actor.userId,
      },
    );
    if (!res.affected) {
      throw new BadRequestException(
        "Bu o'zgarish allaqachon kuchga kirgan yoki bekor qilingan",
      );
    }
    const change = await this.changeRepo.findOneByOrFail({ id, companyId });
    // Shaxsiy reja — BITTA shart: o'sha kundan boshlanadigan asosiy maosh
    // o'zgarishi ham bekor bo'ladi (`cancelUpcomingBaseRate`).
    if (change.source === PayRateChangeSource.PLAN && change.workerId) {
      await this.payroll.cancelUpcomingBaseRate(
        change.workerId,
        businessDayKeyOf(change.effectiveAt),
        actor.userId,
      );
    }
    await this.notifyWorkers(
      companyId,
      { id: change.id, effectiveAt: change.effectiveAt, immediate: false },
      change.workerChanges,
      actor,
      'cancelled',
    );
    // Keyingi rejalarning «nimadan» qiymati endi boshqa.
    await this.recomputeAll();
    return { success: true };
  }

  /**
   * Xodimning KELAJAKDAGI shartini bekor qilish (`dayKey` dan): asosiy
   * maosh qismi ham, o'sha kundagi ish tarifi rejasi ham — bittasini
   * bekor qilib, ikkinchisini qoldirish yarim shart yasardi.
   */
  async cancelWorkerChangeOn(workerId: string, dayKey: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const plans = await this.changeRepo.find({
      where: {
        companyId,
        workerId,
        source: PayRateChangeSource.PLAN,
        status: PayRateChangeStatus.SCHEDULED,
      },
    });
    const same = plans.filter((c) => businessDayKeyOf(c.effectiveAt) === dayKey);
    for (const c of same) await this.cancel(c.id, actor);
    const base = await this.payroll.cancelUpcomingBaseRate(workerId, dayKey, actor.userId);
    if (!same.length && !base) {
      throw new BadRequestException("Bu kundan boshlanadigan o'zgarish topilmadi");
    }
    return { success: true };
  }

  // ─── Scheduler ────────────────────────────────────────────────

  /**
   * Muddati kelgan rejalarni qo'llaydi (barcha korxonalar). Holat
   * `scheduled → applied` ATOMAR almashtiriladi — ikki jarayon bir
   * o'zgarishni ikki marta qo'llamaydi. Yiqilsa holat qaytariladi va
   * keyingi daqiqada qayta uriniladi.
   */
  async applyDue(now: Date = new Date()): Promise<number> {
    const due = await this.changeRepo.find({
      where: {
        status: PayRateChangeStatus.SCHEDULED,
        effectiveAt: LessThanOrEqual(now),
      },
      order: { effectiveAt: 'ASC', createdAt: 'ASC' },
      take: 50,
    });
    let applied = 0;
    for (const change of due) {
      const claimed = await this.changeRepo.update(
        { id: change.id, status: PayRateChangeStatus.SCHEDULED },
        {
          status: PayRateChangeStatus.APPLIED,
          appliedAt: now,
          lastError: null,
        },
      );
      if (!claimed.affected) continue;
      try {
        await this.applyScheduled(change);
        applied += 1;
      } catch (err) {
        this.logger.error(
          `Tarif o'zgarishini qo'llab bo'lmadi (${change.id}): ${String(err)}`,
        );
        await this.changeRepo.update(
          { id: change.id },
          {
            status: PayRateChangeStatus.SCHEDULED,
            appliedAt: null,
            lastError: String(err).slice(0, 2000),
          },
        );
      }
    }
    return applied;
  }

  private async applyScheduled(change: PayRateChange): Promise<void> {
    const actor = await this.actorFor(change);
    await TenantContext.run(
      {
        companyId: change.companyId,
        userId: actor.userId,
        role: actor.role,
        ipAddress: null,
        userAgent: null,
      },
      async () => {
        // Farq QAYTA hisoblanadi: rejalashtirilgandan beri xodim qo'shilgan
        // yoki shaxsiy tarifi o'zgargan bo'lishi mumkin.
        const ctx = await this.loadContext();
        const before = this.entriesAll(ctx);
        await this.applyPatch(change, actor);
        const afterCtx = await this.loadContext();
        const after = this.entriesAll(afterCtx);
        const workerChanges: Record<string, WorkRateDiff[]> = {};
        for (const [workerId, entries] of after) {
          const diffs = diffWorkRates(before.get(workerId) ?? [], entries);
          if (diffs.length) workerChanges[workerId] = diffs;
        }
        const alreadyTold = new Set(Object.keys(change.workerChanges ?? {}));
        await this.changeRepo.update({ id: change.id }, { workerChanges });
        await this.recomputeAll();

        // Rejalashtirilganda xabar olmagan (keyin qo'shilgan) xodimlar.
        const newcomers = Object.fromEntries(
          Object.entries(workerChanges).filter(([id]) => !alreadyTold.has(id)),
        );
        if (Object.keys(newcomers).length) {
          await this.notifyWorkers(
            change.companyId,
            {
              id: change.id,
              effectiveAt: change.effectiveAt,
              immediate: false,
            },
            newcomers,
            actor,
            'changed',
          );
        }
      },
    );
  }

  /** Manbaning O'Z yo'li bilan — saqlash qoidalari bitta joyda qoladi. */
  private async applyPatch(change: PayRateChange, actor: AuthUser) {
    switch (change.source) {
      case PayRateChangeSource.SETTINGS:
        await this.payroll.updateSettings(change.patch);
        return;
      case PayRateChangeSource.SERVICE_RATES:
        await this.payroll.updateServiceRates({
          rates: (change.patch.rates as ServiceRatePatchRow[]) ?? [],
        });
        return;
      case PayRateChangeSource.PLAN:
        if (!change.workerId) return;
        await this.payroll.updateCompensationPlan(
          change.workerId,
          change.patch,
          actor,
        );
        return;
    }
  }

  // ─── Umumiy oqim ──────────────────────────────────────────────

  private resolveEffective(input: RateEffectiveInput): ResolvedRateEffective {
    const resolved = resolveRateEffective(input);
    if ('error' in resolved) throw new BadRequestException(resolved.error);
    return resolved;
  }

  /**
   * Tarif o'zgarishini QABUL QILADI — uch manba uchun bitta qoida.
   *
   * 1. **Nimasi o'zgardi** — kuchga kirish sanasidagi KUTILGAN holat
   *    (hozirgi qiymat + shu sanagacha rejalashtirilganlar) bilan
   *    solishtiriladi. Hozirgi qiymatga teng maydon ham o'zgarish EMAS:
   *    forma hamma maydonni yuboradi va rejalashtirilgan maydon formada
   *    ESKI qiymat bilan turadi. Ilgari faqat hozirgi qiymat bilan
   *    solishtirilardi: haydovchi foizi ertaga 10 → 9 qilib saqlangach,
   *    boshqa tarifni saqlash o'sha 9 ni YANA «o'zgarish» deb ikkinchi
   *    marta rejalashtirardi. Rejani bekor qilish — «Bekor qilish» tugmasi.
   * 2. **Bir sana — bitta yozuv**: o'sha kunga reja bo'lsa unga qo'shiladi.
   * 3. **Yangi qaror eskisini almashtiradi**: keyingi rejalardagi o'sha
   *    maydon olib tashlanadi (bo'sh qolgan reja bekor bo'ladi), aks holda
   *    «hozirdan 8%» ertaga eski «9%» bilan bosilib ketardi.
   */
  private async submitChange(
    model: SourceModel<unknown>,
    requested: Flat,
    effectiveInput: RateEffectiveInput,
    actor: AuthUser,
    hooks: {
      applyNow: (flat: Flat) => Promise<unknown>;
      beforeSchedule?: () => Promise<unknown>;
    },
  ): Promise<RateChangeOutcome> {
    const companyId = this.tenantService.requireCompanyId();
    const effective = this.resolveEffective(effectiveInput);
    const pending = await this.pendingRows(model);

    const atMs = effective.at.getTime();
    const projected = pending
      .filter((r) => new Date(r.effectiveAt).getTime() <= atMs)
      .reduce(
        (state, r) => model.apply(state, model.fromPatch(r.patch)),
        model.current,
      );
    const wanted = model.apply(projected, requested);
    const flat: Flat = {};
    for (const key of Object.keys(requested)) {
      const next = model.read(wanted, key);
      if (sameValue(next, model.read(projected, key))) continue;
      if (sameValue(next, model.read(model.current, key))) continue;
      flat[key] = requested[key];
    }
    if (!Object.keys(flat).length) return NONE;

    const target = model.apply(projected, flat);
    const workerChanges = model.workerDiffs(projected, target);
    const fieldChanges = model.fieldChanges(projected, target, flat);

    // Hech kimning puli o'zgarmasa sana ahamiyatsiz — darhol (yangi korxona
    // sozlanmoqda yoki hamma xodimda shaxsiy tarif).
    if (!Object.keys(workerChanges).length) {
      await hooks.applyNow(flat);
      await this.supersede(model, pending, flat, effective.at, null, actor);
      return NONE;
    }

    if (effective.immediate) {
      const reduces = Object.values(workerChanges).some(hasReduction);
      if (reduces && !(await this.isCorrection(companyId, model))) {
        throw new BadRequestException(
          'Tarifni pasaytirish ertadan kuchga kiradi — xodim bugun eski tarifni bilib ishlagan. «Hozirdan» faqat bugun kiritilgan tarifni tuzatish uchun',
        );
      }
      await hooks.applyNow(flat);
    } else {
      await hooks.beforeSchedule?.();
    }

    const sameDay = effective.immediate
      ? undefined
      : pending.find(
          (r) => Math.abs(new Date(r.effectiveAt).getTime() - atMs) < 1000,
        );
    let row: PayRateChange;
    if (sameDay) {
      const merged = { ...model.fromPatch(sameDay.patch), ...flat };
      const base = pending
        .filter(
          (r) => r !== sameDay && new Date(r.effectiveAt).getTime() < atMs,
        )
        .reduce(
          (st, r) => model.apply(st, model.fromPatch(r.patch)),
          model.current,
        );
      const next = model.apply(base, merged);
      sameDay.patch = model.toPatch(merged);
      sameDay.fieldChanges = model.fieldChanges(base, next, merged);
      sameDay.workerChanges = model.workerDiffs(base, next);
      row = await this.changeRepo.save(sameDay);
    } else {
      row = await this.changeRepo.save(
        this.changeRepo.create({
          companyId,
          source: model.source,
          workerId: model.workerId,
          status: effective.immediate
            ? PayRateChangeStatus.APPLIED
            : PayRateChangeStatus.SCHEDULED,
          effectiveAt: effective.at,
          appliedAt: effective.immediate ? effective.at : null,
          patch: model.toPatch(flat),
          fieldChanges,
          workerChanges,
          createdById: actor.userId,
        }),
      );
    }
    await this.supersede(model, pending, flat, effective.at, row.id, actor);
    await this.recomputeAll();

    // Xabar QAYTA hisoblangan farq bilan: shaxsiy tarif 10-sanadan bo'lsa
    // «nimadan» — o'sha kungacha kuchga kiradigan korxona tarifi, bugungisi
    // emas. Birlashtirilgan (o'sha sanadagi) rejada — faqat yangi qism.
    let told = workerChanges;
    if (!effective.immediate && !sameDay) {
      const fresh = await this.changeRepo.findOne({ where: { id: row.id } });
      if (fresh?.status === PayRateChangeStatus.CANCELLED) return NONE;
      if (fresh) told = fresh.workerChanges;
    }
    await this.notifyWorkers(
      companyId,
      {
        id: row.id,
        effectiveAt: row.effectiveAt,
        immediate: effective.immediate,
      },
      told,
      actor,
      'changed',
    );
    return {
      status: effective.immediate ? 'applied' : 'scheduled',
      id: row.id,
      effectiveAt: effective.at.toISOString(),
      affectedCount: Object.keys(told).length,
    };
  }

  /** Shu manbaning kuchga kirmagan rejalari — vaqt tartibida. */
  private pendingRows(
    model: Pick<SourceModel<unknown>, 'source' | 'workerId'>,
  ): Promise<PayRateChange[]> {
    return this.changeRepo.find({
      where: {
        companyId: this.tenantService.requireCompanyId(),
        source: model.source,
        status: PayRateChangeStatus.SCHEDULED,
        ...(model.workerId ? { workerId: model.workerId } : {}),
      },
      order: { effectiveAt: 'ASC', createdAt: 'ASC' },
    });
  }

  /**
   * Yangi qaror KEYINGI rejalardagi o'sha maydonlarni almashtiradi.
   * Bo'sh qolgan reja bekor qilinadi (xodim yangi qaror haqida alohida
   * xabar oladi — «bekor qilindi» ikkinchi xabar bo'lib chalkashtirardi).
   */
  private async supersede(
    model: SourceModel<unknown>,
    pending: PayRateChange[],
    flat: Flat,
    at: Date,
    keepId: string | null,
    actor: AuthUser,
  ): Promise<void> {
    for (const row of pending) {
      if (row.id === keepId) continue;
      if (new Date(row.effectiveAt).getTime() < at.getTime()) continue;
      const rest = { ...model.fromPatch(row.patch) };
      let touched = false;
      for (const key of Object.keys(flat)) {
        if (key in rest) {
          delete rest[key];
          touched = true;
        }
      }
      if (!touched) continue;
      if (!Object.keys(rest).length) {
        row.status = PayRateChangeStatus.CANCELLED;
        row.cancelledAt = new Date();
        row.cancelledById = actor.userId;
      } else {
        row.patch = model.toPatch(rest);
      }
      await this.changeRepo.save(row);
    }
  }

  /**
   * Korxonaning BARCHA kuchga kirmagan rejalarini qayta hisoblaydi —
   * manbadan qat'i nazar, vaqt tartibida (sana, keyin yaratilgan payt),
   * har biri o'zidan oldingilari qo'llangan holat ustida. Scheduler ham
   * aynan shu tartibda qo'llaydi.
   *
   * Nega hamma manba birga: korxona tarifi xodimga ta'sir qiladimi —
   * xodimning REJASIGA bog'liq. Ertaga korxona foizi 5 → 4 va o'sha kuni
   * xodimga shaxsiy 10% rejalashtirilsa, korxona o'zgarishi unga umuman
   * tegmaydi. Ilgari har manba alohida hisoblanardi va xodim kartasida
   * korxonaning «5 → 4» i turardi, holbuki u 10% oladi.
   *
   * Hech narsani o'zgartirmaydigan reja jimgina yopiladi — ekranda bir xil
   * ikki karta turmasin.
   */
  private async recomputeAll(): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.changeRepo.find({
      where: { companyId, status: PayRateChangeStatus.SCHEDULED },
      order: { effectiveAt: 'ASC', createdAt: 'ASC' },
    });
    if (!rows.length) return;
    // Bir lahzada SHAXSIY reja korxona rejasidan OLDIN: ular turli narsani
    // o'zgartiradi (tartib natijani o'zgartirmaydi), lekin shunda korxona
    // rejasi shaxsiy tarifga o'tayotgan xodimni «ta'sir qiladi» deb
    // sanamaydi.
    rows.sort(
      (a, b) =>
        new Date(a.effectiveAt).getTime() - new Date(b.effectiveAt).getTime() ||
        Number(b.source === PayRateChangeSource.PLAN) -
          Number(a.source === PayRateChangeSource.PLAN) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    const ctx = await this.loadContext();
    let settings = ctx.settings;
    let services = ctx.services;
    const plans = new Map(ctx.plans);
    const entries = (worker: User) =>
      this.payroll.workRateEntries(
        worker,
        settings,
        plans.get(worker.id) ?? null,
        services,
      );

    for (const row of rows) {
      const scope =
        row.source === PayRateChangeSource.PLAN
          ? ctx.workers.filter((w) => w.id === row.workerId)
          : ctx.workers;
      const before = new Map(scope.map((w) => [w.id, entries(w)]));
      let fieldChanges: WorkRateDiff[] = [];

      if (row.source === PayRateChangeSource.SETTINGS) {
        const flat = row.patch as Partial<UpdatePayrollSettingsDto>;
        fieldChanges = settingsFieldChanges(settings, flat);
        settings = this.payroll.applySettingsDto({ ...settings }, flat);
      } else if (row.source === PayRateChangeSource.SERVICE_RATES) {
        const flat = serviceFlat(
          (row.patch.rates as ServiceRatePatchRow[]) ?? [],
        );
        const next = applyServiceFlat(services, flat);
        fieldChanges = serviceFieldChanges(services, next, flat);
        services = next;
      } else {
        const worker = scope[0];
        if (worker) {
          const plan =
            plans.get(worker.id) ?? this.payroll.newPlanFor(worker, settings);
          plans.set(
            worker.id,
            this.payroll.applyPlanDto(
              clonePlan(plan),
              row.patch,
              worker,
              settings,
            ),
          );
        }
      }

      const workerChanges: Record<string, WorkRateDiff[]> = {};
      for (const worker of scope) {
        const diffs = diffWorkRates(
          before.get(worker.id) ?? [],
          entries(worker),
        );
        if (diffs.length) workerChanges[worker.id] = diffs;
      }
      if (row.source === PayRateChangeSource.PLAN) {
        fieldChanges = row.workerId ? (workerChanges[row.workerId] ?? []) : [];
      }
      row.fieldChanges = fieldChanges.filter((d) => !sameValue(d.from, d.to));
      row.workerChanges = workerChanges;
      if (!row.fieldChanges.length) {
        row.status = PayRateChangeStatus.CANCELLED;
        row.cancelledAt = new Date();
      }
      await this.changeRepo.save(row);
    }
  }

  /**
   * «Hozirdan» pasaytirish faqat BUGUN kuchga kirgan tarifni tuzatishda
   * ruxsat: 15 000 o'rniga 1 500 yozilgan xatoni ertagacha kutib
   * bo'lmaydi — bugungi ish 15 000 dan yozilardi.
   */
  /**
   * «Hozirdan» pasaytirishga ruxsat bormi — oyna OLDINDAN bilishi uchun
   * (`isCorrection` bilan AYNAN bir qoida). Ilgari oyna «Hozirdan» ni har
   * doim taklif qilar va saqlashda server rad etardi: odam tanlab bo'lmaydigan
   * variantni tanlab, xato oynasiga tushardi.
   */
  async canCorrectToday(
    source: PayRateChangeSource,
    workerId?: string,
  ): Promise<boolean> {
    const companyId = this.tenantService.requireCompanyId();
    return this.isCorrection(companyId, {
      source,
      correctionScope:
        source === PayRateChangeSource.PLAN
          ? (change) => change.workerId === workerId
          : () => true,
    });
  }

  private async isCorrection(
    companyId: string,
    input: {
      source: PayRateChangeSource;
      correctionScope: (change: PayRateChange) => boolean;
    },
  ): Promise<boolean> {
    const today = await this.changeRepo.find({
      where: {
        companyId,
        source: input.source,
        status: PayRateChangeStatus.APPLIED,
        appliedAt: MoreThanOrEqual(businessDayStartUtc(new Date())),
      },
    });
    return today.some(input.correctionScope);
  }

  // ─── Kimga ta'sir qiladi ──────────────────────────────────────

  private async loadContext(): Promise<RateContext> {
    const companyId = this.tenantService.requireCompanyId();
    const [settings, users, services] = await Promise.all([
      this.payroll.getSettings(),
      this.userRepo.find({ where: { companyId, isActive: true } }),
      // Faol bo'lmagani ham: xizmat tahriri nofaol xizmatning tarifini ham
      // o'zgartira oladi (`workRateEntries` nofaolni o'zi tashlaydi).
      this.serviceRepo.find({ where: { companyId }, order: { name: 'ASC' } }),
    ]);
    const workers = users.filter((u) => hasWorkRates(u.role));
    const plans = workers.length
      ? await this.planRepo.find({
          where: { companyId, workerId: In(workers.map((w) => w.id)) },
        })
      : [];
    return {
      settings,
      workers,
      plans: new Map(plans.map((p) => [p.workerId, p])),
      services,
    };
  }

  private entriesAll(
    ctx: RateContext,
    over: { settings?: PayrollSettings; services?: Service[] } = {},
  ): Map<string, WorkRateEntry[]> {
    const out = new Map<string, WorkRateEntry[]>();
    for (const worker of ctx.workers) {
      out.set(
        worker.id,
        this.payroll.workRateEntries(
          worker,
          over.settings ?? ctx.settings,
          ctx.plans.get(worker.id) ?? null,
          over.services ?? ctx.services,
        ),
      );
    }
    return out;
  }

  // ─── Xabar ────────────────────────────────────────────────────

  private async notifyWorkers(
    companyId: string,
    change: { id: string; effectiveAt: Date; immediate: boolean },
    workerChanges: Record<string, WorkRateDiff[]>,
    actor: AuthUser,
    kind: 'changed' | 'cancelled',
  ): Promise<void> {
    const ids = Object.keys(workerChanges).filter((id) => id !== actor.userId);
    if (!ids.length) return;
    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(companyId, actor.userId);
    const actorLabel = actorLabelUz(actorRole, actorName);
    const effectiveAt = new Date(change.effectiveAt);
    const effectiveNow = change.immediate;
    const sinceUz = effectiveNow ? 'hozirdan' : businessDateLabel(effectiveAt);

    const inApp: RoutedNotification[] = ids.map((recipientId) => {
      const diffs = workerChanges[recipientId];
      const first = diffs[0];
      const more = diffs.length - 1;
      const msg =
        kind === 'cancelled' ? 'pay_rate_cancelled' : 'pay_rate_changed';
      const title =
        kind === 'cancelled'
          ? `${actorLabel} tarif o'zgarishini bekor qildi`
          : `${actorLabel} ish tarifingizni o'zgartirdi`;
      const body =
        kind === 'cancelled'
          ? `${rateDiffLabelUz(first)} · Tarifingiz avvalgidek qoladi`
          : [
              rateDiffLabelUz(first),
              `Amal qiladi: ${sinceUz}`,
              more > 0 ? `Yana ${more} ta tarif o'zgardi` : null,
            ]
              .filter(Boolean)
              .join(' · ');
      return {
        recipientId,
        category: NotificationCategory.PAYMENT,
        type: msg,
        title,
        body,
        data: {
          msg,
          url: '/my-account?tab=terms',
          rateChangeId: change.id,
          rate: first,
          ...(more > 0 ? { more } : {}),
          effectiveAt: effectiveAt.toISOString(),
          ...(effectiveNow ? { effectiveNow: true } : {}),
          actorRole,
          actorName,
        },
      };
    });
    await this.notifications.deliver(companyId, inApp, [], actor.userId);
  }

  /** Asosiy maosh (oklad/kunlik) o'zgardi — xodimga, o'z sanasi bilan. */
  private async notifyBaseChange(
    companyId: string,
    workerId: string,
    change: BaseRateChangeInfo,
    actor: AuthUser,
  ): Promise<void> {
    if (workerId === actor.userId) return;
    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(companyId, actor.userId);
    const wageUz: Record<string, string> = {
      [WageType.MONTHLY]: 'oyiga',
      [WageType.DAILY]: 'ishlagan kuni uchun',
      [WageType.DAILY_FIXED]: 'har kuni',
      [WageType.NONE]: "asosiy maosh yo'q",
    };
    const part = (wage: WageType, amount: number) =>
      wage === WageType.NONE
        ? wageUz[wage]
        : `${wageUz[wage]} ${formatSom(amount)}`;
    const since =
      change.effectiveFrom === '1970-01-01'
        ? null
        : businessDateLabel(new Date(`${change.effectiveFrom}T00:00:00+05:00`));
    await this.notifications.deliver(
      companyId,
      [
        {
          recipientId: workerId,
          category: NotificationCategory.PAYMENT,
          type: 'pay_base_changed',
          title: `${actorLabelUz(actorRole, actorName)} asosiy maoshingizni o'zgartirdi`,
          body: [
            `${part(change.fromWage, change.from)} → ${part(change.toWage, change.to)}`,
            since ? `Amal qiladi: ${since}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          data: {
            msg: 'pay_base_changed',
            url: '/my-account?tab=terms',
            wageFrom: change.fromWage,
            wageTo: change.toWage,
            baseFrom: change.from,
            baseTo: change.to,
            effectiveDay: change.effectiveFrom,
            actorRole,
            actorName,
          },
        },
      ],
      [],
      actor.userId,
    );
  }

  // ─── Yordamchilar ─────────────────────────────────────────────

  /** Rejalashtirilgan o'zgarishni kim nomidan qo'llash — uni yozgan odam. */
  private async actorFor(change: PayRateChange): Promise<AuthUser> {
    const user =
      (change.createdById
        ? await this.userRepo.findOne({
            where: { id: change.createdById, companyId: change.companyId },
          })
        : null) ??
      (await this.userRepo.findOne({
        where: { companyId: change.companyId, role: UserRole.COMPANY_ADMIN },
        order: { createdAt: 'ASC' },
      }));
    if (!user) throw new Error('Korxonada rahbar topilmadi');
    return {
      sub: user.id,
      userId: user.id,
      companyId: change.companyId,
      role: user.role,
      fullName: user.fullName,
    };
  }

  private async userNames(
    companyId: string,
    ids: (string | null)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (!unique.length) return new Map();
    const users = await this.userRepo.find({
      where: { companyId, id: In(unique) },
      select: ['id', 'fullName'],
    });
    return new Map(users.map((u) => [u.id, u.fullName]));
  }
}

const SIDE_BY_SERVICE_FIELD = {
  washerRate: 'wash',
  packagerRate: 'pack',
  onSiteWasherRate: 'on_site',
} as const;

function clonePlan(plan: CompensationPlan): CompensationPlan {
  return {
    ...plan,
    serviceRateOverrides: plan.serviceRateOverrides
      ? plan.serviceRateOverrides.map((r) => ({ ...r }))
      : null,
  };
}

/** Sozlamadagi tarif maydonlaridan faqat haqiqatan o'zgarganlari. */
function settingsFieldChanges(
  settings: PayrollSettings,
  patch: Partial<UpdatePayrollSettingsDto>,
): WorkRateDiff[] {
  return Object.entries(patch).map(([field, to]) => {
    const raw = (settings as unknown as Record<string, unknown>)[field];
    return {
      key: `settings:${field}`,
      field: field as WorkRateDiff['field'],
      from: Number(raw) || 0,
      to: Number(to) || 0,
    };
  });
}

type Flat = Record<string, unknown>;
type ServiceRateField = (typeof SERVICE_RATE_FIELDS)[number];

/** Bitta manba: holat, simulyatsiya va farq (`submitChange`). */
interface SourceModel<S> {
  source: PayRateChangeSource;
  workerId: string | null;
  /** Hozirgi (amaldagi) holat. */
  current: S;
  load: () => Promise<S>;
  /** O'zgarishni holatga yozadi — NUSXA qaytaradi, saqlamaydi. */
  apply: (state: S, flat: Flat) => S;
  /** Solishtirish uchun normallashtirilgan qiymat. */
  read: (state: S, key: string) => unknown;
  fieldChanges: (before: S, after: S, flat: Flat) => WorkRateDiff[];
  workerDiffs: (before: S, after: S) => Record<string, WorkRateDiff[]>;
  toPatch: (flat: Flat) => Record<string, unknown>;
  fromPatch: (patch: Record<string, unknown>) => Flat;
  correctionScope: (change: PayRateChange) => boolean;
}

/** Ketma-ket farqlarni bitta natijaga: birinchi «nimadan», oxirgi «nimaga». */
export function netDiffs(chain: WorkRateDiff[][]): WorkRateDiff[] {
  const out = new Map<string, WorkRateDiff>();
  for (const diffs of chain) {
    for (const d of diffs) {
      const prev = out.get(d.key);
      out.set(d.key, prev ? { ...d, from: prev.from } : d);
    }
  }
  return [...out.values()].filter((d) => !sameValue(d.from, d.to));
}

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) < 0.0005;
  }
  return a === b;
}

function serviceKey(serviceId: string, field: ServiceRateField): string {
  return `${serviceId}|${field}`;
}

/** Qo'shimcha ish haqi kaliti: `<xizmat>|addon:<id>`. */
const ADDON_FIELD = 'addon:';

const addonOf = (s: Service, field: string) =>
  field.startsWith(ADDON_FIELD)
    ? s.addons?.find((a) => a.id === field.slice(ADDON_FIELD.length))
    : undefined;

const readRate = (s: Service, field: string): number =>
  field.startsWith(ADDON_FIELD)
    ? (addonOf(s, field)?.pay ?? 0)
    : Number(s[field as ServiceRateField]) || 0;

function addonPayOf(id: string, flat: Flat): Record<string, number> | null {
  const prefix = `${id}|${ADDON_FIELD}`;
  const rows = Object.entries(flat)
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, pay]) => [key.slice(prefix.length), Number(pay)] as const);
  return rows.length ? Object.fromEntries(rows) : null;
}

/** Xizmat qatorlari → tekis kalitlar (`<id>|washerRate`). */
function serviceFlat(rows: ServiceRatePatchRow[]): Flat {
  const out: Flat = {};
  for (const row of rows) {
    for (const f of SERVICE_RATE_FIELDS) {
      if (row[f] != null) out[serviceKey(row.serviceId, f)] = row[f];
    }
    for (const [id, pay] of Object.entries(row.addonPay ?? {})) {
      out[`${row.serviceId}|${ADDON_FIELD}${id}`] = pay;
    }
  }
  return out;
}

function applyServiceFlat(state: Service[], flat: Flat): Service[] {
  return state.map((s) => {
    const keys = SERVICE_RATE_FIELDS.filter(
      (f) => flat[serviceKey(s.id, f)] != null,
    );
    const addonPay = addonPayOf(s.id, flat);
    if (!keys.length && !addonPay) return s;
    const copy = { ...s };
    for (const f of keys)
      copy[f] = Number(flat[serviceKey(s.id, f)]).toFixed(2);
    if (addonPay) copy.addons = withAddonPay(s.addons, addonPay);
    return copy;
  });
}

function serviceFieldChanges(
  before: Service[],
  after: Service[],
  flat: Flat,
): WorkRateDiff[] {
  return Object.keys(flat).flatMap((key) => {
    const [id, field] = key.split('|');
    const a = before.find((s) => s.id === id);
    const b = after.find((s) => s.id === id);
    if (!a || !b) return [];
    const addon = addonOf(a, field);
    return [
      {
        key: `service:${id}:${field}`,
        field: 'unit' as const,
        from: readRate(a, field),
        to: readRate(b, field),
        serviceId: id,
        serviceName: addon ? `${addon.name}: ${a.name}` : a.name,
        unitType:
          addon && !isWorkshopLeg(addon.leg)
            ? ServiceUnitType.PIECE
            : a.unitType,
        ...(addon
          ? {}
          : { side: SIDE_BY_SERVICE_FIELD[field as ServiceRateField] }),
      },
    ];
  });
}

function serviceRows(flat: Flat): ServiceRatePatchRow[] {
  const byId = new Map<string, ServiceRatePatchRow>();
  for (const [key, value] of Object.entries(flat)) {
    const [serviceId, field] = key.split('|');
    const row: ServiceRatePatchRow = byId.get(serviceId) ?? { serviceId };
    if (field.startsWith(ADDON_FIELD)) {
      row.addonPay = {
        ...row.addonPay,
        [field.slice(ADDON_FIELD.length)]: Number(value),
      };
    } else row[field as ServiceRateField] = Number(value);
    byId.set(serviceId, row);
  }
  return [...byId.values()];
}
