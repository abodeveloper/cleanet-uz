import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PICKUP_PAYEE_SQL } from '../orders/pickup-payee';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import {
  ExpenseCategory,
  ExpenseStatus,
  LedgerRefType,
  NotificationCategory,
  ServiceUnitType,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  isWorkshopRole,
  workshopActingRoles,
} from '../../common/utils/workshop-labor.util';
import { TenantService } from '../../common/services/tenant.service';
import {
  businessDateKey,
  businessDateLabel,
} from '../../common/utils/business-time.util';
import { businessDayEdge } from '../../common/utils/date-range.util';
import { formatSom } from '../../common/utils/money.util';
import {
  IncentiveMetric,
  IncentivePeriod,
  IncentiveRewardKind,
  IncentiveRule,
  IncentiveScope,
} from '../../entities/incentive-rule.entity';
import {
  IncentiveRewardMode,
  IncentiveRuleVersion,
} from '../../entities/incentive-rule-version.entity';
import {
  IncentiveDay,
  IncentiveDayStatus,
} from '../../entities/incentive-day.entity';
import {
  IncentiveAward,
  IncentiveAwardStatus,
} from '../../entities/incentive-award.entity';
import { Expense } from '../../entities/expense.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { LedgerService } from '../ledger/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { actorLabelUz } from '../notifications/notification-actor';
import type { RoutedNotification } from '../notifications/notification.types';
import { addDayKey } from '../payroll/rate-change/rate-change-rules';
import {
  CreateIncentiveRuleDto,
  IncentiveTierDto,
  UpdateIncentiveRuleDto,
} from './dto/incentive.dto';
import {
  INCENTIVE_METRICS,
  incentiveSlotKey,
  unitUz,
} from './incentive-catalog';
import {
  clampMeasure,
  evaluateIncentive,
  incentivePeriodRange,
  isVersionReduction,
  nextPeriodStart,
  snapPeriodStart,
  archiveEndDay,
  nextTier,
  normalizeTiers,
  tierOrderIssue,
  reachedTier,
  round2,
  versionForDay,
  type IncentiveTier,
} from './incentive-math';

/** Davrdagi hissa — bitta manba yozuvi (ish yozuvi yoki buyurtma). */
interface ContributionRow {
  workerId: string;
  role: string;
  measure: number;
}

/** Hisoblash kechiksa (server o'chgan) — shuncha kun orqaga qaraladi. */
const MAX_CATCH_UP_DAYS = 7;
/** Shaxsiy minimum yangi qoidada — «30 m² yuvsangiz rag'batga kirasiz». */
const DEFAULT_MIN_MEASURE = 30;

/** Rag'bat natijalarini ko'ra oladigan rollar (jamoa progressi). */
// Kassir ham: «Rag'batlar» sahifasi Moliya guruhida va pulni u beradi —
// jonli holatsiz ro'yxat unga bo'sh ko'rinardi.
const SUPERVISOR_ROLES: string[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.CASHIER,
];

/**
 * RAG'BAT QOIDALARI — «jamoa bir kunda 400 m² yuvsa, har m² uchun +200».
 *
 * Uch qatlam:
 * 1. **Qoida va versiyalar** — pog'onalar, minimum va holat SANADAN amal
 *    qiladi (to'xtatish/yoqish ham versiya). Pasaytirish (chegara oshishi,
 *    summa kamayishi, to'xtatish) «bugundan» emas — xodim bugun eski
 *    qoidani bilib ishlagan; istisno: bugun kiritilgan xatoni tuzatish.
 * 2. **Kun natijasi** — kun tugagach BIR MARTA hisoblanadi va muzlatiladi
 *    (`incentive_days`, `incentive_awards`). Keyingi o'zgarish o'tgan
 *    kunlarni o'zgartirmaydi.
 * 3. **To'lov** — minimumdan o'tgan xodimga O'SHA KUNNING oxiri sanasi
 *    bilan MUKOFOT (`payroll_adjustments`, `incentive_award_id`). Buyurtma
 *    yopilishini kutmaydi: rag'bat buyurtma ishi emas, jamoaning kunlik
 *    natijasi. Qoldiqqa darhol ta'sir qiladi (`writeBonus`).
 *
 * Nazorat izi: versiyalarning o'zi (kim, qachondan, nima) va bekor
 * qilingan mukofotdagi «kim, qachon, nega».
 */
@Injectable()
export class IncentivesService {
  private readonly logger = new Logger(IncentivesService.name);

  constructor(
    @InjectRepository(IncentiveRule)
    private readonly ruleRepo: Repository<IncentiveRule>,
    @InjectRepository(IncentiveRuleVersion)
    private readonly versionRepo: Repository<IncentiveRuleVersion>,
    @InjectRepository(IncentiveDay)
    private readonly dayRepo: Repository<IncentiveDay>,
    @InjectRepository(IncentiveAward)
    private readonly awardRepo: Repository<IncentiveAward>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly ledger: LedgerService,
  ) {}

  // ─── Qoidalar ─────────────────────────────────────────────────

  async listRules() {
    const companyId = this.tenantService.requireCompanyId();
    const today = businessDateKey(new Date());
    const [rules, versions, lastDays] = await Promise.all([
      this.ruleRepo.find({ where: { companyId }, order: { createdAt: 'ASC' } }),
      this.versionRepo.find({
        where: { companyId, cancelledAt: IsNull() },
        order: { effectiveFrom: 'ASC', createdAt: 'ASC' },
      }),
      this.dayRepo
        .createQueryBuilder('d')
        .select('d.rule_id', 'ruleId')
        .addSelect("to_char(MAX(d.day_key), 'YYYY-MM-DD')", 'lastDay')
        .addSelect(
          "COUNT(*) FILTER (WHERE d.status = 'evaluated')",
          'evaluatedDays',
        )
        .where('d.company_id = :companyId', { companyId })
        .groupBy('d.rule_id')
        .getRawMany<{
          ruleId: string;
          lastDay: string;
          evaluatedDays: string;
        }>(),
    ]);
    const statsByRule = new Map(lastDays.map((d) => [d.ruleId, d]));
    return rules.map((rule) => {
      const own = versions.filter((v) => v.ruleId === rule.id);
      const current = versionForDay(own, today);
      const stats = statsByRule.get(rule.id);
      return {
        ...this.ruleView(rule),
        current: current ? this.versionView(current) : null,
        upcoming: own
          .filter((v) => String(v.effectiveFrom).slice(0, 10) > today)
          .map((v) => this.versionView(v)),
        evaluatedDays: Number(stats?.evaluatedDays ?? 0),
        lastEvaluatedDay: stats?.lastDay
          ? String(stats.lastDay).slice(0, 10)
          : null,
      };
    });
  }

  async createRule(dto: CreateIncentiveRuleDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const tiers = this.cleanTiers(dto.tiers);
    const spec = INCENTIVE_METRICS[dto.metric];
    const dayKey = snapPeriodStart(this.resolveDay(dto.effectiveFrom), dto.period);
    await this.assertSlotFree(companyId, dto, undefined, dayKey);
    const team = dto.scope === IncentiveScope.TEAM;
    const rule = await this.ruleRepo.save(
      this.ruleRepo.create({
        companyId,
        name: dto.name.trim(),
        roles: [spec.role],
        metric: dto.metric,
        scope: dto.scope,
        period: dto.period,
        rewardKind: dto.rewardKind,
        archivedAt: null,
        createdById: actor.userId,
      }),
    );
    const version = await this.versionRepo.save(
      this.versionRepo.create({
        companyId,
        ruleId: rule.id,
        effectiveFrom: dayKey,
        active: true,
        tiers,
        // Minimum — faqat JAMOA rejasida (hissa sharti); shaxsiy maqsadda
        // pog'ona chegarasining o'zi shart.
        minMeasure: (team
          ? clampMeasure(dto.minMeasure ?? DEFAULT_MIN_MEASURE)
          : 0
        ).toFixed(2),
        // Hisoblash usuli — faqat `flat` (migratsiya 1792270000000):
        // pog'onalar qo'shilmaydi, eng yuqori yetilgani butun davrga.
        rewardMode: IncentiveRewardMode.FLAT,
        createdById: actor.userId,
        cancelledAt: null,
      }),
    );
    await this.notifyRuleChange(rule, version, actor, 'created');
    return this.ruleWithVersions(rule.id);
  }

