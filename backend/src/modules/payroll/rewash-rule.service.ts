import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  NotificationCategory,
  UserRole,
  WorkLogStatus,
} from '../../common/enums';
import { formatSom } from '../../common/utils/money.util';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { actorLabelUz } from '../notifications/notification-actor';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import {
  businessDateLabel,
  businessMonthStartUtc,
} from '../../common/utils/business-time.util';
import {
  PayrollSettings,
  RewashPenaltyMode,
} from '../../entities/payroll-settings.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { RewashRuleVersion } from '../../entities/rewash-rule-version.entity';
import {
  DEFAULT_REWASH_FREE_QUOTA,
  DEFAULT_REWASH_MODE,
  DEFAULT_REWASH_WINDOW,
  effectiveRewashMode,
  rewashRuleSentenceUz,
} from './rewash-penalty.rules';

/** Hisobda ishlatiladigan qoida — versiyaning sof shakli. */
export interface ResolvedRewashRule {
  versionId: string | null;
  effectiveFrom: Date;
  enabled: boolean;
  mode: RewashPenaltyMode;
  amount: number;
  freeQuota: number;
  /** «Limit + jarima» oynasi — xodimning oxirgi N ta ishi. */
  windowSize: number;
  internalWasherPercent: number;
  clientWasherPercent: number;
}

export interface RewashRuleInput {
  enabled: boolean;
  mode: RewashPenaltyMode;
  amount: number;
  freeQuota: number;
  windowSize: number;
  internalWasherPercent: number;
  clientWasherPercent: number;
}

const EPOCH = new Date(0);

export function toResolvedRule(v: RewashRuleVersion): ResolvedRewashRule {
  return {
    versionId: v.id,
    effectiveFrom: v.effectiveFrom,
    enabled: v.enabled,
    // Eski rejimlar («foiz», «bir martalik») amaldagisiga o'qiladi.
    mode: effectiveRewashMode(v.mode),
    amount: Number(v.amount) || 0,
    freeQuota: Math.max(0, v.freeQuota ?? 0),
    windowSize: Math.max(1, v.windowSize ?? DEFAULT_REWASH_WINDOW),
    internalWasherPercent: Number(v.internalWasherPercent),
    clientWasherPercent: Number(v.clientWasherPercent),
  };
}

/** Versiyalar ichidan `at` paytida amal qilgani (ro'yxat effectiveFrom ASC). */
export function ruleAtFrom(
  versions: ResolvedRewashRule[],
  at: Date,
): ResolvedRewashRule {
  let found: ResolvedRewashRule | null = null;
  for (const v of versions) {
    if (v.effectiveFrom.getTime() <= at.getTime()) found = v;
    else break;
  }
  return found ?? defaultRule();
}

export function defaultRule(): ResolvedRewashRule {
  return {
    versionId: null,
    effectiveFrom: EPOCH,
    enabled: false,
    mode: DEFAULT_REWASH_MODE,
    amount: 0,
    freeQuota: DEFAULT_REWASH_FREE_QUOTA,
    windowSize: DEFAULT_REWASH_WINDOW,
    internalWasherPercent: 100,
    clientWasherPercent: 60,
  };
}

/**
 * Limit sanog'i qaysi paytdan: qoida (versiya) kuchga kirgan payt. Yangi
 * qoida — yangi sanoq: undan oldingi qaytishlar boshqa shart bilan
 * baholangan (yoki umuman baholanmagan — jarima o'chiq edi), ular yangi
 * limitni yeb qo'ymasin. Oyna esa ish bo'yicha (`windowSize`).
 */
export function rewashCountFrom(rule: ResolvedRewashRule): Date {
  return rule.effectiveFrom;
}

/** Keyingi biznes oyining boshi (Toshkent 1-kun 00:00) UTC'da. */
export function nextMonthStart(now: Date): Date {
  const start = businessMonthStartUtc(now);
  // Oyning o'rtasidan keyingi oyga sakrab, uning boshini olamiz.
  return businessMonthStartUtc(new Date(start.getTime() + 40 * 24 * 3600 * 1000));
}

const sameRule = (a: RewashRuleInput, b: ResolvedRewashRule) =>
  a.enabled === b.enabled &&
  a.mode === b.mode &&
  Math.abs(a.amount - b.amount) < 0.005 &&
  a.freeQuota === b.freeQuota &&
  a.windowSize === b.windowSize &&
  Math.abs(a.internalWasherPercent - b.internalWasherPercent) < 0.0005 &&
  Math.abs(a.clientWasherPercent - b.clientWasherPercent) < 0.0005;

