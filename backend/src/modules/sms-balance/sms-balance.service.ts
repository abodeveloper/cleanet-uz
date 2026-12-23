import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, MoreThan, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  SubscriptionStatus,
} from '../../common/enums';
import {
  SMS_TOPUP_PAID_EVENT,
  type SmsTopupPaidEvent,
} from '../../common/events/sms-funds.event';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { Company } from '../../entities/company.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import { buildClickPaymentUrl, nextClickPrepareId } from '../click/click.util';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  canReserve,
  markupFor,
  money,
  SMS_TOPUP_BACK_PATH,
  type ServiceMonth,
  type SmsTopupBack,
  tashkentMonth,
  withMarkup,
  withServiceMonths,
  settleDelta,
  SMS_BALANCE_LOW,
  ledgerRows,
  smsBillingOf,
  topupBlock,
  type SmsBilling,
  type TopupBlock,
} from './sms-balance-rules';

/** Xizmat SMS'ining daftardagi kaliti — `sms_messages.id` bilan. */
export const serviceSmsRef = (smsId: string) => `sms:${smsId}`;

/** Tarixda ko'rinadigan harakatlar (oylik yig'indilardan tashqari). */
const HISTORY_MAX = 200;

/**
 * Har xizmat SMS'i — bitta qator: yuborilgan vaqti (band qilingan payt), sof
 * narxi va qaytarilgan-qaytarilmagani. Rahbar sahifasi ham, super admin
 * «SMS xizmati» ham shundan — ikkalasida bir son.
 */
export const SERVICE_SENDS_SQL = `
  SELECT company_id, ref,
         MIN(created_at) FILTER (WHERE kind = 'reserve') AS at,
         -SUM(amount) AS spent,
         bool_or(kind = 'release') AS released
    FROM sms_balance_entries
   WHERE ref LIKE 'sms:%'
   GROUP BY company_id, ref`;

const BLOCK_TEXT: Record<Exclude<TopupBlock, null>, string> = {
  disabled:
    'SMS balansini onlayn to‘ldirish hozircha yoqilmagan — Cleanet bilan bog‘laning.',
  cancelled: 'Shartnoma bekor qilingan — onlayn to‘lov ochilmaydi.',
  not_allowed: 'Bu korxonada SMS Cleanet tomonidan yoqilmagan.',
  too_small: 'Summa eng kam to‘ldirishdan kichik.',
  too_large: 'Summa juda katta — Cleanet bilan bog‘laning.',
};

/** Prepare qilinmagan Click urinishi shuncha vaqtdan keyin bekor. */
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;

/** Qo'lda to'ldirishda takror so'rovni tanish oynasi. */
const MANUAL_TWIN_MS = 30_000;

/**
 * Korxona SMS balansi: to'ldirish (Click — platformaning hisobi; qo'lda —
 * super admin), daftar va yuborish uchun band/yakun/qaytarish.
 * Korxona KASSASIGA yozilmaydi — bu Cleanet'ga to'lov (obuna kabi).
 * Iz — nazorat jurnali, `subscription` turi (platforma saqlash muddati).
 */
@Injectable()
export class SmsBalanceService {
  private readonly logger = new Logger(SmsBalanceService.name);

