import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
import { CompaniesService } from '../companies/companies.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RoutedNotification } from '../notifications/notification.types';
import {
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
  ) {}

  // ===== Korxona tarafi =====

  /** Joriy korxona obunasi — banner va blok ekrani shu javobga tayanadi. */
  async getMyStatus() {
    const companyId = this.tenantService.requireCompanyId();
    const [snapshot, contacts, company] = await Promise.all([
      this.companyAccess.getSnapshot(companyId),
      this.companyAccess.getSupportContacts(),
      this.companyRepo.findOne({
        where: { id: companyId },
        select: ['id', 'subscriptionStatus', 'subscriptionStartedAt'],
      }),
    ]);

    return {
      ...snapshot,
      status: company?.subscriptionStatus ?? SubscriptionStatus.TRIAL,
      startedAt: company?.subscriptionStartedAt ?? null,
      contacts,
    };
  }

  /** Korxona rahbari o'z to'lovlari tarixini ko'radi (shaffoflik uchun). */
  listMyInvoices() {
    const companyId = this.tenantService.requireCompanyId();
    return this.listInvoices(companyId);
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
    actor: AuthUser,
    note: string,
    snapshot: Record<string, unknown>,
  ) {
    return this.domainAudit.record({
      entityType: DomainAuditEntityType.SUBSCRIPTION,
      entityId: companyId,
      action,
      actor,
      note,
      snapshot,
      // Super adminda tenant konteksti yo'q — yozuv maqsad korxonaga tegishli.
      companyId,
    });
  }
}