  /**
   * Nomi darhol o'zgaradi (pulga tegmaydi); pog'onalar va minimum —
   * YANGI versiya, tanlangan kundan.
   */
  async updateRule(id: string, dto: UpdateIncentiveRuleDto, actor: AuthUser) {
    const rule = await this.findRule(id);
    if (dto.name && dto.name.trim() !== rule.name) {
      rule.name = dto.name.trim();
      await this.ruleRepo.save(rule);
    }
    if (dto.tiers === undefined && dto.minMeasure === undefined) {
      return this.ruleWithVersions(rule.id);
    }
    this.assertNotArchived(rule);
    const dayKey = snapPeriodStart(this.resolveDay(dto.effectiveFrom), rule.period);

    // HALI BOSHLANMAGAN qoida — «o'zgarish» emas, qoidaning O'ZI: yagona
    // versiya joyida yangilanadi (boshlanish kuni ham). Ilgari yangi sana
    // bilan ikkinchi versiya qo'shilar, ekran esa birinchisini «kelgusi
    // o'zgarish» qilib ko'rsatib, bekor qilishga urinish xato berardi.
    const notStarted = await this.notStartedVersion(rule.id);
    if (notStarted) {
      notStarted.effectiveFrom = dayKey;
      notStarted.tiers = dto.tiers
        ? this.cleanTiers(dto.tiers)
        : normalizeTiers(notStarted.tiers);
      notStarted.minMeasure = (rule.scope === IncentiveScope.TEAM
        ? clampMeasure(dto.minMeasure ?? notStarted.minMeasure)
        : 0
      ).toFixed(2);
      notStarted.rewardMode = IncentiveRewardMode.FLAT;
      notStarted.createdById = actor.userId;
      const saved = await this.versionRepo.save(notStarted);
      await this.notifyRuleChange(rule, saved, actor, 'changed');
      return this.ruleWithVersions(rule.id);
    }

    const base = await this.versionAt(rule.id, dayKey);
    if (!base) throw new BadRequestException('Qoida hali boshlanmagan');
    const next = {
      active: base.active,
      tiers: dto.tiers
        ? this.cleanTiers(dto.tiers)
        : normalizeTiers(base.tiers),
      minMeasure: clampMeasure(dto.minMeasure ?? base.minMeasure),
      rewardMode: IncentiveRewardMode.FLAT,
    };
    if (
      JSON.stringify(normalizeTiers(base.tiers)) ===
        JSON.stringify(next.tiers) &&
      clampMeasure(base.minMeasure) === next.minMeasure &&
      base.rewardMode === next.rewardMode
    ) {
      return this.ruleWithVersions(rule.id);
    }
    const reverted = await this.undoIfRevert(rule, dayKey, next, actor);
    if (reverted) return reverted;
    const version = await this.writeVersion(rule, dayKey, next, actor);
    await this.notifyRuleChange(rule, version, actor, 'changed');
    return this.ruleWithVersions(rule.id);
  }

  /** Vaqtincha to'xtatish — tanlangan kundan hisoblanmaydi. */
  async pauseRule(
    id: string,
    effectiveFrom: string | undefined,
    actor: AuthUser,
  ) {
    return this.toggle(id, false, effectiveFrom, actor);
  }

  /** Qayta yoqish — tanlangan kundan (o'tgan kunlarga qaytmaydi). */
  async resumeRule(
    id: string,
    effectiveFrom: string | undefined,
    actor: AuthUser,
  ) {
    return this.toggle(id, true, effectiveFrom, actor);
  }

  private async toggle(
    id: string,
    active: boolean,
    effectiveFrom: string | undefined,
    actor: AuthUser,
  ) {
    const rule = await this.findRule(id);
    this.assertNotArchived(rule);
    if (await this.notStartedVersion(rule.id)) {
      throw new BadRequestException(
        'Qoida hali boshlanmagan — to‘xtatishning o‘rniga sanasini o‘zgartiring yoki o‘chiring',
      );
    }
    const dayKey = snapPeriodStart(this.resolveDay(effectiveFrom), rule.period);
    const base = await this.versionAt(rule.id, dayKey);
    if (!base) throw new BadRequestException('Qoida hali boshlanmagan');
    if (base.active === active) {
      throw new BadRequestException(
        active
          ? 'Qoida o‘sha kuni allaqachon faol'
          : 'Qoida o‘sha kuni allaqachon to‘xtatilgan',
      );
    }
    const next = {
      active,
      tiers: normalizeTiers(base.tiers),
      minMeasure: clampMeasure(base.minMeasure),
      rewardMode: IncentiveRewardMode.FLAT,
    };
    // Oy o'rtasida to'xtatilgan (1-sanadan kuchga kiradigan) qoidani o'sha
    // oyning o'zida «qayta yoqish» — rejalashtirilgan to'xtatishni bekor
    // qilish. Ilgari «1-oktabrdan faol» degan bo'sh o'zgarish qolardi.
    const reverted = await this.undoIfRevert(rule, dayKey, next, actor);
    if (reverted) return reverted;
    const version = await this.writeVersion(rule, dayKey, next, actor);
    await this.notifyRuleChange(
      rule,
      version,
      actor,
      active ? 'resumed' : 'paused',
    );
    return this.ruleWithVersions(rule.id);
  }

  /**
   * Yangi qaror hali kuchga kirmagan rejani AYNAN oldingi holatga
   * qaytarsa — reja bekor qilinadi (yangi versiya yozilmaydi). Aks holda
   * hech narsani o'zgartirmaydigan «kelgusi o'zgarish» qolib, ekranda
   * chalg'itib turardi. `null` — qaytarish emas, odatiy yo'l.
   */
  private async undoIfRevert(
    rule: IncentiveRule,
    dayKey: string,
    next: {
      active: boolean;
      tiers: IncentiveTier[];
      minMeasure: number;
      rewardMode: IncentiveRewardMode;
    },
    actor: AuthUser,
  ) {
    if (dayKey <= businessDateKey(new Date())) return null;
    const versions = await this.versionRepo.find({
      where: { companyId: rule.companyId, ruleId: rule.id, cancelledAt: IsNull() },
    });
    const dayOf = (v: IncentiveRuleVersion) => String(v.effectiveFrom).slice(0, 10);
    const scheduled = versions.find((v) => dayOf(v) === dayKey);
    if (!scheduled) return null;
    const previous = versionForDay(
      versions.filter((v) => dayOf(v) < dayKey),
      addDayKey(dayKey, -1),
    );
    const same =
      !!previous &&
      previous.active === next.active &&
      JSON.stringify(normalizeTiers(previous.tiers)) === JSON.stringify(next.tiers) &&
      clampMeasure(previous.minMeasure) === next.minMeasure &&
      previous.rewardMode === next.rewardMode;
    return same ? this.cancelVersion(scheduled.id, actor) : null;
  }

  /** Kuchga kirmagan versiyani bekor qilish. */
  async cancelVersion(versionId: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const version = await this.versionRepo.findOne({
      where: { id: versionId, companyId, cancelledAt: IsNull() },
    });
    if (!version) throw new NotFoundException('O‘zgarish topilmadi');
    const today = businessDateKey(new Date());
    if (String(version.effectiveFrom).slice(0, 10) <= today) {
      throw new BadRequestException(
        'Bu o‘zgarish allaqachon kuchga kirgan — yangi o‘zgarish kiriting',
      );
    }
    const others = await this.versionRepo.count({
      where: { companyId, ruleId: version.ruleId, cancelledAt: IsNull() },
    });
    if (others <= 1) {
      throw new BadRequestException(
        'Qoidaning yagona versiyasi — qoidani o‘chiring yoki arxivlang',
      );
    }
    version.cancelledAt = new Date();
    await this.versionRepo.save(version);
    const rule = await this.findRule(version.ruleId);
    await this.notifyRuleChange(rule, version, actor, 'cancelled');
    return this.ruleWithVersions(rule.id);
  }