/**
 * Qachondan kuchga kiradi — BITTA joyda (UI ham shu qoidani aytadi):
 * - o'chirish — DARHOL (xodim foydasiga, kutishga sabab yo'q);
 * - o'chiq holatdan yoqish — DARHOL, sanoq shu paytdan boshlanadi
 *   (oldin hech qanday qoida ishlamagan, oy boshidagilar sanalmaydi);
 * - joriy qoida bo'yicha HALI BIRORTA QAYTISH bo'lmagan — DARHOL: qoida
 *   hali hech kimga qo'llanmagan, ya'ni oy o'rtasida o'zgarsa ham
 *   chalkashadigan narsa yo'q. Yangi korxona birinchi kunlari sozlamani
 *   bemalol tuzatadi (5-oktabrda yoqib, 7-sida summani o'zgartirsa
 *   1-noyabrni kutmaydi);
 * - aks holda — KEYINGI OY BOSHIDAN: bir oy — bitta qoida, xodim oy
 *   boshida bilgan qoida oy o'rtasida o'zgarmaydi.
 */
/**
 * O'zgarish xodim FOYDASIGAMI — hech kimga zarar yo'q: summa kamaydi va/yoki
 * bepul limit oshdi yoki oyna kichraydi, usul va ulushlar o'sha.
 * Ulush o'zgarishi «foydali» emas: bir tomonning yuki kamaysa, ikkinchisiniki
 * oshadi. Usul o'zgarishining ta'sirini oldindan aytib bo'lmaydi.
 */
export function isRewashChangeFavourable(
  current: ResolvedRewashRule,
  next: RewashRuleInput,
): boolean {
  if (!current.enabled || !next.enabled || current.mode !== next.mode) return false;
  if (Math.abs(current.internalWasherPercent - next.internalWasherPercent) >= 0.0005) return false;
  if (Math.abs(current.clientWasherPercent - next.clientWasherPercent) >= 0.0005) return false;
  if (next.amount > current.amount + 0.004) return false;
  // «Har biriga» rejimida limit ishlatilmaydi — uning qiymati ta'sir qilmaydi.
  // Limit: bepul son kamaysa YOKI oyna kattalashsa og'irroq (katta oynada
  // ko'proq qaytish to'planadi).
  if (next.mode !== RewashPenaltyMode.PER_RETURN) {
    if (next.freeQuota < current.freeQuota) return false;
    if (next.windowSize > current.windowSize) return false;
  }
  return true;
}

export type RewashEffectiveReason =
  | 'off'
  | 'enable'
  | 'fresh'
  | 'favourable'
  | 'scheduled';

/**
 * Qachondan kuchga kiradi — BITTA joyda (UI ham shu qoidani aytadi):
 * - o'chirish — DARHOL (xodim foydasiga);
 * - o'chiq holatdan yoqish — DARHOL, sanoq shu paytdan (oldin hech qanday
 *   qoida ishlamagan);
 * - joriy qoida bo'yicha HALI BIRORTA QAYTISH bo'lmagan — DARHOL: qoida hech
 *   kimga qo'llanmagan (yangi korxona birinchi kunlari bemalol sozlaydi);
 * - xodim FOYDASIGA o'zgarish (summa kamaydi, limit oshdi) — DARHOL:
 *   oy oxirigacha kutish faqat ortiqcha jazo bo'lardi;
 * - qolgani (summa oshdi, limit kamaydi, usul yoki ulush o'zgardi) —
 *   KEYINGI OY BOSHIDAN: xodim oy boshida bilmagan og'irroq shart bilan
 *   jazolanmasin. Bir nechta narsa birga o'zgarib, bittasi zararli bo'lsa —
 *   hammasi keyingi oydan (qoidaning yarmi bu oy, yarmi keyingi oy emas).
 */
export function rewashEffectiveFrom(
  current: ResolvedRewashRule,
  next: RewashRuleInput,
  now: Date,
  locked = true,
): { from: Date; immediate: boolean; reason: RewashEffectiveReason } {
  if (!next.enabled) return { from: now, immediate: true, reason: 'off' };
  if (!current.enabled) return { from: now, immediate: true, reason: 'enable' };
  if (!locked) return { from: now, immediate: true, reason: 'fresh' };
  if (isRewashChangeFavourable(current, next)) {
    return { from: now, immediate: true, reason: 'favourable' };
  }
  return { from: nextMonthStart(now), immediate: false, reason: 'scheduled' };
}