  constructor(
    @InjectRepository(SmsTopup)
    private readonly topups: Repository<SmsTopup>,
    @InjectRepository(SmsBalanceEntry)
    private readonly entries: Repository<SmsBalanceEntry>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly platform: PlatformSettingsService,
    private readonly audit: DomainAuditService,
    private readonly config: ConfigService,
    // Ixtiyoriy: int-testlar servisni qo'lda yig'adi (hodisasiz).
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** Pul tushgach — super adminga Eskiz hisobi yetadimi (`SmsAlertsService`). */
  private topupPaid(e: SmsTopupPaidEvent) {
    this.events?.emit(SMS_TOPUP_PAID_EVENT, e);
  }

  async balance(companyId: string, manager?: EntityManager): Promise<number> {
    const repo = manager
      ? manager.getRepository(SmsBalanceEntry)
      : this.entries;
    const row = await repo
      .createQueryBuilder('e')
      .select('COALESCE(SUM(e.amount), 0)', 'sum')
      .where('e.company_id = :companyId', { companyId })
      .getRawOne<{ sum: string }>();
    return money(row?.sum);
  }

  /**
   * Korxona o'z pulini kiritganmi (Click yoki super admin qo'lda — ikkalasi
   * ham `topup`). Sovg'a (`gift`) hisoblanmaydi: undan buyurtma SMS'i uchun
   * zaxira ushlanmaydi (`promoServiceKeep`).
   */
  async hasPaidIn(companyId: string): Promise<boolean> {
    return this.entries.exists({ where: { companyId, kind: 'topup' } });
  }

  /**
   * Bir martalik aksiya sovg'asi. Korxonaga umrida bir marta: (`kind`, `ref`)
   * unikal indeksi ikkinchi qatorni yozdirmaydi (parallel so'rovda ham).
   * Hozir yozilgan summa (0 — yozilmadi: o'chiq yoki avval berilgan).
   */
  async grantPromoGift(companyId: string): Promise<number> {
    const { promoGift } = await this.platform.getSmsBalanceConfig();
    const amount = Math.round(promoGift ?? 0);
    if (amount <= 0) return 0;
    const res = await this.entries
      .createQueryBuilder()
      .insert()
      .values({
        companyId,
        kind: 'gift',
        amount: amount.toFixed(2),
        ref: `promo-gift:${companyId}`,
        note: null,
        createdById: null,
      })
      .orIgnore()
      .execute();
    if (!(res.raw as unknown[] | undefined)?.length) return 0;
    this.logger.log(`Aksiya sovg'asi: company=${companyId} +${amount}`);
    return amount;
  }

  /** Korxonaning SMS hisobi rejimi va o'z ustamasi (super admin qo'yadi). */
  async billingOf(
    companyId: string,
  ): Promise<{ billing: SmsBilling; ownMarkupPct: number | null }> {
    const c = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'smsBilling', 'smsMarkupPct'],
    });
    return {
      billing: smsBillingOf(c?.smsBilling),
      ownMarkupPct: c?.smsMarkupPct ?? null,
    };
  }

  /**
   * Platforma sozlamasi + korxona: o'z ustamasi, bo'lmasa rejim bo'yicha
   * (`markupFor`). Aksiya va xizmat SMS'ining taxmini va yakuni SHUNDAN oladi.
   */
  async configFor(companyId: string) {
    const [cfg, own] = await Promise.all([
      this.platform.getSmsBalanceConfig(),
      this.billingOf(companyId),
    ]);
    return {
      ...cfg,
      billing: own.billing,
      ownMarkupPct: own.ownMarkupPct,
      markupPct: markupFor(own.billing, cfg.markupPct, own.ownMarkupPct),
    };
  }

  /**
   * Korxona sahifasi (`forAdmin` = false) va super admin kartasi uchun.
   * Rahbarga ustama foizi va Eskiz narxi KETMAYDI — faqat yakuniy, taxminiy
   * bir SMS narxi (egasi 2026-12-05: «ustama olyapmiz» deb aytilmaydi, narx
   * ochiq). Ekranda yashirish himoya emas, shuning uchun javobning o'zida.
   */
  async overview(companyId: string, forAdmin = false) {
    const [
      cfg,
      balance,
      history,
      clickReady,
      company,
      stuck,
      serviceMonths,
      promo,
      gift,
    ] = await Promise.all([
      this.configFor(companyId),
      this.balance(companyId),
      // Har xizmat SMS'i o'z qatorini yozadi (`sms:<id>`) — tarixda ular
      // to'ldirishlarni bir kunda ko'mib yuborardi; ular OYLIK qator bo'lib qo'shiladi.
      this.historyEntries(companyId),
      this.platform.isClickCheckoutReady(),
      this.companies.findOne({
        where: { id: companyId },
        select: ['id', 'smsAllowed', 'subscriptionStatus'],
      }),
      // Click to'lovni boshlagan (Prepare), lekin tasdiq (Complete) kelmagan —
      // mijozdan pul olingan bo'lishi mumkin; super admin Click kabinetida tekshiradi.
      this.topups
        .createQueryBuilder('t')
        .where('t.company_id = :companyId', { companyId })
        .andWhere(`t.status = 'pending'`)
        .andWhere('t.external_prepare_id IS NOT NULL')
        .orderBy('t.created_at', 'DESC')
        .take(20)
        .getMany(),
      this.serviceByMonth(companyId),
      this.promoThisMonth(companyId),
      this.giftTotal(companyId),
    ]);
    const month = tashkentMonth(new Date());
    const service = serviceMonths.find((m) => m.month === month);
    return {
      balance,
      billing: cfg.billing,
      /** Shu oy balansdan to'langan xizmat SMS'lari (sof). */
      serviceThisMonth: {
        count: service?.count ?? 0,
        spent: service?.spent ?? 0,
      },
      /** Shu oy boshlangan xabarnomalar: hisoblangan narx va hali ushlab turilgani. */
      promoThisMonth: promo,
      /**
       * Cleanet bergan sovg'a(lar) jami. Balansdan alohida hisoblanmaydi (owner
       * 2026-12-06: «balans bitta bo'laversin, boshida qancha berilganini bilsa
       * bo'ldi») — tarix 100 qator bilan qirqiladi, shuning uchun alohida.
       */
      gift,
      topupMin: cfg.topupMin,
      /** Balans shundan kam — sahifa «kam qoldi» deydi (bildirishnoma ham). */
      lowThreshold: SMS_BALANCE_LOW,
      /** Bir xizmat SMS qismi, taxminan (operatorga qarab farq qiladi). */
      serviceSmsPrice: withMarkup(cfg.servicePartPrice ?? 170, cfg.markupPct),
      /** Bir aksiya SMS qismi, taxminan. */
      promoSmsPrice: withMarkup(cfg.partPrice ?? 370, cfg.markupPct),
      ...(forAdmin
        ? { markupPct: cfg.markupPct, ownMarkupPct: cfg.ownMarkupPct }
        : {}),
      // Onlayn to'ldirish: platforma yoqqan VA Click sozlangan.
      topupAvailable:
        cfg.topupEnabled &&
        clickReady &&
        company?.smsAllowed !== false &&
        company?.subscriptionStatus !== SubscriptionStatus.CANCELLED,
      unconfirmed: stuck.map((t) => ({
        id: t.id,
        amount: money(t.amount),
        clickTransId: t.externalId,
        at: t.createdAt,
      })),
      // Tarix yig'indisi = balans (kesilmagan bo'lsa): ilgari buyurtma SMS'lari
      // tushib qolardi va to'ldirilgan pul qayerga ketgani ko'rinmasdi (2026-12-23).
      history: withServiceMonths(
        ledgerRows(
          history.entries.map((e) => ({
            id: e.id,
            kind: e.kind,
            amount: money(e.amount),
            ref: e.ref,
            note: e.note,
            at: e.createdAt,
          })),
        ),
        serviceMonths,
        history.truncated,
      ),
      /** Eskiroq harakatlar ham bor — ro'yxat oxirida aytiladi. */
      historyTruncated: history.truncated,
    };
  }

  /** Click orqali to'ldirish — PENDING qator va my.click.uz havolasi. */
  async createClickTopup(
    companyId: string,
    amount: number,
    actor: AuthUser,
    back: SmsTopupBack = 'account',
  ) {
    const [cfg, company, clickReady] = await Promise.all([
      this.platform.getSmsBalanceConfig(),
      this.companies.findOne({ where: { id: companyId } }),
      this.platform.isClickCheckoutReady(),
    ]);
    if (!company) throw new NotFoundException('Korxona topilmadi');
    const block = topupBlock({
      amount,
      config: { ...cfg, topupEnabled: cfg.topupEnabled && clickReady },
      smsAllowed: company.smsAllowed !== false,
      contractCancelled:
        company.subscriptionStatus === SubscriptionStatus.CANCELLED,
    });
    if (block)
      throw new BadRequestException({
        message: BLOCK_TEXT[block],
        code: `SMS_TOPUP_${block.toUpperCase()}`,
      });

    const amountStr = Math.round(amount).toFixed(2);
    // Prepare qilinmagan eski urinishlar bekor — har «To'lash» yangi qator.
    await this.topups
      .createQueryBuilder()
      .update(SmsTopup)
      .set({
        status: 'cancelled',
        note: () => `COALESCE(note || ', ', '') || 'yangi urinish'`,
      })
      .where('company_id = :companyId', { companyId })
      .andWhere(`status = 'pending'`)
      .andWhere(`method = 'click'`)
      .andWhere('external_prepare_id IS NULL')
      .execute();
    const topup = await this.topups.save(
      this.topups.create({
        companyId,
        amount: amountStr,
        status: 'pending',
        method: 'click',
        note: 'Click',
        createdById: actor.userId,
      }),
    );
    const click = await this.platform.getClickConfig();
    const front =
      this.config.get<string>('FRONTEND_URL')?.trim().replace(/\/+$/, '') ||
      null;
    const paymentUrl = buildClickPaymentUrl({
      serviceId: click.serviceId as string,
      merchantId: click.merchantId as string,
      amount: topup.amount,
      merchantTransId: topup.id,
      // Rahbar to'ldirishni boshlagan sahifaga qaytadi (egasi 2026-12-06:
      // «SMS xabarnoma» dan to'lagan odamni «To'lovlar» ga otib yubormaslik).
      returnUrl: front ? `${front}${SMS_TOPUP_BACK_PATH[back]}` : null,
    });
    await this.audit.record({
      companyId,
      entityType: DomainAuditEntityType.SUBSCRIPTION,
      entityId: companyId,
      action: DomainAuditAction.CREATE,
      actor,
      note: 'sms_topup_checkout',
      snapshot: { after: { topupId: topup.id, amount: topup.amount } },
    });
    return { topupId: topup.id, amount: money(topup.amount), paymentUrl };
  }

  // ── Click webhook (platforma hisobi) ─────────────────────────────

  findTopup(id: string) {
    return this.topups.findOne({ where: { id, method: 'click' } });
  }

  async markClickPrepared(id: string, clickTransId: string): Promise<string> {
    return this.topups.manager.transaction(async (m) => {
      const repo = m.getRepository(SmsTopup);
      const t = await repo.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!t) throw new NotFoundException('To‘ldirish topilmadi');
      if (t.externalPrepareId) return String(t.externalPrepareId);
      t.externalId = clickTransId;
      t.externalPrepareId = nextClickPrepareId();
      await repo.save(t);
      return t.externalPrepareId;
    });
  }

  async cancelClickPending(id: string, reason: string) {
    await this.topups
      .createQueryBuilder()
      .update(SmsTopup)
      .set({ status: 'cancelled', note: reason.slice(0, 300) })
      .where('id = :id', { id })
      .andWhere(`status = 'pending'`)
      .execute();
  }

  /**
   * Complete: to'ldirish PAID va balansga kirim — BITTA tranzaksiyada.
   * Holat atomar o'zgaradi (`status = 'pending'` sharti), kirim (`topup`,
   * id) unikal indeks bilan himoyalangan: Click qayta ursa ham kirim bitta.
   */
  async confirmClickTopup(id: string, clickTransId: string): Promise<void> {
    const paid = await this.topups.manager.transaction(async (m) => {
      const flipped = await m
        .createQueryBuilder()
        .update(SmsTopup)
        .set({
          status: 'paid',
          paidAt: () => 'now()',
          externalId: clickTransId,
        })
        .where('id = :id', { id })
        .andWhere(`status = 'pending'`)
        .execute();
      // `affected` — atomar o'zgarishning yagona belgisi (RETURNING shakli
      // TypeORM'da beqaror). 0 — allaqachon to'langan, takror Complete.
      if (!flipped.affected) return null;
      const row = await m
        .getRepository(SmsTopup)
        .findOneOrFail({ where: { id } });
      await this.credit(m, row.companyId, money(row.amount), row.id, 'Click');
      return row;
    });
    // Tranzaksiyadan keyin: takror Complete hodisa bermaydi.
    if (paid) {
      this.topupPaid({
        topupId: paid.id,
        companyId: paid.companyId,
        amount: money(paid.amount),
      });
    }
  }

  // ── Super admin ──────────────────────────────────────────────────

  /**
   * Qo'lda: musbat — to'lov (naqd/o'tkazma) bilan to'ldirish, manfiy —
   * tuzatish. Sabab majburiy; balans manfiyga tushirilmaydi.
   */
  async manualAdjust(
    companyId: string,
    amount: number,
    note: string,
    actor: AuthUser,
  ) {
    const reason = note.trim();
    if (reason.length < 3) throw new BadRequestException('Sababini yozing');
    const value = Math.round(amount);
    if (!value) throw new BadRequestException('Summa 0 bo‘lmasin');
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id'],
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    let topupId: string | null = null;
    const done = await this.entries.manager.transaction(async (m) => {
      await this.lock(m, companyId);
      // Tugma ikki marta bosilsa (2026-12-01: +5 000 ikki qator) — ikkinchi
      // so'rov qulfda kutib, birinchisining qatorini ko'radi va hech narsa
      // yozmaydi. Mijozdan so'rov kaliti olish rad etildi: eski brauzer
      // sahifasi kalitsiz yuboradi; shu admin, shu summa va shu sabab bilan
      // yarim daqiqa ichida ataylab ikkinchi qator kerak bo'lmaydi.
      const twin = await m.getRepository(SmsBalanceEntry).exists({
        where: {
          companyId,
          kind: In(['topup', 'adjust']),
          amount: value.toFixed(2),
          note: reason.slice(0, 300),
          createdById: actor.userId,
          createdAt: MoreThan(new Date(Date.now() - MANUAL_TWIN_MS)),
        },
      });
      if (twin) return false;
      if (value > 0) {
        const t = await m.getRepository(SmsTopup).save(
          m.getRepository(SmsTopup).create({
            companyId,
            amount: value.toFixed(2),
            status: 'paid',
            method: 'manual',
            paidAt: new Date(),
            note: reason.slice(0, 300),
            createdById: actor.userId,
          }),
        );
        await this.credit(m, companyId, value, t.id, reason, actor.userId);
        topupId = t.id;
      } else {
        const balance = await this.balance(companyId, m);
        if (balance + value < 0) {
          throw new BadRequestException('Balans manfiyga tushadi');
        }
        await m.getRepository(SmsBalanceEntry).insert({
          companyId,
          kind: 'adjust',
          amount: value.toFixed(2),
          ref: null,
          note: reason.slice(0, 300),
          createdById: actor.userId,
        });
      }
      return true;
    });
    if (!done) return this.overview(companyId, true);
    if (topupId) this.topupPaid({ topupId, companyId, amount: value });
    await this.audit.record({
      companyId,
      entityType: DomainAuditEntityType.SUBSCRIPTION,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      actor,
      note: value > 0 ? 'sms_topup_manual' : 'sms_balance_adjust',
      snapshot: { after: { amount: value, reason } },
    });
    return this.overview(companyId, true);
  }

  // ── Yuborish yo'li uchun ─────────────────────────────────────────

  /**
   * Yuborishdan OLDIN taxminiy summani band qiladi. Korxona bo'yicha qulf:
   * ikki parallel rassilka bir pulni ikki marta band qilmasin.
   * `false` — balans yetmaydi.
   */
  async reserve(
    companyId: string,
    ref: string,
    amount: number,
    note?: string,
    keep = 0,
  ): Promise<boolean> {
    const value = Math.round(amount);
    return this.entries.manager.transaction(async (m) => {
      await this.lock(m, companyId);
      const balance = await this.balance(companyId, m);
      if (!canReserve(balance, value, keep)) return false;
      await m.getRepository(SmsBalanceEntry).insert({
        companyId,
        kind: 'reserve',
        amount: (-value).toFixed(2),
        ref,
        note: note?.slice(0, 300) ?? null,
      });
      return true;
    });
  }

  /** Haqiqiy narx (ustama bilan) ma'lum bo'ldi — farq qaytadi yoki yechiladi. */
  async settle(companyId: string, ref: string, actualWithMarkup: number) {
    await this.entries.manager.transaction(async (m) => {
      await this.lock(m, companyId);
      const reserved = await m.getRepository(SmsBalanceEntry).findOne({
        where: { companyId, kind: 'reserve', ref },
      });
      if (!reserved)
        throw new NotFoundException('Band qilingan summa topilmadi');
      // Qaytarilgan (yuborilmagan) rassilka yakunlanmaydi — pul ikki marta qaytardi.
      const released = await m.getRepository(SmsBalanceEntry).count({
        where: { companyId, kind: 'release', ref },
      });
      if (released) return;
      const delta = settleDelta(-money(reserved.amount), actualWithMarkup);
      await m
        .getRepository(SmsBalanceEntry)
        .createQueryBuilder()
        .insert()
        .values({ companyId, kind: 'settle', amount: delta.toFixed(2), ref })
        .orIgnore()
        .execute();
    });
  }

  /** Yuborilmadi — band qilingan to'liq qaytadi (bir marta). */
  async release(companyId: string, ref: string) {
    await this.entries.manager.transaction(async (m) => {
      await this.lock(m, companyId);
      const repo = m.getRepository(SmsBalanceEntry);
      const reserved = await repo.findOne({
        where: { companyId, kind: 'reserve', ref },
      });
      if (!reserved) return;
      const settled = await repo.count({
        where: { companyId, kind: In(['settle', 'release']), ref },
      });
      if (settled) return;
      await repo
        .createQueryBuilder()
        .insert()
        .values({
          companyId,
          kind: 'release',
          amount: (-money(reserved.amount)).toFixed(2),
          ref,
        })
        .orIgnore()
        .execute();
    });
  }

  private async giftTotal(companyId: string) {
    const row = await this.entries
      .createQueryBuilder('e')
      .select('COALESCE(SUM(e.amount), 0)', 'sum')
      .where('e.company_id = :companyId', { companyId })
      .andWhere(`e.kind = 'gift'`)
      .getRawOne<{ sum: string }>();
    return money(row?.sum);
  }

  /**
   * Tarix qatorlari: harakatlar yangisidan, yuborishning yakuni (`settle`,
   * `release`) esa o'z band qilishi bilan BIRGA olinadi. Ilgari hammasi bitta
   * 100 talik chegarada edi — juftning bittasi kesilsa yuborish «ushlab
   * turilibdi» bo'lib qolar yoki umuman yo'qolardi.
   */
  private async historyEntries(companyId: string) {
    const rows = await this.entries
      .createQueryBuilder('e')
      .where('e.company_id = :companyId', { companyId })
      .andWhere(`(e.ref IS NULL OR e.ref NOT LIKE 'sms:%')`)
      .andWhere(`e.kind NOT IN ('settle', 'release')`)
      .orderBy('e.created_at', 'DESC')
      .take(HISTORY_MAX + 1)
      .getMany();
    const truncated = rows.length > HISTORY_MAX;
    const shown = rows.slice(0, HISTORY_MAX);
    const refs = shown
      .filter((e) => e.kind === 'reserve' && e.ref)
      .map((e) => e.ref as string);
    const ends = refs.length
      ? await this.entries.find({
          where: {
            companyId,
            kind: In(['settle', 'release']),
            ref: In(refs),
          },
        })
      : [];
    return { entries: [...shown, ...ends], truncated };
  }

  /**
   * Balansdan to'langan xizmat SMS'lari oyma-oy (Toshkent), yangisidan. SMS
   * YUBORILGAN oyiga yoziladi, narx farqi keyingi oyda qaytsa ham: ilgari oy
   * boshida «bu oy» manfiy chiqardi (−55 so'm). Yuborilmagani sanalmaydi.
   */
  private async serviceByMonth(companyId: string): Promise<ServiceMonth[]> {
    const rows = (await this.entries.query(
      `SELECT to_char(s.at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS month,
              COUNT(*) FILTER (WHERE NOT s.released)::int AS n,
              COALESCE(SUM(s.spent), 0) AS spent,
              MAX(s.at) AS last_at
         FROM (${SERVICE_SENDS_SQL}) s
        WHERE s.company_id = $1
        GROUP BY 1 ORDER BY 1 DESC`,
      [companyId],
    )) as { month: string; n: number; spent: string; last_at: Date }[];
    return rows.map((r) => ({
      month: r.month,
      count: r.n,
      spent: money(r.spent),
      at: r.last_at,
    }));
  }

  /**
   * Shu oy (Toshkent) boshlangan xabarnomalar — «SMS xabarnoma» sahifasidagi
   * «Sarflandi · ushlab turilibdi» bilan BIR XIL qoida (jo'natma `started_at`,
   * yakuniy `cost`; narxi hali aniqlanmaganining `reserved`i). Ledger'dan
   * yig'ilmaydi: ikki sahifa ikki xil summa ko'rsatib qolardi.
   */
  private async promoThisMonth(companyId: string) {
    const [row] = (await this.entries.query(
      `SELECT COALESCE(SUM(cost), 0) AS spent,
              COALESCE(SUM(reserved) FILTER (
                WHERE cost IS NULL AND status IN ('sending', 'sent')), 0) AS held
         FROM promo_sms_campaigns
        WHERE company_id = $1
          AND started_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent'`,
      [companyId],
    )) as { spent: string; held: string }[];
    return { spent: money(row?.spent), held: money(row?.held) };
  }

  /** Prepare qilinmagan, 24 soatdan eski Click urinishlari bekor. */
  async expireStale(now = new Date()) {
    const cutoff = new Date(now.getTime() - PENDING_TTL_MS);
    await this.topups
      .createQueryBuilder()
      .update(SmsTopup)
      .set({ status: 'cancelled' })
      .where(`status = 'pending'`)
      .andWhere(`method = 'click'`)
      .andWhere('external_prepare_id IS NULL')
      .andWhere('created_at < :cutoff', { cutoff })
      .execute();
  }

  private async credit(
    m: EntityManager,
    companyId: string,
    amount: number,
    topupId: string,
    note: string,
    by: string | null = null,
  ) {
    await m
      .getRepository(SmsBalanceEntry)
      .createQueryBuilder()
      .insert()
      .values({
        companyId,
        kind: 'topup',
        amount: amount.toFixed(2),
        ref: topupId,
        note: note.slice(0, 300),
        createdById: by,
      })
      .orIgnore()
      .execute();
    this.logger.log(`SMS balansi to‘ldirildi: company=${companyId} +${amount}`);
  }

  private async lock(m: EntityManager, companyId: string) {
    await m.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
      `sms-balance:${companyId}`,
    ]);
  }
}