  /**
   * Arxivlash ERTADAN kuchga kiradi: bugungi kun kechqurun odatdagidek
   * hisoblanadi (xodimlar bugun amaldagi shartni bilib ishlamoqda —
   * pasaytirish qoidasi bilan bir xil). Avval tugagan kunlar darhol
   * hisoblab olinadi, aks holda 00:00–00:05 oralig'ida arxivlangan qoidada
   * kechagi rag'bat yo'qolardi.
   *
   * Tiklashda arxivda turgan kunlar «hisoblanmadi» deb yoziladi — ular
   * keyin orqaga qarab hisoblanib ketmasin.
   */
  async archiveRule(
    id: string,
    archived: boolean,
    effectiveFrom?: string,
    actor?: AuthUser,
  ) {
    const rule = await this.findRule(id);
    const today = businessDateKey(new Date());
    if (archived) {
      await this.evaluateRule(rule, addDayKey(today, -1));
      if (rule.archivedAt) throw new BadRequestException('Qoida allaqachon arxivlangan');
      // Arxiv kelgusi versiyalarni bekor qiladi — boshlanmagan qoidada bu
      // yagona versiya: tiklangach qoida na ishlar, na tahrirlanar edi.
      if (await this.notStartedVersion(rule.id)) {
        throw new BadRequestException(
          'Qoida hali boshlanmagan — arxivlashning o‘rniga o‘chiring',
        );
      }
      rule.archivedAt = new Date();
      // Qoida joriy davr oxirida to'xtaydi — undan keyingi rejalashtirilgan
      // o'zgarishlar ma'nosiz (qayta chiqarilganda eski reja «tirilmasin»).
      const end = this.archiveEnd(rule)!;
      const future = await this.versionRepo.find({
        where: { companyId: rule.companyId, ruleId: rule.id, cancelledAt: IsNull() },
      });
      for (const v of future) {
        if (String(v.effectiveFrom).slice(0, 10) > end) {
          v.cancelledAt = new Date();
          await this.versionRepo.save(v);
        }
      }
    } else if (rule.archivedAt) {
      const end = this.archiveEnd(rule)!;
      if (end >= today) {
        // Davr hali tugamagan — arxivlashni BEKOR qilish: qoida uzilmasdan
        // ishlashda davom etadi.
        await this.assertSlotFree(rule.companyId, rule, rule.id, today);
        rule.archivedAt = null;
      } else {
        // Qayta ishga tushirish — qayta yoqish bilan bir qoida: davr
        // boshidan, faqat OLDINGA. Arxivda turgan davrlar «hisoblanmadi».
        const start = snapPeriodStart(this.resolveDay(effectiveFrom), rule.period);
        await this.assertSlotFree(rule.companyId, rule, rule.id, start);
        for (
          let from = addDayKey(end, 1);
          from < start;
          from = nextPeriodStart(from, rule.period)
        ) {
          await this.skipDay(rule, from, incentivePeriodRange(from, rule.period).to);
        }
        await this.scheduleRestart(rule, addDayKey(end, 1), start, actor);
        rule.archivedAt = null;
      }
    }
    await this.ruleRepo.save(rule);
    return this.ruleWithVersions(rule.id);
  }

  /**
   * Arxivda turgan oraliq — «to'xtatilgan», tanlangan kundan — faol. Faqat
   * kunlar «hisoblanmadi» deb yozilsa kam: eski versiya faol qolib, xodim
   * bugun ham «≈ +9 600 so'm, kechasi hisobga tushadi» ni ko'rardi, pul esa
   * tushmasdi (oylik qoidada butun oy). Endi bu oddiy to'xtatish va qayta
   * yoqish: holat «To'xtatilgan», «… dan faol» o'zgarishi ko'rinib turadi.
   */
  private async scheduleRestart(
    rule: IncentiveRule,
    idleFrom: string,
    start: string,
    actor?: AuthUser,
  ) {
    const base = await this.versionAt(rule.id, idleFrom);
    if (!base) return;
    const rows = [
      ...(idleFrom < start ? [{ day: idleFrom, active: false }] : []),
      { day: start, active: true },
    ];
    await this.versionRepo.save(
      rows.map(({ day, active }) =>
        this.versionRepo.create({
          companyId: rule.companyId,
          ruleId: rule.id,
          effectiveFrom: day,
          active,
          tiers: normalizeTiers(base.tiers),
          minMeasure: base.minMeasure,
          rewardMode: IncentiveRewardMode.FLAT,
          createdById: actor?.userId ?? null,
          cancelledAt: null,
        }),
      ),
    );
  }

  /** Arxivlangan (yoki davr oxirida arxivga o'tayotgan) qoida shartlari o'zgarmaydi. */
  private assertNotArchived(rule: IncentiveRule) {
    if (rule.archivedAt) {
      throw new BadRequestException(
        'Qoida arxivlangan — shartni o‘zgartirish uchun avval arxivdan chiqaring',
      );
    }
  }

  /** Arxivlangan qoidaning oxirgi ishlaydigan kuni; arxivlanmagan — `null`. */
  private archiveEnd(rule: IncentiveRule): string | null {
    return rule.archivedAt
      ? archiveEndDay(businessDateKey(new Date(rule.archivedAt)), rule.period)
      : null;
  }

  /** Qoida shu kuni ishlayaptimi (arxivlangani — davri oxirigacha). */
  private runsOn(rule: IncentiveRule, day: string): boolean {
    const end = this.archiveEnd(rule);
    return !end || end >= day;
  }

  /** Kunni «hisoblanmadi» deb belgilaydi (bor bo'lsa tegmaydi). */
  private async skipDay(rule: IncentiveRule, dayKey: string, periodTo: string) {
    const exists = await this.dayRepo.findOne({
      where: { companyId: rule.companyId, ruleId: rule.id, dayKey },
    });
    if (exists) return;
    await this.dayRepo.save(
      this.dayRepo.create({
        companyId: rule.companyId,
        ruleId: rule.id,
        versionId: null,
        dayKey,
        periodTo,
        status: IncentiveDayStatus.SKIPPED,
      }),
    );
  }

  /**
   * O'chirish — faqat biror marta HISOBLANMAGAN qoida. Hisoblangani
   * arxivlanadi: tarix va to'langan pul izsiz yo'qolmasin.
   */
  async deleteRule(id: string) {
    const rule = await this.findRule(id);
    // Tugagan kunlar AVVAL hisoblanadi: kun tugab, hali hisoblanmagan
    // bo'lsa (00:00–00:05 yoki server o'chgan edi) o'chirish o'sha kunning
    // rag'batini izsiz yo'q qilardi.
    await this.evaluateRule(rule, addDayKey(businessDateKey(new Date()), -1));
    const evaluated = await this.dayRepo.count({
      where: {
        companyId: rule.companyId,
        ruleId: rule.id,
        status: IncentiveDayStatus.EVALUATED,
      },
    });
    if (evaluated > 0) {
      throw new BadRequestException(
        'Qoida bo‘yicha rag‘bat hisoblangan — o‘chirilsa berilgan rag‘bat izsiz qolardi. Arxivlang: natijalar saqlanadi',
      );
    }
    await this.dataSource.transaction(async (m) => {
      await m.delete(IncentiveDay, {
        companyId: rule.companyId,
        ruleId: rule.id,
      });
      await m.delete(IncentiveRuleVersion, {
        companyId: rule.companyId,
        ruleId: rule.id,
      });
      await m.delete(IncentiveRule, { id: rule.id, companyId: rule.companyId });
    });
    return { success: true };
  }

  /** Kunlik natijalar — kim oldi, kim olmadi va nega. */
  async ruleDays(ruleId: string, limit = 30) {
    const rule = await this.findRule(ruleId);
    const days = await this.dayRepo.find({
      where: { companyId: rule.companyId, ruleId: rule.id },
      order: { dayKey: 'DESC' },
      take: Math.min(Math.max(limit, 1), 90),
    });
    const awards = days.length
      ? await this.awardRepo.find({
          where: {
            companyId: rule.companyId,
            dayId: In(days.map((d) => d.id)),
          },
          order: { measure: 'DESC' },
        })
      : [];
    const names = await this.userNames(
      rule.companyId,
      awards.flatMap((a) => [a.workerId, a.cancelledById]),
    );
    return days.map((d) => ({
      id: d.id,
      dayKey: String(d.dayKey).slice(0, 10),
      periodTo: String(d.periodTo ?? d.dayKey).slice(0, 10),
      status: d.status,
      teamTotal: Number(d.teamTotal),
      contributors: d.contributors,
      average: Number(d.average),
      minimum: Number(d.minimum),
      rewardMode: d.rewardMode,
      pool: Number(d.pool),
      tierThreshold: d.tierThreshold != null ? Number(d.tierThreshold) : null,
      rewardRate: d.rewardRate != null ? Number(d.rewardRate) : null,
      awards: awards
        .filter((a) => a.dayId === d.id)
        .map((a) => ({
          id: a.id,
          workerId: a.workerId,
          workerName: names.get(a.workerId) ?? null,
          measure: Number(a.measure),
          qualified: a.qualified,
          rewardRate: Number(a.rewardRate),
          amount: Number(a.amount),
          status: a.status,
          cancelledAt: a.cancelledAt,
          cancelledByName: a.cancelledById
            ? (names.get(a.cancelledById) ?? null)
            : null,
          cancelReason: a.cancelReason,
        })),
    }));
  }

  // ─── Bekor qilish ─────────────────────────────────────────────

  /**
   * Bitta xodimning bir kunlik rag'batini bekor qilish (sabab majburiy).
   *
   * - Buyurtmasi hali YOPILMAGAN ishdan qo'shimcha olib tashlanadi —
   *   u hali hisobga tushmagan.
   * - Buyurtmasi allaqachon YOPILGAN ishda qo'shimcha O'Z KUNIDA qoladi
   *   (o'tgan kunlar o'zgarmaydi), uning o'rniga bugungi sana bilan teskari
   *   yozuv (`incentive_revoked`) — jarimani bekor qilish bilan bir xil
   *   model.
   */
  async cancelAward(awardId: string, reason: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const award = await this.awardRepo.findOne({
      where: { id: awardId, companyId },
    });
    if (!award) throw new NotFoundException('Rag‘bat topilmadi');
    await this.revoke([award], reason, actor);
    return { success: true };
  }

