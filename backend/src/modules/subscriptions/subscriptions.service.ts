import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, LessThan, Not, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  NotificationCategory,
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
  SubscriptionStatus,
  UserRole,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { TenantService } from '../../common/services/tenant.service';
import { addPeriod } from '../../common/subscription/subscription-period';
import {
  businessDateLabel,
  businessDayDiff,
  businessDayEndUtc,
} from '../../common/utils/business-time.util';
import { diffFields, hasChanges } from '../../common/utils/field-diff.util';
import { Company } from '../../entities/company.entity';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import {
  buildClickPaymentUrl,
  encodeClickTransParam,
  nextClickPrepareId,
} from '../click/click.util';
import { CompaniesService } from '../companies/companies.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RoutedNotification } from '../notifications/notification.types';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  ClickCheckoutDto,
  RenewSubscriptionDto,
  SubscriptionActionDto,
  UpdateSubscriptionDto,
  UpdateSubscriptionInvoiceDto,
} from './dto/subscription.dto';

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(SubscriptionInvoice)
    private readonly invoiceRepo: Repository<SubscriptionInvoice>,
    private readonly companyAccess: CompanyAccessService,
    private readonly domainAudit: DomainAuditService,
    private readonly tenantService: TenantService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly companiesService: CompaniesService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly config: ConfigService,
  ) {}

  // ===== Korxona tarafi =====

  /** Joriy korxona obunasi — banner va blok ekrani shu javobga tayanadi. */
  async getMyStatus() {
    const companyId = this.tenantService.requireCompanyId();
    const [snapshot, contacts, company, clickReady] = await Promise.all([
      this.companyAccess.getSnapshot(companyId),
      this.companyAccess.getSupportContacts(),
      this.companyRepo.findOne({
        where: { id: companyId },
        select: [
          'id',
          'subscriptionStatus',
          'subscriptionStartedAt',
          'monthlyFee',
        ],
      }),
      this.platformSettings.isClickCheckoutReady(),
    ]);

    const monthlyFee = company?.monthlyFee ? Number(company.monthlyFee) : 0;

    return {
      ...snapshot,
      status: company?.subscriptionStatus ?? SubscriptionStatus.TRIAL,
      startedAt: company?.subscriptionStartedAt ?? null,
      contacts,
      monthlyFee: monthlyFee > 0 ? monthlyFee.toFixed(2) : null,
      clickCheckoutAvailable: clickReady && monthlyFee > 0,
    };
  }

  /**
   * Korxona rahbari o'z to'lovlari tarixini ko'radi (shaffoflik uchun).
   *
   * Faqat **to‘langan** yozuvlar: Click «To‘lash» bosilganda PENDING
   * invoice ochiladi (webhook uchun), lekin bu hali to‘lov emas — uni
   * tarixda «Kutilmoqda» deb ko‘rsatish «men to‘ladimmi?» chalkashligini
   * berardi. Super admin kartasida hamma holat ko‘rinadi.
   */
  listMyInvoices() {
    const companyId = this.tenantService.requireCompanyId();
    return this.invoiceRepo.find({
      where: {
        companyId,
        status: SubscriptionInvoiceStatus.PAID,
      },
      order: { periodEnd: 'DESC' },
      take: 100,
    });
  }

  /**
   * Click checkout: PENDING invoice + my.click.uz havolasi.
   *
   * «To‘lash» bosib orqaga qaytganlar uchun HAR safar yangi qator ochilmasin —
   * ochiq PENDING qayta ishlatiladi (summa o‘zgarsa va Prepare hali
   * qulflanmagan bo‘lsa yangilanadi). Aks holda eski bekor + yangi ochiladi.
   */
  async createClickCheckout(dto: ClickCheckoutDto, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.requireCompany(companyId);

    if (company.subscriptionStatus === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException(
        'Shartnoma bekor qilingan — onlayn to‘lov ochilmaydi. Platforma bilan bog‘laning.',
      );
    }

    const clickReady = await this.platformSettings.isClickCheckoutReady();
    if (!clickReady) {
      throw new BadRequestException(
        'Click to‘lov hozircha yoqilmagan. Platforma bilan bog‘laning.',
      );
    }

    const monthlyFee = Number(company.monthlyFee ?? 0);
    if (!(monthlyFee > 0)) {
      throw new BadRequestException(
        'Oylik to‘lov belgilangan emas. Platforma bilan bog‘laning.',
      );
    }

    const months = dto.months ?? 1;
    const amount = monthlyFee * months;
    const amountStr = amount.toFixed(2);
    const now = new Date();
    const current = company.subscriptionExpiresAt;
    const periodStart =
      current && current.getTime() > now.getTime() ? current : now;
    const periodEnd = addPeriod(periodStart, 'month', months);
    const note = `Click · ${months} oy`;

    const pending = await this.invoiceRepo.find({
      where: {
        companyId,
        status: SubscriptionInvoiceStatus.PENDING,
        method: SubscriptionPaymentMethod.CLICK,
      },
      order: { createdAt: 'DESC' },
    });

    // Qayta ishlatish: bir xil summa YOKI Prepare hali yo‘q (summani yangilash mumkin).
    // Prepare qulflangan + boshqa summa → Click Complete summani tekshiradi, yangi qator kerak.
    const reusable = pending.find(
      (row) =>
        Number(row.amount) === amount || row.externalPrepareId == null,
    );

    let invoice: SubscriptionInvoice;
    let reused = false;

    if (reusable) {
      reused = true;
      for (const row of pending) {
        if (row.id === reusable.id) continue;
        if (this.isClickPrepared(row)) continue;
        row.status = SubscriptionInvoiceStatus.CANCELLED;
        row.note = [row.note, 'yangi urinish']
          .filter(Boolean)
          .join(' · ')
          .slice(0, 500);
        await this.invoiceRepo.save(row);
      }
      const keepPrepare =
        reusable.externalPrepareId != null &&
        Number(reusable.amount) === amount;
      reusable.periodStart = periodStart;
      reusable.periodEnd = periodEnd;
      reusable.amount = amountStr;
      reusable.note = note;
      reusable.createdById = actor.userId;
      if (!keepPrepare) {
        // Summa yangilandi yoki Prepare yo‘q — Click Complete eski izga tayanmasin.
        reusable.externalPrepareId = null;
        reusable.externalId = null;
      }
      invoice = await this.invoiceRepo.save(reusable);
    } else {
      for (const row of pending) {
        if (this.isClickPrepared(row)) continue;
        row.status = SubscriptionInvoiceStatus.CANCELLED;
        row.note = [row.note, 'yangi urinish']
          .filter(Boolean)
          .join(' · ')
          .slice(0, 500);
        await this.invoiceRepo.save(row);
      }
      invoice = await this.invoiceRepo.save(
        this.invoiceRepo.create({
          companyId,
          periodStart,
          periodEnd,
          amount: amountStr,
          method: SubscriptionPaymentMethod.CLICK,
          status: SubscriptionInvoiceStatus.PENDING,
          paidAt: null,
          note,
          createdById: actor.userId,
          externalProvider: 'click',
        }),
      );
    }

    const cfg = await this.platformSettings.getClickConfig();
    const frontendUrl =
      this.config.get<string>('FRONTEND_URL')?.trim().replace(/\/+$/, '') ||
      null;
    const returnUrl = frontendUrl
      ? `${frontendUrl}/settings?tab=subscription&paid=1`
      : null;

    const paymentUrl = buildClickPaymentUrl({
      serviceId: cfg.serviceId as string,
      merchantId: cfg.merchantId as string,
      amount: invoice.amount,
      merchantTransId: invoice.id,
      returnUrl,
    });

    if (!reused) {
      await this.audit(
        companyId,
        DomainAuditAction.CREATE,
        actor,
        'click_checkout',
        {
          invoiceId: invoice.id,
          amount: invoice.amount,
          months,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
        },
      );
    }

    return {
      invoiceId: invoice.id,
      amount: invoice.amount,
      months,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      paymentUrl,
    };
  }

  /**
   * Click bu qator ustida tranzaksiya BOSHLAGANMI.
   *
   * Shunday bo'lsa qator bekor qilinmaydi — na yangi «To‘lash» bosilganda,
   * na cron'da. Odam «To‘lash» ni bosib, Click oynasini ochiq qoldirib,
   * orqaga qaytib boshqa muddat tanlashi mumkin; keyin esa eski oynada
   * to'lovni yakunlaydi. Qator bekor qilingan bo'lsa Complete `-6` oladi va
   * Click allaqachon yechilgan pulni orqaga qaytaradi — mijoz uchun bu
   * «to'lov o'tmadi» bo'lib ko'rinadi. Ochiq qoldirilsa esa u aynan
   * to'lagan davr yoziladi.
   */
  private isClickPrepared(invoice: SubscriptionInvoice): boolean {
    return invoice.externalPrepareId != null;
  }

  /**
   * To‘lanmagan Click urinishlari — uzoq ochiq qolmasin.
   * «To‘lash» bosib qaytganlar PENDING qilib turardi; 24 soatdan keyin bekor.
   *
   * **Prepare qilingan qator BEKOR QILINMAYDI (MUHIM).** `external_prepare_id`
   * bor bo'lsa Click bu yozuv ustida tranzaksiya BOSHLAGAN, ya'ni mijozdan
   * pul olingan bo'lishi mumkin — faqat Complete callback'i yetib kelmagan
   * (bizning server tushgan, tarmoq uzilgan). Ilgari cron uni jimgina
   * CANCELLED qilar va yagona iz yo'qolardi: mijoz to'lagan, obuna
   * uzaymagan, tekshirish uchun esa hech narsa qolmagan. Endi bunday qator
   * PENDING bo'lib TURADI va super admin kartasida ko'rinadi — u Click
   * kabinetidagi tranzaksiya bilan solishtirib, qo'lda hal qiladi.
   */
  async expireStaleClickCheckouts(
    now = new Date(),
  ): Promise<{ cancelled: number; unresolved: number }> {
    const cutoff = new Date(
      now.getTime() - SubscriptionsService.CLICK_PENDING_TTL_MS,
    );
    const stale = await this.invoiceRepo.find({
      where: {
        status: SubscriptionInvoiceStatus.PENDING,
        method: SubscriptionPaymentMethod.CLICK,
        createdAt: LessThan(cutoff),
      },
    });

    let cancelled = 0;
    let unresolved = 0;
    for (const invoice of stale) {
      if (invoice.externalPrepareId != null) {
        unresolved += 1;
        await this.flagUnresolvedClickCheckout(invoice);
        continue;
      }
      await this.cancelClickPending(invoice.id, 'muddati o‘tdi');
      cancelled += 1;
    }
    return { cancelled, unresolved };
  }

  /**
   * Izohga bir MARTA belgi qo'yiladi — cron soatiga bir marta ishlaydi va
   * har safar qo'shilsa izoh 500 belgigacha shu matn bilan to'lardi.
   */
  private async flagUnresolvedClickCheckout(invoice: SubscriptionInvoice) {
    if (invoice.note?.includes(SubscriptionsService.CLICK_UNRESOLVED_NOTE)) {
      return;
    }
    invoice.note = [invoice.note, SubscriptionsService.CLICK_UNRESOLVED_NOTE]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 500);
    await this.invoiceRepo.save(invoice);
  }

  /**
   * Click tranzaksiyani boshlagan, lekin Complete kelmagan to‘lovlar.
   * Super admin ular bo‘yicha Click kabinetini solishtiradi.
   *
   * Javob ATAYLAB tor: bu tashxis ro'yxati, korxona qatorining o'zi emas.
   * Qidiruv uchun `clickTransId` — Click kabinetidagi tranzaksiya shu kalit
   * bilan topiladi.
   */
  async listUnresolvedClickCheckouts() {
    const rows = await this.invoiceRepo.find({
      where: {
        status: SubscriptionInvoiceStatus.PENDING,
        method: SubscriptionPaymentMethod.CLICK,
        externalPrepareId: Not(IsNull()),
      },
      relations: { company: true },
      order: { createdAt: 'ASC' },
      take: 200,
    });

    return rows.map((row) => ({
      invoiceId: row.id,
      companyId: row.companyId,
      companyName: row.company?.name ?? null,
      amount: row.amount,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      note: row.note,
      /** Click kabinetida `merchant_trans_id` AYNAN shu — UUID emas. */
      clickTransParam: encodeClickTransParam(row.id),
      /** Click kabinetida tranzaksiyani shu bo'yicha qidiriladi. */
      clickTransId: row.externalId,
      prepareId: row.externalPrepareId,
      preparedAgo: row.createdAt,
    }));
  }

  /** Click PENDING ning maksimal yoshi (to‘lanmasa bekor). */
  static readonly CLICK_PENDING_TTL_MS = 24 * 60 * 60 * 1000;

  /** Yakunlanmagan Click tranzaksiyasining izohdagi belgisi. */
  static readonly CLICK_UNRESOLVED_NOTE =
    'Click tranzaksiyasi yakunlanmagan — tekshirish kerak';

  /** Webhook: PENDING Click invoice (merchant_trans_id = invoice.id). */
  findClickPendingInvoice(invoiceId: string) {
    return this.invoiceRepo.findOne({
      where: {
        id: invoiceId,
        status: SubscriptionInvoiceStatus.PENDING,
        method: SubscriptionPaymentMethod.CLICK,
      },
    });
  }

  /** Webhook: har qanday Click invoice (idempotent complete uchun). */
  findClickInvoice(invoiceId: string) {
    return this.invoiceRepo.findOne({
      where: {
        id: invoiceId,
        method: SubscriptionPaymentMethod.CLICK,
      },
    });
  }

  /**
   * Prepare: prepare_id yoziladi, click_trans_id saqlanadi.
   *
   * Qator QULFLANADI: Click bir xil Prepare'ni qayta urishi mumkin va ikki
   * so'rov bir vaqtda «prepare_id yo'q» deb ko'rsa, ikkita har xil id
   * yozilardi — keyin Complete'dagi solishtirish tasodifan yiqilardi.
   */
  async markClickPrepared(
    invoiceId: string,
    clickTransId: string,
  ): Promise<string> {
    return this.invoiceRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(SubscriptionInvoice);
      const invoice = await repo.findOne({
        where: { id: invoiceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) {
        throw new NotFoundException("To'lov yozuvi topilmadi");
      }
      // Takror prepare — eski prepare_id qaytariladi.
      if (invoice.externalPrepareId) {
        if (!invoice.externalId) {
          invoice.externalId = clickTransId;
          await repo.save(invoice);
        }
        return String(invoice.externalPrepareId);
      }
      invoice.externalProvider = 'click';
      invoice.externalId = clickTransId;
      invoice.externalPrepareId = nextClickPrepareId();
      await repo.save(invoice);
      return String(invoice.externalPrepareId);
    });
  }

  /** Complete da Click error < 0 — PENDING bekor. */
  async cancelClickPending(invoiceId: string, reason: string) {
    const invoice = await this.invoiceRepo.findOne({ where: { id: invoiceId } });
    if (!invoice || invoice.status !== SubscriptionInvoiceStatus.PENDING) {
      return;
    }
    invoice.status = SubscriptionInvoiceStatus.CANCELLED;
    invoice.note = [invoice.note, reason].filter(Boolean).join(' · ').slice(0, 500);
    await this.invoiceRepo.save(invoice);
  }

  /**
   * Complete muvaffaqiyat: invoice PAID + obuna muddati uzaytiriladi.
   * Davr to‘lov paytida qayta hisoblanadi (checkoutdan kechikish bo‘lsa ham).
   *
   * HAMMASI BITTA TRANZAKSIYADA va qator QULFLANIB bajariladi. Ilgari
   * `status === PAID` tekshiruvi qulfsiz o'qishga tayanardi va ikki yo'l
   * bilan buzilardi:
   *  • Click javobni kutmay qayta uradi — ikkala so'rov ham PENDING ko'radi
   *    va muddat IKKI marta uzayadi;
   *  • `companyRepo.save` o'tib `invoiceRepo.save` yiqilsa, obuna uzaygan-u
   *    invoice PENDING qolardi — keyingi urinish yana uzaytirardi.
   * Endi ikkinchi so'rov birinchisining commitini kutadi va PAID ni ko'radi.
   *
   * Korxona qatori ham qulflanadi: bitta korxonaning ikki invoice'i bir
   * vaqtda to'lansa, ikkalasi ham bir xil eski muddatni o'qib, biri
   * ikkinchisining kunlarini yozib yuborardi.
   */
  async confirmClickPayment(invoiceId: string, clickTransId: string) {
    const outcome = await this.invoiceRepo.manager.transaction(
      async (manager) => {
        const invoiceRepo = manager.getRepository(SubscriptionInvoice);
        const companyRepo = manager.getRepository(Company);

        const invoice = await invoiceRepo.findOne({
          where: { id: invoiceId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!invoice) {
          throw new NotFoundException("To'lov yozuvi topilmadi");
        }
        if (invoice.status === SubscriptionInvoiceStatus.PAID) {
          return { invoice, applied: false, periodEnd: invoice.periodEnd };
        }
        if (invoice.status !== SubscriptionInvoiceStatus.PENDING) {
          throw new BadRequestException('Invoice pending emas');
        }

        const company = await companyRepo.findOne({
          where: { id: invoice.companyId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!company) {
          throw new NotFoundException('Korxona topilmadi');
        }

        const now = new Date();
        const durationMs =
          invoice.periodEnd.getTime() - invoice.periodStart.getTime();
        const current = company.subscriptionExpiresAt;
        const periodStart =
          current && current.getTime() > now.getTime() ? current : now;
        const periodEnd = new Date(periodStart.getTime() + durationMs);

        const before = this.auditSnapshot(company);

        company.subscriptionExpiresAt = periodEnd;
        company.subscriptionStatus = SubscriptionStatus.ACTIVE;
        company.subscriptionStartedAt = company.subscriptionStartedAt ?? now;
        company.isActive = true;
        company.suspendedAt = null;
        company.isUnlimited = false;

        invoice.status = SubscriptionInvoiceStatus.PAID;
        invoice.paidAt = now;
        invoice.periodStart = periodStart;
        invoice.periodEnd = periodEnd;
        invoice.externalProvider = 'click';
        invoice.externalId = clickTransId;
        invoice.method = SubscriptionPaymentMethod.CLICK;

        await companyRepo.save(company);
        await invoiceRepo.save(invoice);

        // Aktyor — to'lovni boshlagan rahbar. Topilmasa NULL: ilgari bu yerda
        // `company.id` turardi va u `domain_audit_logs.actor_id` (users ga FK)
        // ni buzardi. `record()` xatoni yutadi, ya'ni to'lov DALILI
        // jimgina yo'qolardi.
        const systemActor: AuthUser | null = invoice.createdById
          ? {
              userId: invoice.createdById,
              sub: invoice.createdById,
              role: UserRole.COMPANY_ADMIN,
              companyId: invoice.companyId,
              fullName: 'Click',
            }
          : null;

        const after = this.auditSnapshot(company);
        await this.audit(
          invoice.companyId,
          DomainAuditAction.UPDATE,
          systemActor,
          'click_paid',
          {
            before,
            after,
            changes: diffFields(before, after),
            invoiceId: invoice.id,
            amount: invoice.amount,
            clickTransId,
            periodStart: periodStart.toISOString(),
            periodEnd: periodEnd.toISOString(),
          },
          manager,
        );

        return { invoice, applied: true, periodEnd };
      },
    );

    // Keshni tozalash va xabar — COMMIT dan KEYIN. Tranzaksiya ichida
    // qilinsa, rollbackda «obuna uzaytirildi» degan yolg'on xabar ketardi.
    if (!outcome.applied) {
      return outcome.invoice;
    }

    this.companyAccess.invalidate(outcome.invoice.companyId);

    await this.notifyAdmins(
      outcome.invoice.companyId,
      'subscription_renewed',
      'Obuna uzaytirildi',
      `Yangi tugash sanasi: ${businessDateLabel(outcome.periodEnd)}. Click orqali to‘lov qabul qilindi.`,
    );

    return outcome.invoice;
  }

  // ===== Super admin tarafi =====

  /** Korxona kartasi uchun: obuna holati + maydonlar + to'lovlar tarixi. */
  async getCompanySubscription(companyId: string) {
    const company = await this.requireCompany(companyId);
    const [snapshot, invoices, paidThroughAt, primaryAdminMap] =
      await Promise.all([
        this.companyAccess.getSnapshot(companyId),
        this.listInvoices(companyId),
        company.subscriptionExpiresAt ??
          this.latestPaidPeriodEnd(companyId),
        this.companiesService.findPrimaryAdmins([companyId]),
      ]);
    const primaryAdmin = primaryAdminMap.get(companyId) ?? null;

    return {
      companyId: company.id,
      companyName: company.name,
      // Tahrirlash oynasi shu maydonlardan to'ldiriladi.
      phone: company.phone,
      customerPhone: company.customerPhone,
      address: company.address,
      createdAt: company.createdAt,
      primaryAdmin,
      status: company.subscriptionStatus,
      isActive: company.isActive,
      startedAt: company.subscriptionStartedAt,
      expiresAt: company.subscriptionExpiresAt,
      paidThroughAt,
      isUnlimited: company.isUnlimited,
      suspendedAt: company.suspendedAt,
      graceDays: company.graceDays,
      monthlyFee: company.monthlyFee,
      billingNote: company.billingNote,
      snapshot,
      invoices,
      totalPaid: invoices
        .filter((i) => i.status === SubscriptionInvoiceStatus.PAID)
        .reduce((sum, i) => sum + Number(i.amount), 0),
    };
  }

  /**
   * Obunani uzaytirish va to'lovni qayd etish.
   *
   * Yangi muddat **mavjud muddat ustiga** qo'shiladi (agar u hali tugamagan
   * bo'lsa) — muddatidan oldin to'lagan korxonaning qolgan kunlari yonib
   * ketmasligi kerak.
   */
  async renew(companyId: string, dto: RenewSubscriptionDto, actor: AuthUser) {
    const company = await this.requireCompany(companyId);

    if (!dto.count && !dto.expiresAt) {
      throw new BadRequestException(
        "Uzaytirish muddati ko'rsatilmadi: davr yoki tugash sanasini tanlang",
      );
    }

    const now = new Date();
    const paidAt = this.resolvePaidAt(dto.paidAt, now);
    const current = company.subscriptionExpiresAt;
    // Muddati tugamagan bo'lsa — ustiga qo'shamiz, tugagan bo'lsa — bugundan.
    // Cheksiz rejimda ham saqlangan sana ustiga qo'shiladi (u yo'qolmagan).
    const periodStart =
      current && current.getTime() > now.getTime() ? current : now;

    const periodEnd = dto.expiresAt
      ? businessDayEndUtc(new Date(dto.expiresAt))
      : addPeriod(periodStart, dto.unit ?? 'month', dto.count as number);

    if (periodEnd.getTime() <= now.getTime()) {
      throw new BadRequestException(
        "Tugash sanasi o'tmishda bo'lishi mumkin emas",
      );
    }

    const before = this.auditSnapshot(company);

    company.subscriptionExpiresAt = periodEnd;
    company.subscriptionStatus = SubscriptionStatus.ACTIVE;
    company.subscriptionStartedAt = company.subscriptionStartedAt ?? now;
    // Uzaytirish — tiklash ham: to'xtatilgan korxona to'lasa ishlashi kerak.
    company.isActive = true;
    company.suspendedAt = null;
    // Davr uchun to'lov qilindi = endi korxonada aniq muddat bor. Cheksizlik
    // kerak bo'lsa u alohida tugma bilan yoqiladi — shunda «uzaytirdim, lekin
    // hech narsa o'zgarmadi» degan chalkashlik bo'lmaydi.
    company.isUnlimited = false;

    // Oylik narxni oxirgi to'lovdan eslab qolamiz — keyingi uzaytirishda summa
    // o'zi to'ladi. Faqat oylik davrda: kunlik to'lovni oyga aylantirish
    // taxmin bo'lardi.
    if (
      (dto.unit ?? 'month') === 'month' &&
      dto.count &&
      dto.count > 0 &&
      dto.amount > 0
    ) {
      company.monthlyFee = (dto.amount / dto.count).toFixed(2);
    }

    await this.companyRepo.save(company);

    const invoice = await this.invoiceRepo.save(
      this.invoiceRepo.create({
        companyId,
        periodStart,
        periodEnd,
        amount: dto.amount.toFixed(2),
        method: dto.method ?? SubscriptionPaymentMethod.CASH,
        status: SubscriptionInvoiceStatus.PAID,
        paidAt,
        note: dto.note?.trim() || null,
        createdById: actor.userId,
      }),
    );

    this.companyAccess.invalidate(companyId);

    await this.audit(companyId, DomainAuditAction.UPDATE, actor, 'renew', {
      before,
      after: this.auditSnapshot(company),
      changes: diffFields(before, this.auditSnapshot(company)),
      amount: invoice.amount,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    });

    await this.notifyAdmins(
      companyId,
      'subscription_renewed',
      'Obuna uzaytirildi',
      `Yangi tugash sanasi: ${businessDateLabel(periodEnd)}. To'lov qabul qilindi.`,
    );

    return this.getCompanySubscription(companyId);
  }

  /** Muddat/cheksizlik/muhlat/oylik to'lov kabi maydonlarni qo'lda o'zgartirish. */
  async updateSubscription(
    companyId: string,
    dto: UpdateSubscriptionDto,
    actor: AuthUser,
  ) {
    const company = await this.requireCompany(companyId);
    const before = this.auditSnapshot(company);

    if (dto.unlimited === true) {
      // Sanaga TEGILMAYDI: cheksizlik bekor qilinsa korxona to'lov qilingan
      // sanasiga qaytishi kerak.
      //
      // Holatga ham tegilmaydi: to'xtatilgan korxonani cheksiz qilish uni
      // avtomatik tiklamaydi — bular ikki alohida qaror. Aks holda
      // `suspended_at` osilib qolib, keyingi tiklashda soxta kredit berardi.
      company.isUnlimited = true;
    } else if (dto.unlimited === false) {
      company.isUnlimited = false;

      // Sana saqlanmagan bo'lsa (eski yozuv) — to'lovlar jurnalidan tiklaymiz.
      // Korxona pulini to'lagan, muddati hali tugamagan bo'lishi mumkin;
      // undan qaytadan to'lov so'rash noto'g'ri bo'lardi.
      if (!company.subscriptionExpiresAt && dto.expiresAt === undefined) {
        const paidThrough = await this.latestPaidPeriodEnd(companyId);
        if (!paidThrough) {
          throw new BadRequestException(
            "Bu korxonada saqlangan muddat ham, to'lov tarixi ham yo'q — tugash sanasini ko'rsating",
          );
        }
        company.subscriptionExpiresAt = paidThrough;
      }
    }

    if (dto.expiresAt !== undefined) {
      company.subscriptionExpiresAt = businessDayEndUtc(
        new Date(dto.expiresAt),
      );
      company.isUnlimited = false;
    }

    if (dto.graceDays !== undefined) {
      company.graceDays = dto.graceDays;
    }
    if (dto.monthlyFee !== undefined) {
      company.monthlyFee =
        dto.monthlyFee === null ? null : Number(dto.monthlyFee).toFixed(2);
    }
    if (dto.billingNote !== undefined) {
      company.billingNote = dto.billingNote.trim() || null;
    }

    await this.companyRepo.save(company);
    this.companyAccess.invalidate(companyId);

    const after = this.auditSnapshot(company);
    const changes = diffFields(before, after);
    if (hasChanges(changes)) {
      await this.audit(companyId, DomainAuditAction.UPDATE, actor, 'update', {
        before,
        after,
        changes,
      });
    }

    return this.getCompanySubscription(companyId);
  }

  /**
   * Vaqtincha to'xtatish — ma'lumot qoladi, yozuv yopiladi va **muddat soati
   * muzlaydi**: to'xtab turgan kunlar tiklashda qaytariladi.
   */
  suspend(companyId: string, dto: SubscriptionActionDto, actor: AuthUser) {
    return this.changeStatus(
      companyId,
      SubscriptionStatus.SUSPENDED,
      dto,
      actor,
      'suspend',
    );
  }

  /** To'xtatilgan obunani tiklash — muzlatilgan vaqt muddatga qaytariladi. */
  resume(companyId: string, dto: SubscriptionActionDto, actor: AuthUser) {
    return this.changeStatus(
      companyId,
      SubscriptionStatus.ACTIVE,
      dto,
      actor,
      'resume',
    );
  }

  /** Shartnomani bekor qilish — to'liq yopiladi. */
  cancel(companyId: string, dto: SubscriptionActionDto, actor: AuthUser) {
    return this.changeStatus(
      companyId,
      SubscriptionStatus.CANCELLED,
      dto,
      actor,
      'cancel',
    );
  }

  /**
   * To'lov yozuvini tuzatish (summa, usul, sana, izoh).
   *
   * Davr tahrirlanmaydi: u obuna muddati bilan bog'langan va uni bu yerdan
   * o'zgartirish jurnal bilan muddatni bir-biriga zid qilib qo'yardi.
   * Davr xato bo'lsa — yozuvni bekor qilib, qaytadan kiritish kerak.
   */
  async updateInvoice(
    companyId: string,
    invoiceId: string,
    dto: UpdateSubscriptionInvoiceDto,
    actor: AuthUser,
  ) {
    const invoice = await this.requireInvoice(companyId, invoiceId);

    if (invoice.status === SubscriptionInvoiceStatus.CANCELLED) {
      throw new BadRequestException(
        "Bekor qilingan yozuvni tahrirlab bo'lmaydi",
      );
    }

    const before = this.invoiceAuditSnapshot(invoice);

    if (dto.amount !== undefined) invoice.amount = dto.amount.toFixed(2);
    if (dto.method !== undefined) invoice.method = dto.method;
    if (dto.paidAt !== undefined) {
      invoice.paidAt = this.resolvePaidAt(dto.paidAt, new Date());
    }
    if (dto.note !== undefined) invoice.note = dto.note.trim() || null;

    await this.invoiceRepo.save(invoice);

    const after = this.invoiceAuditSnapshot(invoice);
    await this.audit(companyId, DomainAuditAction.UPDATE, actor, 'invoice_update', {
      before,
      after,
      changes: diffFields(before, after),
      invoiceId,
    });

    return this.getCompanySubscription(companyId);
  }

  /**
   * Adashib kiritilgan to'lovni bekor qilish.
   *
   * Yozuv O'CHIRILMAYDI — jurnal nizoda dalil bo'ladi, shuning uchun
   * `cancelled` holatiga o'tadi va ko'rinib turadi.
   *
   * Faqat OXIRGI to'lovni bekor qilish mumkin: muddat ketma-ket qo'shilib
   * borgani uchun o'rtadagi yozuvni olib tashlash muddatni qayerga
   * qaytarishni noaniq qilib qo'yadi. Eskiroq yozuv kerak bo'lsa —
   * yangilaridan boshlab bekor qilinadi.
   */
  async cancelInvoice(
    companyId: string,
    invoiceId: string,
    dto: SubscriptionActionDto,
    actor: AuthUser,
  ) {
    const invoice = await this.requireInvoice(companyId, invoiceId);

    if (invoice.status === SubscriptionInvoiceStatus.CANCELLED) {
      throw new BadRequestException('Bu yozuv allaqachon bekor qilingan');
    }

    const lastPaid = await this.latestPaidInvoice(companyId);
    if (lastPaid && lastPaid.id !== invoice.id) {
      throw new BadRequestException(
        "Faqat oxirgi to'lovni bekor qilish mumkin. Avval undan keyingi yozuvlarni bekor qiling.",
      );
    }

    const company = await this.requireCompany(companyId);
    const before = this.auditSnapshot(company);
    const wasPaid = invoice.status === SubscriptionInvoiceStatus.PAID;

    invoice.status = SubscriptionInvoiceStatus.CANCELLED;
    await this.invoiceRepo.save(invoice);

    // Muddatdan shu yozuv QO'SHGAN vaqt ayiriladi.
    //
    // Ilgari sana aynan `periodEnd` ga teng bo'lgandagina qaytarilardi, lekin
    // to'lovdan keyin muddat boshqa sabablarga ko'ra ham suriladi (to'xtatib
    // turilgan kunlar qaytarilishi, qo'lda tuzatish). Shunda tenglik
    // buzilib, bekor qilingan to'lov korxonada tekinga qolib ketardi.
    // Endi davr uzunligi ayiriladi: qo'lda qo'shilgan vaqt saqlanadi,
    // to'lovniki esa qaytariladi. Muddat hech qachon uzaymaydi.
    const expiresAt = company.subscriptionExpiresAt;
    const paidMs =
      invoice.periodEnd.getTime() - invoice.periodStart.getTime();
    const rolledBack = Boolean(
      expiresAt && expiresAt.getTime() > invoice.periodStart.getTime(),
    );
    if (rolledBack && expiresAt) {
      const target = expiresAt.getTime() - paidMs;
      company.subscriptionExpiresAt =
        target <= invoice.periodStart.getTime()
          ? // To'lovdan oldingi holat — aynan o'sha nuqtaga qaytadi.
            invoice.periodStart
          : // Ustiga qo'lda vaqt qo'shilgan ekan: u saqlanadi, natija esa
            // kun oxiriga tekislanadi (muddat har doim kun oxirida turadi).
            new Date(
              Math.min(
                expiresAt.getTime(),
                businessDayEndUtc(new Date(target)).getTime(),
              ),
            );
      await this.companyRepo.save(company);
      this.companyAccess.invalidate(companyId);
    }

    await this.audit(companyId, DomainAuditAction.UPDATE, actor, 'invoice_cancel', {
      before,
      after: this.auditSnapshot(company),
      changes: diffFields(before, this.auditSnapshot(company)),
      invoiceId,
      amount: invoice.amount,
      rolledBack,
      reason: dto.reason?.trim() || null,
    });

    // To‘langan yozuv bekor qilinsa rahbar bilishi shart — aks holda
    // «Obuna uzaytirildi» xabari qolib, bekor haqida jim qolardi.
    if (wasPaid) {
      const amountLabel = `${Number(invoice.amount).toLocaleString('uz-UZ')} so‘m`;
      const expiry = company.subscriptionExpiresAt;
      const bodyParts = [
        `${amountLabel} to‘lov bekor qilindi.`,
        expiry
          ? `Yangi tugash sanasi: ${businessDateLabel(expiry)}.`
          : 'Obuna muddati qaytarildi.',
        dto.reason?.trim() ? `Sabab: ${dto.reason.trim()}` : null,
      ].filter(Boolean);
      await this.notifyAdmins(
        companyId,
        'subscription_payment_cancelled',
        'Obuna to‘lovi bekor qilindi',
        bodyParts.join(' '),
      );
    }

    return this.getCompanySubscription(companyId);
  }

  // ===== Ichki =====

  /**
   * To'lov sanasi kelajakda bo'lishi mumkin emas — «2030-yilda to'langan»
   * yozuv kassa hisobotini ham, muddat hisobini ham chalg'itadi.
   * Kun aniqligida tekshiriladi: bugungi sana kiritilsa qabul qilinadi.
   */
  private resolvePaidAt(value: string | undefined, now: Date): Date {
    if (!value) return now;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException("To'lov sanasi noto'g'ri");
    }
    if (businessDayDiff(now, parsed) > 0) {
      throw new BadRequestException(
        "To'lov sanasi kelajakda bo'lishi mumkin emas",
      );
    }
    return parsed;
  }

  private async requireInvoice(
    companyId: string,
    invoiceId: string,
  ): Promise<SubscriptionInvoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id: invoiceId, companyId },
    });
    if (!invoice) {
      throw new NotFoundException("To'lov yozuvi topilmadi");
    }
    return invoice;
  }

  private invoiceAuditSnapshot(
    invoice: SubscriptionInvoice,
  ): Record<string, unknown> {
    return {
      amount: invoice.amount,
      method: invoice.method,
      paidAt: invoice.paidAt,
      note: invoice.note,
      status: invoice.status,
    };
  }

  private async changeStatus(
    companyId: string,
    status: SubscriptionStatus,
    dto: SubscriptionActionDto,
    actor: AuthUser,
    note: string,
  ) {
    const company = await this.requireCompany(companyId);
    const before = this.auditSnapshot(company);

    const now = new Date();
    // Kredit faqat to'xtatilgan holatdan tiklanganda beriladi — aks holda
    // eskirib qolgan `suspended_at` qayta-qayta vaqt qo'shib yuborardi.
    const wasSuspended =
      company.subscriptionStatus === SubscriptionStatus.SUSPENDED;
    // To'xtatilgan ham, bekor qilingan ham — yopiq holat. Tiklanganda
    // ikkalasida ham korxona rahbariga xabar boradi.
    const wasBlocked =
      wasSuspended ||
      company.subscriptionStatus === SubscriptionStatus.CANCELLED;
    company.subscriptionStatus = status;

    if (status === SubscriptionStatus.SUSPENDED) {
      // Soatni to'xtatamiz — takror to'xtatishda birinchi payt saqlanadi.
      company.suspendedAt = company.suspendedAt ?? now;
    }

    if (status === SubscriptionStatus.ACTIVE) {
      // Tiklashda «kill switch» ham qaytariladi, aks holda tiklash ishlamaydi.
      company.isActive = true;

      // To'xtab turgan vaqtni muddatga qaytaramiz: korxona pulini to'lagan
      // kunlarni to'xtatib turilgani uchun yo'qotmasligi kerak.
      // Cheksiz rejimda hisoblanadigan soat yo'q, shuning uchun tegilmaydi.
      //
      // Hisob KUN bilan yuritiladi, millisekund bilan emas: obuna muddati
      // har doim biznes kunining oxirida turadi va «necha kun qoldi» ham
      // kalendar kunda sanaladi. Millisekund qo'shilsa sana kun chegarasidan
      // sirg'alib chiqib ketardi — bir necha soniyalik to'xtatish ham bir
      // kun sovg'a qilar, muddat esa 23:59 dan 00:00 ga o'tib ketardi.
      const suspendedAt = company.suspendedAt;
      const expiresAt = company.subscriptionExpiresAt;
      if (
        wasSuspended &&
        !company.isUnlimited &&
        suspendedAt &&
        expiresAt &&
        expiresAt.getTime() > suspendedAt.getTime()
      ) {
        const frozenDays = Math.max(0, businessDayDiff(suspendedAt, now));
        company.subscriptionExpiresAt = businessDayEndUtc(
          new Date(expiresAt.getTime() + frozenDays * 24 * 60 * 60 * 1000),
        );
      }
      company.suspendedAt = null;
    }

    await this.companyRepo.save(company);
    this.companyAccess.invalidate(companyId);

    const after = this.auditSnapshot(company);
    await this.audit(companyId, DomainAuditAction.UPDATE, actor, note, {
      before,
      after,
      changes: diffFields(before, after),
      reason: dto.reason?.trim() || null,
    });

    // Korxona rahbari nima bo'lganini bilishi shart: bloklangan ekranda
    // sabab ko'rinmasa, u platformaga qo'ng'iroq qilib vaqt yo'qotadi.
    if (status === SubscriptionStatus.SUSPENDED) {
      await this.notifyAdmins(
        companyId,
        'subscription_suspended',
        "Obuna to'xtatildi",
        dto.reason?.trim() ||
          "Tizim faqat ko'rish rejimida. Tiklash uchun platforma bilan bog'laning.",
      );
    }

    if (status === SubscriptionStatus.CANCELLED) {
      await this.notifyAdmins(
        companyId,
        'subscription_cancelled',
        'Obuna bekor qilindi',
        dto.reason?.trim() ||
          "Shartnoma bekor qilindi — tizimga kirish yopildi. Savollar bo'lsa platforma bilan bog'laning.",
      );
    }

    if (status === SubscriptionStatus.ACTIVE && wasBlocked) {
      await this.notifyAdmins(
        companyId,
        'subscription_resumed',
        'Obuna tiklandi',
        wasSuspended
          ? "Tizim to'liq ishlayapti. To'xtab turgan kunlar muddatga qaytarildi."
          : "Tizim to'liq ishlayapti.",
      );
    }

    return this.getCompanySubscription(companyId);
  }

  /**
   * Korxona rahbariga xabar. Telegram nusxasi `deliver` ichida avtomatik
   * ketadi (`topicForType` → `subscription` mavzusi), shuning uchun bu yerda
   * faqat ichki bildirishnoma tuziladi.
   */
  private async notifyAdmins(
    companyId: string,
    type: string,
    title: string,
    body: string,
  ): Promise<void> {
    const admins = await this.recipients.byRole(
      companyId,
      UserRole.COMPANY_ADMIN,
    );
    if (admins.length === 0) return;

    const inApp: RoutedNotification[] = admins.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type,
      title,
      body,
      data: { url: '/settings', tab: 'subscription' },
    }));

    await this.notifications.deliver(companyId, inApp, []);
  }

  /**
   * To'lovlar jurnalidagi eng oxirgi to'langan davr oxiri.
   *
   * `subscription_expires_at` — qulaylik uchun saqlangan qiymat, jurnal esa
   * haqiqiy manba. Ustun biror sababdan bo'sh qolsa (eski yozuvlar, qo'lda
   * o'zgartirish) «qayergacha to'langan» degan savolga shu javob beradi.
   */
  private latestPaidInvoice(
    companyId: string,
  ): Promise<SubscriptionInvoice | null> {
    return this.invoiceRepo.findOne({
      where: { companyId, status: SubscriptionInvoiceStatus.PAID },
      order: { periodEnd: 'DESC' },
    });
  }

  private async latestPaidPeriodEnd(companyId: string): Promise<Date | null> {
    const invoice = await this.latestPaidInvoice(companyId);
    return invoice?.periodEnd ?? null;
  }

  private async requireCompany(companyId: string): Promise<Company> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }
    return company;
  }

  private listInvoices(companyId: string) {
    return this.invoiceRepo.find({
      where: { companyId },
      order: { periodEnd: 'DESC' },
      take: 100,
    });
  }

  private auditSnapshot(company: Company): Record<string, unknown> {
    return {
      subscriptionStatus: company.subscriptionStatus,
      subscriptionExpiresAt: company.subscriptionExpiresAt,
      isUnlimited: company.isUnlimited,
      suspendedAt: company.suspendedAt,
      graceDays: company.graceDays,
      monthlyFee: company.monthlyFee,
      billingNote: company.billingNote,
      isActive: company.isActive,
    };
  }

  private audit(
    companyId: string,
    action: DomainAuditAction,
    actor: AuthUser | null,
    note: string,
    snapshot: Record<string, unknown>,
    manager?: EntityManager,
  ) {
    return this.domainAudit.record(
      {
        entityType: DomainAuditEntityType.SUBSCRIPTION,
        entityId: companyId,
        action,
        actor,
        note,
        snapshot,
        // Super adminda tenant konteksti yo'q — yozuv maqsad korxonaga tegishli.
        companyId,
      },
      manager,
    );
  }
}