@Injectable()
export class RewashRuleService {
  constructor(
    @InjectRepository(RewashRuleVersion)
    private readonly versionRepo: Repository<RewashRuleVersion>,
    @InjectRepository(PayrollSettings)
    private readonly settingsRepo: Repository<PayrollSettings>,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    private readonly domainAudit: DomainAuditService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /**
   * Qoida o'zgarganini jarima tushishi mumkin bo'lgan HAR BIR xodim bilsin —
   * kuchga kirishidan OLDIN (keyingi oydan bo'lsa ham hozir xabar qilinadi):
   * «bir oy — bitta qoida» ning ma'nosi xodim yangi shartni oy boshidayoq
   * bilishida. Rahbar o'zi kiritgan o'zgarish haqida xabar olmaydi.
   */
  private async notifyStaff(
    companyId: string,
    rule: ResolvedRewashRule,
    effective: { from: Date; immediate: boolean } | null,
    actor: AuthUser,
    kind: 'changed' | 'cancelled',
  ): Promise<void> {
    const ids = (
      await this.recipients.byRoles(companyId, [
        UserRole.WASHER,
        UserRole.PACKAGER,
        UserRole.ON_SITE_WASHER,
        UserRole.MANAGER,
      ])
    ).filter((id) => id !== actor.userId);
    if (!ids.length) return;
    const { name: actorName, role: actorRole } = await this.recipients.actorById(
      companyId,
      actor.userId,
    );
    const actorLabel = actorLabelUz(actorRole, actorName);
    const sentence = rewashRuleSentenceUz(rule);
    const msg = kind === 'cancelled' ? 'rewash_rule_cancelled' : 'rewash_rule_changed';
    const since = effective?.immediate ? 'hozirdan' : effective ? businessDateLabel(effective.from) : null;
    const title =
      kind === 'cancelled'
        ? `${actorLabel} qayta yuvish qoidasidagi o'zgarishni bekor qildi`
        : `${actorLabel} qayta yuvish qoidasini o'zgartirdi`;
    const body = [
      kind === 'cancelled' ? `Amaldagi qoida o'z kuchida: ${sentence}` : sentence,
      rule.enabled ? `Jarima: ${formatSom(rule.amount)}` : null,
      since ? `Amal qiladi: ${since}` : null,
    ]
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
          url: '/my-account',
          rewashRule: {
            enabled: rule.enabled,
            mode: rule.mode,
            freeQuota: rule.freeQuota,
            windowSize: rule.windowSize,
            amount: rule.amount,
          },
          ...(effective
            ? effective.immediate
              ? { effectiveNow: true }
              : { effectiveAt: effective.from.toISOString() }
            : {}),
          actorRole,
          actorName,
        },
      })),
      [],
      actor.userId,
    );
  }

  /**
   * Qoida «qotganmi» — u kuchga kirgandan beri birorta gilam qaytganmi.
   * Qotmagan qoida darhol o'zgaradi (`rewashEffectiveFrom`).
   */
  async isLocked(companyId: string, rule: ResolvedRewashRule): Promise<boolean> {
    if (!rule.enabled) return false;
    return this.workLogRepo.exists({
      where: {
        companyId,
        status: WorkLogStatus.RETURNED,
        returnedAt: MoreThanOrEqual(rule.effectiveFrom),
      },
    });
  }

  /** Amaldagi va kelajakdagi (bekor qilinmagan) versiyalar, eskisidan. */
  async versions(companyId: string, manager?: EntityManager): Promise<ResolvedRewashRule[]> {
    const repo = manager ? manager.getRepository(RewashRuleVersion) : this.versionRepo;
    let rows = await repo.find({
      where: { companyId, cancelledAt: IsNull() },
      order: { effectiveFrom: 'ASC', createdAt: 'ASC' },
    });
    if (!rows.length) {
      // Migratsiyasiz (lokal `synchronize`) baza: hozirgi sozlama — boshlang'ich versiya.
      rows = [await this.baselineFromSettings(companyId, manager)];
    }
    return rows.map(toResolvedRule);
  }

  async ruleAt(companyId: string, at: Date, manager?: EntityManager): Promise<ResolvedRewashRule> {
    return ruleAtFrom(await this.versions(companyId, manager), at);
  }

  /** Joriy qoida, kelajakdagi (kutilayotgan) o'zgarish va tarix. */
  async state(companyId: string, now = new Date()) {
    const versions = await this.versions(companyId);
    const current = ruleAtFrom(versions, now);
    const pending = versions.find((v) => v.effectiveFrom > now) ?? null;
    const locked = await this.isLocked(companyId, current);
    const history = await this.versionRepo.find({
      where: { companyId },
      relations: ['createdBy'],
      order: { createdAt: 'DESC' },
      take: 12,
    });
    return {
      current,
      pending,
      /** Joriy qoida bo'yicha qaytish bo'lganmi — bo'lmasa o'zgarish darhol. */
      locked,
      history: history.map((v) => ({
        ...toResolvedRule(v),
        createdAt: v.createdAt,
        createdByName: v.createdBy?.fullName ?? null,
        cancelledAt: v.cancelledAt,
      })),
    };
  }

  /**
   * Yangi qoida. Kelajakdagi kutilayotgan o'zgarish bo'lsa u almashtiriladi
   * (bitta kutilayotgan o'zgarish). Joriy qoidaga teng bo'lsa — faqat
   * kutilayotgani bekor qilinadi («fikrimdan qaytdim»).
   */
  async save(companyId: string, input: RewashRuleInput, actor: AuthUser, now = new Date()) {
    // «100 ta ishda 100 tasi bepul» — jarima hech qachon tushmaydi, ya'ni
    // qoida yoqilgan-u, ishlamaydi. Rahbarga ochiq aytiladi.
    if (
      input.mode === RewashPenaltyMode.FREE_QUOTA &&
      Math.floor(input.freeQuota) >= Math.floor(input.windowSize)
    ) {
      throw new BadRequestException(
        "Bepul limit ishlar sonidan kichik bo'lishi kerak",
      );
    }
    const current = await this.ruleAt(companyId, now);
    await this.cancelFuture(companyId, now);

    if (sameRule(input, current)) {
      return { status: 'unchanged' as const, ...(await this.state(companyId, now)) };
    }

    const locked = await this.isLocked(companyId, current);
    const { from, immediate, reason } = rewashEffectiveFrom(current, input, now, locked);
    const saved = await this.versionRepo.save(
      this.versionRepo.create({
        companyId,
        effectiveFrom: from,
        enabled: input.enabled,
        mode: input.mode,
        amount: input.amount.toFixed(2),
        freeQuota: Math.max(0, Math.floor(input.freeQuota)),
        windowSize: Math.max(1, Math.floor(input.windowSize)),
        internalWasherPercent: input.internalWasherPercent.toFixed(3),
        clientWasherPercent: input.clientWasherPercent.toFixed(3),
        createdById: actor.userId,
      }),
    );
    if (immediate) await this.mirrorToSettings(companyId, toResolvedRule(saved));
    await this.notifyStaff(companyId, toResolvedRule(saved), { from, immediate }, actor, 'changed');
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.PAYROLL_SETTINGS,
      entityId: saved.id,
      action: DomainAuditAction.UPDATE,
      actor,
      note: immediate ? 'rewash_rule_now' : 'rewash_rule_scheduled',
      snapshot: { ...input, effectiveFrom: from.toISOString(), reason },
    });
    return { status: immediate ? ('applied' as const) : ('scheduled' as const), ...(await this.state(companyId, now)) };
  }

  async cancelPending(companyId: string, actor: AuthUser, now = new Date()) {
    const cancelled = await this.cancelFuture(companyId, now);
    if (cancelled) {
      await this.notifyStaff(companyId, await this.ruleAt(companyId, now), null, actor, 'cancelled');
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.PAYROLL_SETTINGS,
        entityId: companyId,
        action: DomainAuditAction.UPDATE,
        actor,
        note: 'rewash_rule_cancelled',
      });
    }
    return this.state(companyId, now);
  }

  private async cancelFuture(companyId: string, now: Date): Promise<number> {
    const res = await this.versionRepo.update(
      { companyId, cancelledAt: IsNull(), effectiveFrom: MoreThan(now) },
      { cancelledAt: now },
    );
    return res.affected ?? 0;
  }

  /**
   * `payroll_settings` dagi eski ustunlar — faqat ko'zgu (eski o'quvchilar
   * uchun). Hisob ularni o'qimaydi: manba — versiyalar.
   */
  private async mirrorToSettings(companyId: string, rule: ResolvedRewashRule) {
    await this.settingsRepo.update(
      { companyId },
      {
        rewashPenaltyEnabled: rule.enabled,
        rewashPenaltyMode: rule.mode,
        rewashPenaltyFixed: rule.amount.toFixed(2),
        rewashFreeQuota: rule.freeQuota,
        rewashSplitInternalWasherPercent: rule.internalWasherPercent.toFixed(3),
        rewashSplitClientWasherPercent: rule.clientWasherPercent.toFixed(3),
      },
    );
  }

  private async baselineFromSettings(companyId: string, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(RewashRuleVersion) : this.versionRepo;
    const settingsRepo = manager ? manager.getRepository(PayrollSettings) : this.settingsRepo;
    const s = await settingsRepo.findOne({ where: { companyId } });
    return repo.save(
      repo.create({
        companyId,
        effectiveFrom: EPOCH,
        enabled: s?.rewashPenaltyEnabled ?? false,
        mode: s ? effectiveRewashMode(s.rewashPenaltyMode) : DEFAULT_REWASH_MODE,
        amount: s?.rewashPenaltyFixed ?? '0',
        freeQuota: s?.rewashFreeQuota ?? DEFAULT_REWASH_FREE_QUOTA,
        windowSize: DEFAULT_REWASH_WINDOW,
        internalWasherPercent: s?.rewashSplitInternalWasherPercent ?? '100',
        clientWasherPercent: s?.rewashSplitClientWasherPercent ?? '60',
      }),
    );
  }
}