  /** Butun kunni bekor qilish — shu kungi barcha faol rag'batlar. */
  async cancelDay(dayId: string, reason: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const awards = await this.awardRepo.find({
      where: {
        companyId,
        dayId,
        qualified: true,
        status: IncentiveAwardStatus.ACTIVE,
      },
    });
    if (!awards.length) {
      throw new BadRequestException('Bu kunda bekor qilinadigan rag‘bat yo‘q');
    }
    await this.revoke(awards, reason, actor);
    return { success: true, cancelled: awards.length };
  }

  private async revoke(
    awards: IncentiveAward[],
    reason: string,
    actor: AuthUser,
  ) {
    const note = reason.trim();
    if (note.length < 3) throw new BadRequestException('Sabab majburiy');
    const companyId = this.tenantService.requireCompanyId();
    const done: { award: IncentiveAward; revoked: number }[] = [];

    for (const input of awards) {
      const result = await this.dataSource.transaction(async (m) => {
        // Qulf tartibi hisobdagi «Bekor qilish» bilan BIR XIL (`cancelAdjustment`):
        // avval mukofot yozuvi, keyin rag'bat. Teskari tartibda ikki sahifadan
        // bir vaqtda bosilsa baza ikkalasini ham «deadlock» bilan yiqitardi.
        const adj = await m.findOne(PayrollAdjustment, {
          where: { companyId, incentiveAwardId: input.id },
          lock: { mode: 'pessimistic_write' },
        });
        const award = await m.findOne(IncentiveAward, {
          where: { id: input.id, companyId },
          lock: { mode: 'pessimistic_write' },
        });
        // Butun kunni bekor qilishda birortasi shu payt hisobdan bekor
        // qilingan bo'lsa — qolganlari davom etadi.
        if (
          awards.length > 1 &&
          award?.status === IncentiveAwardStatus.CANCELLED
        ) {
          return null;
        }
        if (!award || award.status !== IncentiveAwardStatus.ACTIVE) {
          throw new BadRequestException('Rag‘bat allaqachon bekor qilingan');
        }
        if (!award.qualified) {
          throw new BadRequestException('Bu xodim rag‘bat olmagan');
        }
        // Rag'bat — mukofot yozuvi: uni hisobdagi «Bekor qilish» bilan bir
        // xil yopamiz (chiqim rad, defter teskari, yozuv O'CHMAYDI) —
        // qoldiqqa bekor qilingan KUNDA qaytadi, o'tgan kun o'zgarmaydi.
        const cancelledAt = new Date();
        let revoked = 0;
        if (adj && !adj.cancelledAt) {
          if (adj.expenseId) {
            await m.update(
              Expense,
              { id: adj.expenseId, companyId },
              {
                status: ExpenseStatus.REJECTED,
                rejectReason: `Rag‘bat bekor qilindi: ${note}`,
                reviewedById: actor.userId,
                reviewedAt: cancelledAt,
              },
            );
            await this.ledger.reverseByRef(
              m,
              LedgerRefType.EXPENSE,
              adj.expenseId,
              {
                createdById: actor.userId,
                note: 'Rag‘bat bekor qilindi (teskari)',
              },
            );
          }
          await this.ledger.reverseByRef(
            m,
            LedgerRefType.PAYROLL_ADJUSTMENT,
            adj.id,
            { createdById: actor.userId, note: `Bekor qilindi: ${note}` },
          );
          adj.cancelledAt = cancelledAt;
          adj.cancelledById = actor.userId;
          adj.cancelReason = note;
          await m.save(adj);
          revoked = Math.round(Number(adj.amount) || 0);
        }
        award.status = IncentiveAwardStatus.CANCELLED;
        award.cancelledAt = cancelledAt;
        award.cancelledById = actor.userId;
        award.cancelReason = note;
        await m.save(award);
        return { award, revoked };
      });
      if (result) done.push(result);
    }

    const rules = await this.ruleRepo.find({
      where: {
        companyId,
        id: In([...new Set(done.map((d) => d.award.ruleId))]),
      },
    });
    const ruleName = new Map(rules.map((r) => [r.id, r.name]));
    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(companyId, actor.userId);
    await this.notifications.deliver(
      companyId,
      done
        .filter((d) => d.award.workerId !== actor.userId)
        .map(({ award }) => ({
          recipientId: award.workerId,
          category: NotificationCategory.PAYMENT,
          type: 'incentive_cancelled',
          title: `${actorLabelUz(actorRole, actorName)} rag‘batni bekor qildi`,
          body: [
            ruleName.get(award.ruleId),
            businessDateLabel(this.dayStart(award.dayKey)),
            `Summa: ${formatSom(award.amount)}`,
            `Sabab: ${note}`,
          ]
            .filter(Boolean)
            .join(' · '),
          data: {
            msg: 'incentive_cancelled',
            url: '/my-account',
            rule: ruleName.get(award.ruleId) ?? '',
            dayKey: String(award.dayKey).slice(0, 10),
            amount: Number(award.amount),
            reason: note,
            actorRole,
            actorName,
          },
        })),
      [],
      actor.userId,
    );
  }

  // ─── Progress (joriy davr) ───────────────────────────────────

  /**
   * Joriy DAVR progressi — xodimning bosh sahifasi / ish navbati va rahbar
   * paneli. Jamoa rejasida — jamoa jami va xodim hissasi; shaxsiy
   * maqsadda — xodimning O'Z natijasi. «Taxminan» — davr hali tugamagan.
   */
  async progress(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    const today = businessDateKey(now);
    // Arxivlangani ham — joriy davri tugaguncha ishlaydi.
    const rules = (await this.ruleRepo.find({ where: { companyId } })).filter(
      (r) => this.runsOn(r, today),
    );
    const supervisor = SUPERVISOR_ROLES.includes(user.role);
    // Tsex xodimi — ishi bo'yicha: yuvadigan har kim yuvish rejasida
    // (egasi 2026-12-21; ilgari yuvgan qadoqlovchi rejani ko'rmasdi).
    const acting = await this.actingRolesOf(companyId, user);
    const mine = (r: IncentiveRule) =>
      r.roles.some((role) => acting.includes(role as UserRole));
    const visible = rules.filter((r) => mine(r) || supervisor);
    if (!visible.length) return [];
    const versions = await this.versionRepo.find({
      where: {
        companyId,
        ruleId: In(visible.map((r) => r.id)),
        cancelledAt: IsNull(),
      },
    });
    const active = visible
      .map((rule) => {
        const range = incentivePeriodRange(today, rule.period);
        return {
          rule,
          range,
          // Davr BIR BUTUN — o'sha davr boshidagi shart amal qiladi.
          version: versionForDay(
            versions.filter((v) => v.ruleId === rule.id),
            range.from,
          ),
        };
      })
      .filter((x) => x.version?.active);
    if (!active.length) return [];

    // Xodimning oxirgi hisoblangan natijasi — «O'tgan davr: +X so'm».
    const since = addDayKey(today, -40);
    const recentAwards = await this.awardRepo
      .createQueryBuilder('a')
      .innerJoin(IncentiveDay, 'd', 'd.id = a.dayId')
      .select('a.ruleId', 'ruleId')
      .addSelect("to_char(a.day_key, 'YYYY-MM-DD')", 'dayKey')
      .addSelect("to_char(COALESCE(d.period_to, d.day_key), 'YYYY-MM-DD')", 'periodTo')
      .addSelect('a.measure', 'measure')
      .addSelect('a.qualified', 'qualified')
      .addSelect('a.amount', 'amount')
      .addSelect('a.status', 'status')
      .addSelect('d.minimum', 'minimum')
      .addSelect('d.tierThreshold', 'tierThreshold')
      .where('a.companyId = :companyId', { companyId })
      .andWhere('a.workerId = :workerId', { workerId: user.userId })
      .andWhere('a.dayKey >= :since', { since })
      .orderBy('a.dayKey', 'DESC')
      .getRawMany<{
        ruleId: string;
        dayKey: string;
        periodTo: string;
        measure: string;
        qualified: boolean;
        amount: string;
        status: string;
        minimum: string;
        tierThreshold: string | null;
      }>();

    const out = [];
    for (const { rule, range, version } of active) {
      const rows = await this.contributions(
        this.dataSource.manager,
        companyId,
        rule.metric,
        this.dayStart(range.from),
        now,
      );
      const byWorker = this.sumByWorker(rows, rule.roles);
      const result = evaluateIncentive({
        scope: rule.scope,
        rewardKind: rule.rewardKind,
        contributions: byWorker,
        tiers: version!.tiers,
        minMeasure: Number(version!.minMeasure),
        rewardMode: version!.rewardMode,
      });
      const team = rule.scope === IncentiveScope.TEAM;
      const tiers = normalizeTiers(version!.tiers);
      const self = round2(
        byWorker.find((c) => c.workerId === user.userId)?.measure ?? 0,
      );
      // Jamoada — jamoa jami, shaxsiyda — xodimning o'zi.
      const measured = team ? result.teamTotal : self;
      const next = nextTier(measured, tiers);
      const selfAward = result.awards.find((a) => a.workerId === user.userId);
      const last = recentAwards.find(
        (a) => a.ruleId === rule.id && a.dayKey < range.from,
      );
      const names = supervisor
        ? await this.userNames(
            companyId,
            byWorker.map((w) => w.workerId),
          )
        : new Map<string, string>();
      out.push({
        ruleId: rule.id,
        name: rule.name,
        metric: rule.metric,
        unit: INCENTIVE_METRICS[rule.metric].unit,
        scope: rule.scope,
        period: rule.period,
        rewardKind: rule.rewardKind,
        periodFrom: range.from,
        periodTo: range.to,
        dayKey: range.from,
        tiers,
        minMeasure: clampMeasure(version!.minMeasure),
        rewardMode: version!.rewardMode,
        rate: result.rate,
        steps: result.steps,
        pool: result.pool,
        teamTotal: result.teamTotal,
        contributors: result.contributors,
        average: result.average,
        minimum: result.minimum,
        reached: reachedTier(measured, tiers),
        next,
        remaining: next ? round2(next.threshold - measured) : 0,
        eligible: mine(rule),
        self,
        // Davr shu holatda yopilsa — xodim oladigan taxmin.
        selfEstimate: selfAward?.amount ?? 0,
        lastResult: last
          ? {
              dayKey: String(last.dayKey).slice(0, 10),
              periodTo: String(last.periodTo).slice(0, 10),
              measure: Number(last.measure),
              minimum: Number(last.minimum),
              qualified: last.qualified,
              teamReached: last.tierThreshold != null,
              amount: Number(last.amount),
              cancelled: last.status === String(IncentiveAwardStatus.CANCELLED),
            }
          : null,
        workers: supervisor
          ? byWorker
              .map((w) => {
                const measure = round2(w.measure);
                const award = result.awards.find(
                  (a) => a.workerId === w.workerId,
                );
                return {
                  workerId: w.workerId,
                  name: names.get(w.workerId) ?? null,
                  measure,
                  eligible: w.eligible,
                  meets: team
                    ? measure + 1e-9 >= result.minimum
                    : !!award?.qualified,
                  tier: award?.tier?.threshold ?? null,
                  estimate: award?.amount ?? 0,
                };
              })
              .sort((a, b) => b.measure - a.measure)
          : undefined,
      });
    }
    return out;
  }

  // ─── Hisoblash (scheduler) ────────────────────────────────────

  /**
   * Tugagan DAVRLARNI hisoblaydi — barcha korxonalar. Har davr BIR MARTA
   * (`incentive_days` noyob indeksi: `day_key` = davr boshi); server bir
   * necha kun o'chgan bo'lsa ham oxirgi `MAX_CATCH_UP_DAYS` kun to'ldiriladi.
   */
  async evaluateDue(now: Date = new Date()): Promise<number> {
    const yesterday = addDayKey(businessDateKey(now), -1);
    // Arxivlangan qoida joriy DAVRI oxirigacha hisoblanadi (`archiveEnd`).
    const recent = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);
    const rules = (await this.ruleRepo.find()).filter(
      (r) => !r.archivedAt || new Date(r.archivedAt) >= recent,
    );
    let evaluated = 0;
    for (const rule of rules) {
      const end = this.archiveEnd(rule);
      const lastDay = end && end < yesterday ? end : yesterday;
      try {
        evaluated += await this.evaluateRule(rule, lastDay);
      } catch (err) {
        this.logger.error(`Rag‘bat hisoblanmadi (${rule.id}): ${String(err)}`);
      }
    }
    return evaluated;
  }

  /**
   * `lastDay` gacha TUGAGAN davrlar. Davr kesilmaydi: arxivlangan qoida
   * ham joriy davrini oxirigacha ishlaydi (`archiveEndDay`).
   */
  private async evaluateRule(
    rule: IncentiveRule,
    lastDay: string,
  ): Promise<number> {
    const versions = await this.versionRepo.find({
      where: {
        companyId: rule.companyId,
        ruleId: rule.id,
        cancelledAt: IsNull(),
      },
    });
    if (!versions.length) return 0;
    const firstDay = versions
      .map((v) => String(v.effectiveFrom).slice(0, 10))
      .sort()[0];
    const firstFrom = incentivePeriodRange(firstDay, rule.period).from;
    const last = await this.dayRepo
      .createQueryBuilder('d')
      .select("to_char(MAX(d.day_key), 'YYYY-MM-DD')", 'max')
      .where('d.company_id = :c AND d.rule_id = :r', {
        c: rule.companyId,
        r: rule.id,
      })
      .getRawOne<{ max: string | null }>();
    const floor = incentivePeriodRange(
      addDayKey(lastDay, -(MAX_CATCH_UP_DAYS - 1)),
      rule.period,
    ).from;
    let from = last?.max
      ? nextPeriodStart(String(last.max).slice(0, 10), rule.period)
      : firstFrom;
    if (from < floor) from = floor;
    if (from < firstFrom) from = firstFrom;
    let count = 0;
    while (from <= lastDay) {
      const range = incentivePeriodRange(from, rule.period);
      // Davr BO'LINMAYDI — faqat tugagan davr hisoblanadi (arxivlanganda ham:
      // arxiv davr oxirida kuchga kiradi).
      if (range.to > lastDay) break;
      if (await this.evaluatePeriod(rule, versions, range.from, range.to)) count += 1;
      from = nextPeriodStart(range.from, rule.period);
    }
    return count;
  }

  /** Bitta davrni hisoblaydi va natijani yozadi. `false` — allaqachon bor. */
  async evaluatePeriod(
    rule: IncentiveRule,
    versions: IncentiveRuleVersion[],
    from: string,
    to: string,
  ): Promise<boolean> {
    const companyId = rule.companyId;
    // Davr BIR BUTUN — davr boshidagi shart.
    const version = versionForDay(versions, from);
    const notices: RoutedNotification[] = [];
    const unit = INCENTIVE_METRICS[rule.metric].unit;
    const unitText = unitUz(rule.metric);
    const periodText = this.periodLabelUz(rule.period, from, to);
    const periodData = { period: rule.period, periodFrom: from, periodTo: to, dayKey: from };

    const created = await this.dataSource.transaction(async (m) => {
      const exists = await m.findOne(IncentiveDay, {
        where: { companyId, ruleId: rule.id, dayKey: from },
      });
      if (exists) return false;

      if (!version || !version.active) {
        await m.save(
          m.create(IncentiveDay, {
            companyId,
            ruleId: rule.id,
            versionId: version?.id ?? null,
            dayKey: from,
            periodTo: to,
            status: IncentiveDayStatus.SKIPPED,
          }),
        );
        return true;
      }

      const start = this.dayStart(from);
      const end = new Date(this.dayStart(to).getTime() + 24 * 60 * 60 * 1000);
      const rows = await this.contributions(m, companyId, rule.metric, start, end);
      const byWorker = this.sumByWorker(rows, rule.roles);
      const result = evaluateIncentive({
        scope: rule.scope,
        rewardKind: rule.rewardKind,
        contributions: byWorker,
        tiers: version.tiers,
        minMeasure: Number(version.minMeasure),
        rewardMode: version.rewardMode,
      });
      const perUnit = rule.rewardKind === IncentiveRewardKind.PER_UNIT;
      const day = await m.save(
        m.create(IncentiveDay, {
          companyId,
          ruleId: rule.id,
          versionId: version.id,
          dayKey: from,
          periodTo: to,
          status: IncentiveDayStatus.EVALUATED,
          teamTotal: result.teamTotal.toFixed(2),
          contributors: result.contributors,
          average: result.average.toFixed(2),
          minimum: result.minimum.toFixed(2),
          tierThreshold: result.tier ? result.tier.threshold.toFixed(2) : null,
          rewardRate: result.tier && perUnit ? result.rate.toFixed(2) : null,
          rewardMode: version.rewardMode,
          pool: result.pool.toFixed(2),
        }),
      );

      // Rag'bat — davrning OXIRGI kuniga yoziladi: hisob tarixida o'sha
      // kun qatorida chiqadi (ertasi 00:05 da hisoblansa ham).
      const recordedAt = new Date(end.getTime() - 1000);
      for (const a of result.awards) {
        const amount = a.qualified ? a.amount : 0;
        const award = await m.save(
          m.create(IncentiveAward, {
            companyId,
            dayId: day.id,
            ruleId: rule.id,
            dayKey: from,
            workerId: a.workerId,
            measure: a.measure.toFixed(2),
            qualified: a.qualified,
            rewardRate: a.rate.toFixed(2),
            amount: amount.toFixed(2),
            status: IncentiveAwardStatus.ACTIVE,
          }),
        );
        if (amount > 0) {
          await this.writeBonus(m, {
            companyId,
            workerId: a.workerId,
            amount,
            recordedAt,
            awardId: award.id,
            note: [
              rule.name,
              periodText,
              `${a.tier?.threshold ?? ''} ${unitText} pog‘onasi`,
              perUnit
                ? `${a.measure} ${unitText} × ${formatSom(a.rate)}`
                : `${a.measure} ${unitText}`,
            ].join(', '),
          });
        }
        if (a.qualified) {
          // Jamoa yuqoriroq pog'onaga yetgan-u, xodim uning minimumiga
          // yetmagan bo'lsa — nega kamroq olgani aytiladi.
          const above =
            rule.scope === IncentiveScope.TEAM && perUnit
              ? result.steps.find(
                  (st) => st.reached && st.threshold > (a.tier?.threshold ?? 0),
                )
              : undefined;
          notices.push({
            recipientId: a.workerId,
            category: NotificationCategory.PAYMENT,
            type: 'incentive_awarded',
            title: `Rag‘bat: +${formatSom(amount)}`,
            body: [
              rule.name,
              periodText,
              perUnit
                ? `${a.measure} ${unitText} × ${formatSom(a.rate)}`
                : `${a.measure} ${unitText}`,
              'Hisobingizga tushdi',
              ...(above
                ? [
                    `${above.threshold} ${unitText} pog‘onasi uchun ${above.minimum} ${unitText} kerak edi`,
                  ]
                : []),
            ].join(' · '),
            data: {
              msg: 'incentive_awarded',
              url: '/my-account',
              rule: rule.name,
              unit,
              ...periodData,
              measure: a.measure,
              ...(perUnit ? { reward: a.rate } : {}),
              amount,
              ...(above
                ? { nextThreshold: above.threshold, nextMinimum: above.minimum }
                : {}),
            },
          });
        } else if (rule.scope === IncentiveScope.TEAM && result.tier) {
          // Jamoa yetgan-u, xodim minimumga yetmagan.
          notices.push({
            recipientId: a.workerId,
            category: NotificationCategory.PAYMENT,
            type: 'incentive_missed',
            title: `Rag‘bat olinmadi — ${periodText}`,
            body: [
              rule.name,
              `Siz: ${a.measure} ${unitText}`,
              `Kamida ${result.minimum} ${unitText} kerak edi`,
            ].join(' · '),
            data: {
              msg: 'incentive_missed',
              url: '/tasks',
              rule: rule.name,
              unit,
              ...periodData,
              measure: a.measure,
              minimum: result.minimum,
            },
          });
        }
      }
      return true;
    });

    if (created && notices.length) {
      await this.notifications.deliver(companyId, notices, [], null);
    }
    return created;
  }

  /**
   * Pog'onaga yetganda — BIR MARTA (har pog'ona uchun, davr ichida).
   * Jamoa rejasida — qoida tegishli hamma xodimga; shaxsiy maqsadda —
   * yetgan xodimning O'ZIGA. Scheduler har necha daqiqada tekshiradi.
   */
  async notifyReached(now: Date = new Date()): Promise<void> {
    const today = businessDateKey(now);
    const rules = (await this.ruleRepo.find()).filter(
      (r) => this.runsOn(r, today),
    );
    for (const rule of rules) {
      try {
        const versions = await this.versionRepo.find({
          where: {
            companyId: rule.companyId,
            ruleId: rule.id,
            cancelledAt: IsNull(),
          },
        });
        const range = incentivePeriodRange(today, rule.period);
        const version = versionForDay(versions, range.from);
        if (!version?.active) continue;
        const rows = await this.contributions(
          this.dataSource.manager,
          rule.companyId,
          rule.metric,
          this.dayStart(range.from),
          now,
        );
        const byWorker = this.sumByWorker(rows, rule.roles);
        const result = evaluateIncentive({
          scope: rule.scope,
          rewardKind: rule.rewardKind,
          contributions: byWorker,
          tiers: version.tiers,
          minMeasure: Number(version.minMeasure),
          rewardMode: version.rewardMode,
        });
        const unit = INCENTIVE_METRICS[rule.metric].unit;
        const unitText = unitUz(rule.metric);
        const perUnit = rule.rewardKind === IncentiveRewardKind.PER_UNIT;
        const periodData = {
          period: rule.period,
          periodFrom: range.from,
          periodTo: range.to,
        };

        if (rule.scope === IncentiveScope.TEAM) {
          const tier = result.tier;
          if (!tier) continue;
          const claimed = await this.claim(
            rule.companyId,
            `incentiveReach:${rule.id}:${range.from}:${tier.threshold}`,
          );
          if (!claimed) continue;
          const step = result.steps.find((st) => st.threshold === tier.threshold);
          const rate = step?.rate ?? tier.reward;
          const minimum = result.minimum;
          const recipients = await this.recipients.byActingRoles(
            rule.companyId,
            rule.roles as UserRole[],
          );
          await this.notifications.deliver(
            rule.companyId,
            recipients.map((recipientId) => ({
              recipientId,
              category: NotificationCategory.PAYMENT,
              type: 'incentive_team_reached',
              title: `Jamoa rejaga yetdi: ${tier.threshold} ${unitText}`,
              body: [
                rule.name,
                perUnit
                  ? `Har ${unitText} uchun ${version.rewardMode === IncentiveRewardMode.FLAT ? '' : '≈ '}+${formatSom(rate)}`
                  : `Jamoaga: ${formatSom(tier.reward)}`,
                ...(minimum > 0 ? [`Shart: har bir xodim kamida ${minimum} ${unitText}`] : []),
              ].join(' · '),
              data: {
                msg: 'incentive_team_reached',
                url: '/tasks',
                rule: rule.name,
                unit,
                ...periodData,
                threshold: tier.threshold,
                ...(perUnit ? { reward: rate } : { pot: tier.reward }),
                ...(minimum > 0 ? { minimum } : {}),
              },
            })),
            [],
            null,
          );
          continue;
        }

        // Shaxsiy maqsad — yetgan xodimning o'ziga.
        for (const a of result.awards) {
          if (!a.tier) continue;
          const claimed = await this.claim(
            rule.companyId,
            `incentiveGoal:${rule.id}:${range.from}:${a.workerId}:${a.tier.threshold}`,
          );
          if (!claimed) continue;
          await this.notifications.deliver(
            rule.companyId,
            [
              {
                recipientId: a.workerId,
                category: NotificationCategory.PAYMENT,
                type: 'incentive_goal_reached',
                title: `Rejangizga yetdingiz: ${a.tier.threshold} ${unitText}`,
                body: [
                  rule.name,
                  `Hozircha: +${formatSom(a.amount)}`,
                  'Davr tugagach hisobingizga tushadi',
                ].join(' · '),
                data: {
                  msg: 'incentive_goal_reached',
                  url: '/tasks',
                  rule: rule.name,
                  unit,
                  ...periodData,
                  threshold: a.tier.threshold,
                  amount: a.amount,
                },
              },
            ],
            [],
            null,
          );
        }
      } catch (err) {
        this.logger.warn(
          `Rag‘bat progressi tekshirilmadi (${rule.id}): ${String(err)}`,
        );
      }
    }
  }

  /** «27-sentabr 2026» / «21–27-sentabr haftasi» / «sentabr 2026». */
  private periodLabelUz(period: IncentivePeriod, from: string, to: string): string {
    if (period === IncentivePeriod.DAY) return businessDateLabel(this.dayStart(from));
    if (period === IncentivePeriod.WEEK) {
      return `${businessDateLabel(this.dayStart(from))} – ${businessDateLabel(this.dayStart(to))}`;
    }
    const label = businessDateLabel(this.dayStart(from));
    return label.replace(/^\d+-/, '');
  }

  /**
   * Rag'bat — MUKOFOT (`payroll_adjustments`), boshqa mukofotlar bilan bir
   * yo'l: SALARY chiqim + yozuv + defter. Qoldiqqa darhol ta'sir qiladi
   * (docs/agents/payroll/sealing-adjustments.md). `incentiveAwardId` uni
   * tizim yozuvi qiladi — hisobdan faqat «Bekor qilish» mumkin.
   */
  private async writeBonus(
    m: EntityManager,
    input: {
      companyId: string;
      workerId: string;
      amount: number;
      recordedAt: Date;
      awardId: string;
      note: string;
    },
  ): Promise<PayrollAdjustment> {
    const worker = await m.findOne(User, {
      where: { id: input.workerId, companyId: input.companyId },
      select: ['id', 'fullName'],
    });
    const expense = await m.save(
      m.create(Expense, {
        companyId: input.companyId,
        amount: input.amount.toFixed(2),
        category: ExpenseCategory.SALARY,
        note: `Rag‘bat: ${worker?.fullName ?? ''} — ${input.note}, avtomatik`,
        spentAt: input.recordedAt,
        status: ExpenseStatus.APPROVED,
        createdById: null,
        createdByRole: UserRole.COMPANY_ADMIN,
        reviewedById: null,
        reviewedAt: input.recordedAt,
      }),
    );
    const adjustment = await m.save(
      m.create(PayrollAdjustment, {
        companyId: input.companyId,
        workerId: input.workerId,
        type: PayrollAdjustmentType.BONUS,
        amount: input.amount.toFixed(2),
        note: input.note,
        penaltyType: null,
        recordedAt: input.recordedAt,
        recordedById: null,
        expenseId: expense.id,
        incentiveAwardId: input.awardId,
      }),
    );
    // Scheduler'da so'rov (tenant) konteksti yo'q — korxona aniq uzatiladi,
    // aks holda defter «Korxona konteksti topilmadi» deb butun kunni
    // orqaga qaytarardi.
    const opts = { companyId: input.companyId, createdById: null };
    await this.ledger.postSource(
      m,
      LedgerService.deriveFromExpense(expense),
      opts,
    );
    await this.ledger.postSource(
      m,
      LedgerService.deriveFromAdjustment(adjustment),
      opts,
    );
    return adjustment;
  }

  // ─── Yordamchilar ─────────────────────────────────────────────

  /**
   * Davrdagi hissa (`start` … `until`) — o'lchovning O'Z manbasidan,
   * ish haqi bilan BIR qoida:
   * - sex ishi (yuvish, qadoqlash, joyida yuvish) — `counted` ish yozuvi,
   *   faqat m² xizmat, ulush bilan. Qayta yuvish ham sanaladi (u yangi
   *   `counted` yozuv, haqi to'lanadi — jamoa o'sha gilamni haqiqatan
   *   yuvgan); qaytarilgan sifatsiz ish (`returned`) sanalmaydi;
   * - haydovchi — o'zi OLIB KELGAN (`picked_up_at`) va o'zi YETKAZGAN
   *   (`delivered_at`) har buyurtma = 1.
   */
  private async contributions(
    m: EntityManager,
    companyId: string,
    metric: IncentiveMetric,
    start: Date,
    until: Date,
  ): Promise<ContributionRow[]> {
    const spec = INCENTIVE_METRICS[metric];
    if (spec.workLogRole) {
      const rows = await m
        .createQueryBuilder(OrderItemWorkLog, 'log')
        .innerJoin(OrderItem, 'item', 'item.id = log.orderItemId')
        .innerJoin(Service, 'svc', 'svc.id = item.serviceId')
        .innerJoin(User, 'u', 'u.id = log.workerId')
        .select('log.workerId', 'workerId')
        .addSelect('u.role', 'role')
        .addSelect('SUM(COALESCE(item.area, 0) * log.share)', 'measure')
        .where('log.companyId = :companyId', { companyId })
        .andWhere('log.role = :role', { role: spec.workLogRole })
        .andWhere('log.status = :counted', { counted: WorkLogStatus.COUNTED })
        .andWhere('log.completedAt >= :start AND log.completedAt < :until', {
          start,
          until,
        })
        .andWhere('svc.unitType = :sqm', { sqm: ServiceUnitType.SQ_METER })
        .groupBy('log.workerId')
        .addGroupBy('u.role')
        .getRawMany<{ workerId: string; role: string; measure: string }>();
      return rows.map((r) => ({
        workerId: r.workerId,
        role: r.role,
        measure: Number(r.measure) || 0,
      }));
    }
    // Haydovchi: olib kelish + yetkazish, har biri 1 buyurtma.
    // Yo'lda boshqasiga o'tgan gilamda olib kelish mijozdan olganniki (`pickup-payee`).
    const leg = (driver: string, atCol: string) =>
      m
        .createQueryBuilder(Order, 'o')
        .innerJoin(User, 'u', `u.id = ${driver}`)
        .select(driver, 'workerId')
        .addSelect('u.role', 'role')
        .addSelect('COUNT(*)', 'measure')
        .where('o.companyId = :companyId', { companyId })
        .andWhere(`o.${atCol} >= :start AND o.${atCol} < :until`, {
          start,
          until,
        })
        .groupBy(driver)
        .addGroupBy('u.role')
        .getRawMany<{ workerId: string; role: string; measure: string }>();
    const [pickups, deliveries] = await Promise.all([
      leg(PICKUP_PAYEE_SQL, 'pickedUpAt'),
      leg('o.deliveryDriverId', 'deliveredAt'),
    ]);
    return [...pickups, ...deliveries].map((r) => ({
      workerId: r.workerId,
      role: r.role,
      measure: Number(r.measure) || 0,
    }));
  }

  private async actingRolesOf(
    companyId: string,
    user: AuthUser,
  ): Promise<UserRole[]> {
    if (!isWorkshopRole(user.role)) return [user.role];
    const row = await this.userRepo.findOne({
      where: { id: user.userId, companyId },
      select: ['id', 'role', 'workshopJobs'],
    });
    return row ? workshopActingRoles(row) : [user.role];
  }

  private sumByWorker(rows: ContributionRow[], roles: string[]) {
    // Tsex rejasida — ishni qilgan har bir tsex xodimi (asosiy ishi
    // boshqa bo'lsa ham): o'lchov allaqachon ish turi bo'yicha (`log.role`).
    const workshopRule = roles.some((role) => isWorkshopRole(role));
    const byWorker = new Map<string, { measure: number; eligible: boolean }>();
    for (const r of rows) {
      const cur = byWorker.get(r.workerId) ?? {
        measure: 0,
        eligible:
          roles.includes(r.role) || (workshopRule && isWorkshopRole(r.role)),
      };
      cur.measure += r.measure;
      byWorker.set(r.workerId, cur);
    }
    return [...byWorker.entries()].map(([workerId, v]) => ({
      workerId,
      measure: v.measure,
      eligible: v.eligible,
    }));
  }

  /**
   * Qachondan: `now` = BUGUN (kun butunligicha), `tomorrow`, yoki sana.
   * O'tgan kun rad etiladi — orqaga sanalash yo'q.
   */
  private resolveDay(input: string | undefined): string {
    const today = businessDateKey(new Date());
    const value = (input ?? 'tomorrow').trim();
    if (value === 'now') return today;
    if (value === 'tomorrow') return addDayKey(today, 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < today) {
      throw new BadRequestException(
        'Qoida o‘tgan kundan amal qila olmaydi — o‘tgan kunlar uchun mukofot yozing',
      );
    }
    return value;
  }

  /**
   * Yangi versiyani yozadi. O'sha kunga versiya bo'lsa — uni almashtiradi
   * (bir kun — bitta versiya). «Bugundan» pasaytirish faqat bugun
   * kiritilgan versiyani tuzatishda.
   */
  private async writeVersion(
    rule: IncentiveRule,
    dayKey: string,
    next: {
      active: boolean;
      tiers: IncentiveTier[];
      minMeasure: number;
      rewardMode: IncentiveRewardMode;
    },
    actor: AuthUser,
  ): Promise<IncentiveRuleVersion> {
    const companyId = rule.companyId;
    const today = businessDateKey(new Date());
    const versions = await this.versionRepo.find({
      where: { companyId, ruleId: rule.id, cancelledAt: IsNull() },
    });
    const previous = versionForDay(
      versions.filter((v) => String(v.effectiveFrom).slice(0, 10) < dayKey),
      addDayKey(dayKey, -1),
    );
    const sameDay = versions.find(
      (v) => String(v.effectiveFrom).slice(0, 10) === dayKey,
    );
    // Ishlab turgan qoidada bir vaqtda BITTA kelgusi o'zgarish (ish haqi
    // rejasi bilan bir qoida): boshqa kundagi kelgusi versiya ustiga yana
    // versiya qo'yilsa tartib va «nimadan nimaga» chalkashardi.
    const otherFuture = versions.find((v) => {
      const d = String(v.effectiveFrom).slice(0, 10);
      return d > today && d !== dayKey;
    });
    if (otherFuture) {
      throw new BadRequestException(
        `Qoidada ${businessDateLabel(new Date(`${String(otherFuture.effectiveFrom).slice(0, 10)}T12:00:00Z`))} dan boshlanadigan o‘zgarish bor. Yangisini kiritish uchun avval uni bekor qiling.`,
      );
    }
    if (dayKey === today) {
      const reduces = isVersionReduction(sameDay ?? previous, next);
      const correction =
        !!sameDay && businessDateKey(new Date(sameDay.createdAt)) === today;
      if (reduces && !correction) {
        throw new BadRequestException(
          'Rag‘batni kamaytirish yoki to‘xtatish ertadan kuchga kiradi — xodimlar bugun amaldagi qoidani bilib ishlamoqda. «Bugundan» faqat bugun kiritilgan xatoni tuzatish uchun',
        );
      }
    }
    if (sameDay) {
      sameDay.active = next.active;
      sameDay.tiers = next.tiers;
      sameDay.minMeasure = next.minMeasure.toFixed(2);
      sameDay.rewardMode = next.rewardMode;
      sameDay.createdById = actor.userId;
      return this.versionRepo.save(sameDay);
    }
    return this.versionRepo.save(
      this.versionRepo.create({
        companyId,
        ruleId: rule.id,
        effectiveFrom: dayKey,
        active: next.active,
        tiers: next.tiers,
        minMeasure: next.minMeasure.toFixed(2),
        rewardMode: next.rewardMode,
        createdById: actor.userId,
        cancelledAt: null,
      }),
    );
  }

  /**
   * Qoida hali BOSHLANMAGAN bo'lsa — uning yagona (birinchi) versiyasi.
   * Bugun yoki undan oldin boshlangan versiya bo'lsa `null`.
   */
  private async notStartedVersion(ruleId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const today = businessDateKey(new Date());
    const versions = await this.versionRepo.find({
      where: { companyId, ruleId, cancelledAt: IsNull() },
      order: { effectiveFrom: 'ASC' },
    });
    const first = versions[0];
    if (!first || String(first.effectiveFrom).slice(0, 10) <= today) return null;
    return first;
  }

  /** O'sha kuni amal qiladigan versiya (kelajakdagi kun uchun ham). */
  private async versionAt(ruleId: string, dayKey: string) {
    const companyId = this.tenantService.requireCompanyId();
    const versions = await this.versionRepo.find({
      where: { companyId, ruleId, cancelledAt: IsNull() },
    });
    return (
      versionForDay(versions, dayKey) ??
      // Hali boshlanmagan qoida: eng birinchi versiya asos bo'ladi.
      [...versions].sort((a, b) =>
        String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)),
      )[0] ??
      null
    );
  }

  private cleanTiers(tiers: IncentiveTierDto[]): IncentiveTier[] {
    const clean = normalizeTiers(tiers);
    if (!clean.length) {
      throw new BadRequestException(
        'Kamida bitta pog‘ona kerak: chegara va summa',
      );
    }
    const bad = tierOrderIssue(clean);
    if (bad != null) {
      throw new BadRequestException(
        `${clean[bad]!.threshold} chegarasining mukofoti ${clean[bad - 1]!.threshold} nikidan katta bo‘lishi kerak — aks holda ko‘proq ishlagan kam oladi`,
      );
    }
    return clean;
  }

  /**
   * Bir «o'rinda» (nima sanaladi × kimniki × davr) bitta FAOL qoida. Aks
   * holda bitta natija uchun bir necha marta to'lanardi — foydalanuvchi
   * uchta bir xil kunlik jamoa qoidasi yaratgan va bir xil m² uch marta
   * pullangan edi. Qo'shimcha daraja kerak bo'lsa — mavjud qoidaga pog'ona.
   */
  private async assertSlotFree(
    companyId: string,
    rule: { metric: IncentiveMetric; scope: IncentiveScope; period: IncentivePeriod },
    exceptId?: string,
    /** Yangi qoida qaysi kundan ishlaydi — arxivlanayotgan qoida shu kungacha tugasa, o'rin bo'sh. */
    startDay?: string,
  ) {
    const slot = incentiveSlotKey(rule);
    const from = startDay ?? businessDateKey(new Date());
    const clash = (await this.ruleRepo.find({ where: { companyId } })).find(
      (r) =>
        r.id !== exceptId &&
        incentiveSlotKey(r) === slot &&
        // Arxivlangani ham o'rinni joriy davri OXIRIGACHA band qiladi —
        // aks holda o'sha oyga ikkinchi qoida qo'yilib, bir ish ikki marta
        // pullanardi. Keyingi davrdan boshlanadigan almashtirish mumkin.
        this.runsOn(r, from),
    );
    if (clash) {
      const end = this.archiveEnd(clash);
      throw new BadRequestException(
        end
          ? `Bu natija uchun «${clash.name}» qoidasi ${businessDateLabel(new Date(`${end}T12:00:00Z`))} gacha ishlaydi — yangisi undan keyin boshlanishi mumkin.`
          : `Bu natija uchun «${clash.name}» qoidasi bor — bir natija ikki marta pullanmasin. Qo‘shimcha daraja kerak bo‘lsa, o‘sha qoidaga pog‘ona qo‘shing.`,
      );
    }
  }

  private async findRule(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const rule = await this.ruleRepo.findOne({ where: { id, companyId } });
    if (!rule) throw new NotFoundException('Qoida topilmadi');
    return rule;
  }

  private async ruleWithVersions(id: string) {
    const all = await this.listRules();
    return all.find((r) => r.id === id) ?? null;
  }

  private ruleView(rule: IncentiveRule) {
    return {
      id: rule.id,
      name: rule.name,
      roles: rule.roles,
      metric: rule.metric,
      scope: rule.scope,
      period: rule.period,
      rewardKind: rule.rewardKind,
      archivedAt: rule.archivedAt,
      // Arxivlangan qoida shu kungacha ishlaydi (davr oxiri).
      archiveEndsOn: this.archiveEnd(rule),
      createdAt: rule.createdAt,
    };
  }

  private versionView(v: IncentiveRuleVersion) {
    return {
      id: v.id,
      effectiveFrom: String(v.effectiveFrom).slice(0, 10),
      active: v.active,
      tiers: normalizeTiers(v.tiers),
      minMeasure: clampMeasure(v.minMeasure),
      rewardMode: v.rewardMode,
      createdAt: v.createdAt,
    };
  }

  private async notifyRuleChange(
    rule: IncentiveRule,
    version: IncentiveRuleVersion,
    actor: AuthUser,
    kind: 'created' | 'changed' | 'paused' | 'resumed' | 'cancelled',
  ) {
    const companyId = rule.companyId;
    const ids = (
      await this.recipients.byActingRoles(
        companyId,
        rule.roles as UserRole[],
      )
    ).filter((id) => id !== actor.userId);
    if (!ids.length) return;
    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(companyId, actor.userId);
    const actorLabel = actorLabelUz(actorRole, actorName);
    const effectiveDay = String(version.effectiveFrom).slice(0, 10);
    const since = businessDateLabel(this.dayStart(effectiveDay));
    const tiers = normalizeTiers(version.tiers);
    const u = unitUz(rule.metric);
    const perUnit = rule.rewardKind === IncentiveRewardKind.PER_UNIT;
    const tiersUz = tiers
      .map((t) =>
        perUnit
          ? `${t.threshold} ${u} — har ${u} ga ${formatSom(t.reward)}`
          : `${t.threshold} ${u} — ${formatSom(t.reward)}`,
      )
      .join('; ');
    const msg = `incentive_rule_${kind}`;
    const title = {
      created: `Yangi rag‘bat: ${rule.name}`,
      changed: `${actorLabel} rag‘bat qoidasini o‘zgartirdi`,
      paused: `${actorLabel} rag‘batni to‘xtatdi`,
      resumed: `${actorLabel} rag‘batni qayta yoqdi`,
      cancelled: `${actorLabel} rag‘bat o‘zgarishini bekor qildi`,
    }[kind];
    const minUz =
      rule.scope === IncentiveScope.TEAM && clampMeasure(version.minMeasure) > 0
        ? `Har bir xodim kamida: ${clampMeasure(version.minMeasure)} ${u}`
        : '';
    const body = {
      created: [tiersUz, minUz, `Amal qiladi: ${since}`],
      changed: [rule.name, tiersUz, minUz, `Amal qiladi: ${since}`],
      paused: [rule.name, `To‘xtaydi: ${since}`],
      resumed: [rule.name, tiersUz, minUz, `Amal qiladi: ${since}`],
      cancelled: [rule.name, `${since} dagi o‘zgarish bo‘lmaydi`],
    }[kind]
      .filter(Boolean)
      .join(' · ');
    await this.notifications.deliver(
      companyId,
      ids.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.PAYMENT,
        type: msg,
        title,
        body,
        data: {
          msg,
          url: '/tasks',
          rule: rule.name,
          tiers,
          unit: INCENTIVE_METRICS[rule.metric].unit,
          rewardKind: rule.rewardKind,
          // Jamoa rejasida qat'iy summa — UMUMIY pul (bo'linadi): matn shuni aytsin.
          scope: rule.scope,
          effectiveDay,
          // Minimum — faqat jamoa rejasida (shaxsiy maqsadda shart yo'q).
          ...(rule.scope === IncentiveScope.TEAM &&
          clampMeasure(version.minMeasure) > 0
            ? { minimum: clampMeasure(version.minMeasure) }
            : {}),
          actorRole,
          actorName,
        },
      })),
      [],
      actor.userId,
    );
  }

  private dayStart(dayKey: string): Date {
    return businessDayEdge(String(dayKey).slice(0, 10), 'start') ?? new Date();
  }

  private async claim(
    companyId: string,
    reminderKey: string,
  ): Promise<boolean> {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }

  private async userNames(companyId: string, ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (!unique.length) return new Map<string, string>();
    const users = await this.userRepo.find({
      where: { companyId, id: In(unique) },
      select: ['id', 'fullName'],
    });
    return new Map(users.map((u) => [u.id, u.fullName]));
  }
}
