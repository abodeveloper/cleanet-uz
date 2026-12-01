import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { PromoSmsCampaign } from '../../entities/promo-sms-campaign.entity';
import { PromoSmsTemplate } from '../../entities/promo-sms-template.entity';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { estimatePromoCost } from '../sms-balance/sms-balance-rules';
import { smsCompanyName, smsSenderName } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import { eskizTemplateState, matchEskizTemplate } from '../sms/eskiz-sms.util';
import {
  sanitizePromoAudience,
  type PromoAudience,
} from './promo-sms-audience';
import {
  checkPromoSmsText,
  PROMO_SMS_RULES_VERSION,
  promoSmsSendTime,
  promoSmsRecipientSql,
  PROMO_SMS_TEXT_MAX,
} from './promo-sms-rules';
import { PromoSmsSenderService } from './promo-sms-sender.service';

/**
 * SMS xabarnoma — uch qism (rahbar bilan kelishilgan, 2026-11-29):
 *  1) MATNLAR — matn bir marta Eskiz moderatsiyasidan o'tadi va qayta-qayta
 *     ishlatiladi (`promo_sms_templates`);
 *  2) TARQATMA — tasdiqlangan matn + kimga + qachon, ochilishi bilan rejada;
 *  3) NATIJA — yuborilgan tarqatma faqat o'qiladi.
 * Xizmat SMS yo'liga (`customer-sms.ts` shablonlari, `CustomerSmsService.claim`,
 * `SmsChannel`) TEGMAYDI — guard tekshiradi.
 */
/** «+998935221776» — SMS'da qisqa va bir xil; noto'g'ri raqam — `null`. */
function smsPlainPhone(phone: string | null | undefined): string | null {
  const d = (phone ?? '').replace(/\D/g, '');
  return /^998\d{9}$/.test(d) ? `+${d}` : null;
}

/** Eskiz ro'yxatida topilmagan matn shuncha vaqtdan keyin «topilmadi» bo'ladi. */
const MISSING_AFTER_MS = 15 * 60_000;
/** `moderation_raw` belgisi: matn Eskiz kabinetidan o'chirilgan. */
const MISSING_RAW = 'missing';
/** Sahifa ochilganda Eskiz bilan solishtirish oralig'i (korxona bo'yicha). */
const SYNC_ON_OPEN_MS = 60_000;

/** Ro'yxatda ko'rsatiladigan eng ko'p odam — undan ko'pi «yana N kishi». */
export const PROMO_AUDIENCE_PEOPLE_MAX = 500;

@Injectable()
export class PromoSmsService {
  private readonly logger = new Logger(PromoSmsService.name);
  private readonly syncedAt = new Map<string, number>();

  constructor(
    @InjectRepository(PromoSmsCampaign)
    private readonly campaigns: Repository<PromoSmsCampaign>,
    @InjectRepository(PromoSmsTemplate)
    private readonly templates: Repository<PromoSmsTemplate>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly db: DataSource,
    private readonly eskiz: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
    private readonly balance: SmsBalanceService,
    private readonly sender: PromoSmsSenderService,
  ) {}

  /** Moderatsiyaga yuborish Eskiz kabinetiga YOZADI — faqat production (yoki aniq ruxsat). */
  private submitAllowed(): boolean {
    return (
      process.env.NODE_ENV === 'production' || process.env.PROMO_SMS_DEV === '1'
    );
  }

  /** Bo'lim holati: SMS yoqilganmi, balans, rozilar soni. */
  async overview(companyId: string) {
    const [policy, balance, consented, cfg, company] = await Promise.all([
      this.customerSms.policy(companyId),
      this.balance.balance(companyId),
      // Karta «Rozi mijozlar» — haqiqiy rozilar. `countRecipients` emas: u 30
      // kunlik chegaraga yetganlarni ham chiqaradi va son tarqatmadan keyin
      // «kamayib» qolardi. Aniq oluvchilar soni — yangi tarqatma formasida.
      this.countConsented(companyId),
      this.balance.configFor(companyId),
      this.company(companyId),
    ]);
    return {
      /** SMS boshidagi nom — forma jonli ko'rinishi uchun. */
      senderName: smsCompanyName(smsSenderName(company)),
      /** Mijozlar uchun telefon — namuna matnlarga qo'yiladi. */
      phone: smsPlainPhone(company.customerPhone),
      available: !policy.off,
      off: policy.off,
      balance,
      consented,
      submitAllowed: this.submitAllowed(),
      textMax: PROMO_SMS_TEXT_MAX,
      partPrice: cfg.partPrice,
      markupPct: cfg.markupPct,
      /** Qoidalar shu tahrirda qabul qilinganmi (aks holda jo'natma ochilmaydi). */
      rulesAccepted: company.promoSmsRulesVersion === PROMO_SMS_RULES_VERSION,
      rulesAcceptedAt:
        company.promoSmsRulesVersion === PROMO_SMS_RULES_VERSION ? company.promoSmsRulesAcceptedAt : null,
      rulesAcceptedByName: await this.userName(
        company.promoSmsRulesVersion === PROMO_SMS_RULES_VERSION ? company.promoSmsRulesAcceptedBy : null,
      ),
      rulesVersion: PROMO_SMS_RULES_VERSION,
    };
  }

  /**
   * Rahbar qoidalarni o'qib qabul qildi — kim, qachon, qaysi tahrir. Reklama
   * mazmuni uchun korxona javob beradi (O'RQ-776, 49-modda); bu iz shuni
   * tasdiqlaydi. Rejected: har jo'natmada qayta so'rash — rahbar o'qimay bosadi.
   */
  async acceptRules(companyId: string, userId: string) {
    await this.companies.update(
      { id: companyId },
      {
        promoSmsRulesAcceptedAt: new Date(),
        promoSmsRulesAcceptedBy: userId,
        promoSmsRulesVersion: PROMO_SMS_RULES_VERSION,
      },
    );
    return this.overview(companyId);
  }

  private async userName(id: string | null): Promise<string | null> {
    if (!id) return null;
    const [u] = (await this.db.query(`SELECT full_name FROM users WHERE id = $1`, [id])) as {
      full_name: string | null;
    }[];
    return u?.full_name ?? null;
  }

  private async countConsented(companyId: string): Promise<number> {
    const [row] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c WHERE c.company_id = $1 AND ${promoSmsRecipientSql('c')}`,
      [companyId],
    )) as { n: string }[];
    return Number(row?.n ?? 0);
  }

  // ── Matnlar ────────────────────────────────────────────────────────

  async listTemplates(companyId: string) {
    // Sahifa ochilganda Eskiz bilan solishtirish (korxonaga daqiqada bir) —
    // Eskiz kabinetidagi o'zgarish 10 daqiqalik cron'ni kutmasin.
    const last = this.syncedAt.get(companyId) ?? 0;
    if (Date.now() - last > SYNC_ON_OPEN_MS) {
      this.syncedAt.set(companyId, Date.now());
      await this.refreshModeration(companyId).catch((err) =>
        this.logger.warn(`Eskiz matnlarini solishtirish: ${String(err)}`),
      );
    }
    const [rows, company] = await Promise.all([
      this.templates.find({
        where: { companyId },
        order: { createdAt: 'DESC' },
        take: 100,
      }),
      this.company(companyId),
    ]);
    const used = rows.length
      ? ((await this.db.query(
          `SELECT template_id, COUNT(*)::int AS n FROM promo_sms_campaigns
            WHERE template_id = ANY($1) AND status IN ('scheduled','sending','sent') GROUP BY template_id`,
          [rows.map((r) => r.id)],
        )) as { template_id: string; n: number }[])
      : [];
    const usedOf = new Map(used.map((u) => [u.template_id, u.n]));
    return rows.map((t) =>
      this.templateView(t, company, usedOf.get(t.id) ?? 0),
    );
  }

  /** Yangi matn: yozilgan zahoti moderatsiyaga (ishchi serverda). */
  async createTemplate(
    companyId: string,
    userId: string,
    text: string,
    comment?: string | null,
  ) {
    const company = await this.company(companyId);
    const check = this.check(company, text);
    const cleanComment = this.cleanComment(comment);
    // Avval Eskiz, keyin baza: Eskiz rad etsa qator saqlanmaydi — rahbar
    // qayta bosganda ikkinchi nusxa paydo bo'lmaydi.
    const submitted = await this.submitToEskiz(check.full!, cleanComment);
    const t = this.templates.create({
      companyId,
      createdById: userId,
      text: this.clean(text)!,
      comment: cleanComment,
      ...(submitted ? this.submittedFields(check.full!) : {}),
    });
    await this.templates.save(t);
    return this.templateView(t, company, 0);
  }

  /** Matnni o'zgartirish — faqat rad etilgan yoki hali yuborilmagan; yana moderatsiyaga. */
  async updateTemplate(
    companyId: string,
    id: string,
    text: string,
    comment?: string | null,
  ) {
    const t = await this.findTemplate(companyId, id);
    if (t.moderation === 'moderation' || t.moderation === 'approved') {
      throw new BadRequestException({
        message:
          'Moderatsiyadagi yoki tasdiqlangan matnni o‘zgartirib bo‘lmaydi — yangi matn yozing',
        code: 'PROMO_SMS_TEMPLATE_LOCKED',
      });
    }
    const company = await this.company(companyId);
    const check = this.check(company, text);
    const nextComment =
      comment !== undefined ? this.cleanComment(comment) : t.comment;
    // Eskiz rad etsa eski matn o'zgarmay qoladi (yaratishdagi kabi).
    const submitted = await this.submitToEskiz(check.full!, nextComment);
    t.text = this.clean(text)!;
    t.comment = nextComment;
    Object.assign(
      t,
      submitted
        ? this.submittedFields(check.full!)
        : {
            full: null,
            moderation: null,
            moderationRaw: null,
            submittedAt: null,
          },
    );
    await this.templates.save(t);
    return this.templateView(t, company, 0);
  }

  /** Qayta moderatsiyaga (SMS nomi o'zgarib eskirgan yoki lokalda yuborilmagan matn). */
  async resubmitTemplate(companyId: string, id: string) {
    const t = await this.findTemplate(companyId, id);
    const company = await this.company(companyId);
    const check = this.check(company, t.text);
    if (t.moderation === 'moderation' && t.full === check.full)
      return this.templateView(t, company, 0);
    if (t.moderation === 'approved' && t.full === check.full)
      return this.templateView(t, company, 0);
    if (!this.submitAllowed()) {
      throw new BadRequestException({
        message:
          'Lokal muhitda moderatsiyaga yuborilmaydi (Eskiz kabinetiga yozadi)',
        code: 'PROMO_SMS_LOCAL',
      });
    }
    await this.submitToEskiz(check.full!, t.comment);
    Object.assign(t, this.submittedFields(check.full!));
    await this.templates.save(t);
    return this.templateView(t, company, 0);
  }

  /** O'chirish — tarqatmalar o'z nusxasini saqlaydi, natija yo'qolmaydi. */
  async removeTemplate(companyId: string, id: string) {
    const t = await this.findTemplate(companyId, id);
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE promo_sms_campaigns SET template_id = NULL WHERE template_id = $1`,
        [t.id],
      );
      await m.delete(PromoSmsTemplate, { id: t.id, companyId });
    });
    return { ok: true };
  }

  // ── Tarqatmalar ────────────────────────────────────────────────────

  async listCampaigns(companyId: string) {
    const rows = await this.campaigns.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const progress = await this.sender.progressMany(rows.map((r) => r.id));
    return rows.map((c) => this.campaignView(c, progress.get(c.id)));
  }

  /** Yangi tarqatma: tasdiqlangan matn + kimga + qachon → darhol rejada. */
  async createCampaign(
    companyId: string,
    userId: string,
    input: { templateId: string; audience?: unknown; sendAt?: Date | null },
  ) {
    const [t, company, policy] = await Promise.all([
      this.findTemplate(companyId, input.templateId),
      this.company(companyId),
      this.customerSms.policy(companyId),
    ]);
    if (company.promoSmsRulesVersion !== PROMO_SMS_RULES_VERSION)
      throw new BadRequestException({
        message: 'Avval «Qoidalar» ni o‘qib qabul qiling',
        code: 'PROMO_SMS_RULES_NOT_ACCEPTED',
      });
    if (policy.off)
      throw new BadRequestException({
        message: 'Korxonada SMS yoqilmagan',
        code: 'PROMO_SMS_OFF',
      });
    const check = this.check(company, t.text);
    if (t.moderation !== 'approved' || !t.full || t.full !== check.full) {
      throw new BadRequestException({
        message: 'Matn Eskiz’da tasdiqlanmagan',
        code: 'PROMO_SMS_NOT_APPROVED',
      });
    }
    const audience = sanitizePromoAudience(input.audience);
    const recipients = await this.sender.countRecipients(companyId, audience);
    if (recipients === 0) {
      throw new BadRequestException({
        message: 'Bu tanlovda rozi mijoz yo‘q',
        code: 'PROMO_SMS_NO_RECIPIENTS',
      });
    }
    // 18:00–09:00 taqiqlangan (qonun) — keyingi 09:00 ga suriladi.
    const at = promoSmsSendTime(
      input.sendAt && input.sendAt.getTime() > Date.now()
        ? input.sendAt
        : new Date(),
    );
    const c = this.campaigns.create({
      companyId,
      createdById: userId,
      templateId: t.id,
      text: t.text,
      full: t.full,
      audience,
      status: 'scheduled',
      sendAt: at,
    });
    await this.campaigns.save(c);
    return this.viewCampaign(companyId, c.id);
  }

  async viewCampaign(companyId: string, id: string) {
    const c = await this.campaigns.findOne({ where: { id, companyId } });
    if (!c) throw new NotFoundException('SMS jo‘natma topilmadi');
    const [progress, author] = await Promise.all([
      this.sender.progress(c.id),
      c.createdById
        ? (this.db.query(`SELECT full_name FROM users WHERE id = $1`, [
            c.createdById,
          ]) as Promise<{ full_name: string }[]>)
        : Promise.resolve([]),
    ]);
    return {
      ...this.campaignView(c, progress),
      createdByName: author[0]?.full_name ?? null,
    };
  }

  async cancelCampaign(companyId: string, id: string) {
    await this.sender.cancel(companyId, id);
    return this.viewCampaign(companyId, id);
  }

  /** Kimga tanlovi bo'yicha son va taxmin. */
  async audiencePreview(
    companyId: string,
    audience: PromoAudience,
    parts: number,
  ) {
    const [recipients, cfg] = await Promise.all([
      this.sender.countRecipients(companyId, sanitizePromoAudience(audience)),
      this.balance.configFor(companyId),
    ]);
    const p = Math.max(1, Math.min(2, Math.round(parts) || 1));
    return {
      recipients,
      estimate: estimatePromoCost({
        parts: p * recipients,
        eskizPartPrice: cfg.partPrice,
        markupPct: cfg.markupPct,
      }),
    };
  }

  /**
   * Tanlovdagi odamlar ro'yxati (ko'pi bilan `PROMO_AUDIENCE_PEOPLE_MAX`);
   * `total` — to'liq son, ro'yxat qisqartirilganini ko'rsatish uchun.
   */
  async audiencePeople(companyId: string, audience: PromoAudience) {
    const a = sanitizePromoAudience(audience);
    const [total, people] = await Promise.all([
      this.sender.countRecipients(companyId, a),
      this.sender.listRecipients(companyId, a, PROMO_AUDIENCE_PEOPLE_MAX),
    ]);
    return { total, people };
  }

  /** Moderatsiyadagi matnlar holati — Eskiz ro'yxatidan, 10 daqiqada bir. */
  @Cron('*/10 * * * *')
  async refreshModeration(companyId?: string): Promise<void> {
    if (!this.submitAllowed()) return;
    // Tasdiqlangani ham tekshiriladi: Eskiz kabinetidan o'chirilgan matn
    // bilan tarqatma ochilsa, Eskiz uni yubormaydi.
    const waiting = await this.templates.find({
      where: {
        moderation: In(['moderation', 'approved']),
        ...(companyId ? { companyId } : {}),
      },
      select: ['id', 'full', 'submittedAt', 'moderation'],
      take: 500,
    });
    if (!waiting.length) return;
    const list = await this.eskiz.listTemplates();
    if (!list) return;
    for (const t of waiting) {
      if (!t.full) continue;
      const hit = matchEskizTemplate(t.full, list);
      if (!hit) {
        // Eskiz ro'yxatida yo'q (kabinetdan o'chirilgan) — «moderatsiyada»
        // abadiy qolmasin. Yangi yuborilgani ro'yxatga kechikib tushishi
        // mumkin, shuning uchun 15 daqiqa kutiladi.
        if (
          t.submittedAt &&
          Date.now() - t.submittedAt.getTime() > MISSING_AFTER_MS
        ) {
          await this.templates.update(
            { id: t.id, moderation: t.moderation! },
            { moderation: null, moderationRaw: MISSING_RAW },
          );
          this.logger.warn(`SMS xabarnoma matni Eskiz'da topilmadi: ${t.id}`);
        }
        continue;
      }
      if (t.moderation !== 'moderation') continue;
      const st = eskizTemplateState(hit.status);
      if (st !== 'approved' && st !== 'rejected') continue;
      await this.templates.update(
        { id: t.id, moderation: 'moderation' },
        {
          moderation: st,
          moderationRaw: String(hit.status ?? '').slice(0, 32),
        },
      );
      this.logger.log(
        `SMS xabarnoma matni moderatsiyasi: ${t.id} → ${st} (${hit.status})`,
      );
    }
  }

  // ── Yordamchilar ───────────────────────────────────────────────────

  private templateView(
    t: PromoSmsTemplate,
    company: Pick<Company, 'name' | 'smsName'>,
    used: number,
  ) {
    const check = checkPromoSmsText({
      senderName: smsSenderName(company),
      text: t.text,
    });
    // SMS nomi o'zgarsa yuboriladigan matn ham o'zgaradi — eski tasdiq amal qilmaydi.
    const stale = Boolean(t.moderation && t.full && t.full !== check.full);
    return {
      id: t.id,
      text: t.text,
      comment: t.comment,
      full: check.full,
      parts: check.parts,
      moderation: stale ? null : t.moderation,
      stale,
      /** Eskiz kabinetidan o'chirilgan — qayta yuborish yoki o'chirish kerak. */
      missing: !t.moderation && t.moderationRaw === MISSING_RAW,
      submittedAt: t.submittedAt,
      createdAt: t.createdAt,
      used,
    };
  }

  private campaignView(
    c: PromoSmsCampaign,
    progress:
      | {
          pending: number;
          sent: number;
          delivered: number;
          failed: number;
          skipped: number;
          unknown: number;
          rejected: number;
          expired: number;
        }
      | undefined,
  ) {
    return {
      id: c.id,
      templateId: c.templateId,
      text: c.text ?? '',
      full: c.full,
      audience: c.audience,
      status: c.status,
      sendAt: c.sendAt,
      startedAt: c.startedAt,
      finishedAt: c.finishedAt,
      total: c.total,
      reserved: c.reserved,
      cost: c.cost,
      settledAt: c.settledAt,
      error: c.error,
      createdAt: c.createdAt,
      ...(progress ?? {
        pending: 0,
        sent: 0,
        delivered: 0,
        failed: 0,
        skipped: 0,
        unknown: 0,
        rejected: 0,
        expired: 0,
      }),
    };
  }

  private check(
    company: Pick<Company, 'name' | 'smsName'>,
    text: string | null | undefined,
  ) {
    const check = checkPromoSmsText({
      senderName: smsSenderName(company),
      text: this.clean(text),
    });
    if (!check.full || check.problem) {
      throw new BadRequestException({
        message:
          check.problem === 'too_long'
            ? 'Matn juda uzun — 2 SMS’dan oshmasin'
            : check.problem === 'currency'
              ? 'Narxni so‘mda yozing — reklamada chet valyutasi taqiqlangan'
              : 'Matn yozing',
        code: `PROMO_SMS_${(check.problem ?? 'empty').toUpperCase()}`,
      });
    }
    return check;
  }

  /**
   * Eskiz moderatsiyasiga yuborish. `false` — lokal muhit (yuborilmaydi).
   * Eskiz xatosi rahbarga tushunarli 400 bo'lib qaytadi (oddiy `Error` 500
   * bo'lardi); Eskiz'ning o'z matni logda.
   */
  private async submitToEskiz(
    full: string,
    comment: string | null,
  ): Promise<boolean> {
    if (!this.submitAllowed()) return false;
    let ok: boolean;
    try {
      ok = await this.eskiz.submitTemplate(full, comment);
    } catch (err) {
      this.logger.warn(`Eskiz matnni qabul qilmadi: ${String(err)}`);
      ok = false;
    }
    if (!ok) {
      throw new BadRequestException({
        message: 'Eskiz matnni qabul qilmadi — birozdan keyin urinib ko‘ring',
        code: 'PROMO_SMS_ESKIZ_FAILED',
      });
    }
    return true;
  }

  private submittedFields(full: string) {
    return {
      full,
      moderation: 'moderation' as const,
      moderationRaw: null,
      submittedAt: new Date(),
    };
  }

  private cleanComment(comment: string | null | undefined): string | null {
    return (comment ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) || null;
  }

  private clean(text: string | null | undefined): string | null {
    return (
      (text ?? '').replace(/\s+/g, ' ').trim().slice(0, PROMO_SMS_TEXT_MAX) ||
      null
    );
  }

  private async findTemplate(companyId: string, id: string) {
    const t = await this.templates.findOne({ where: { id, companyId } });
    if (!t) throw new NotFoundException('Matn topilmadi');
    return t;
  }

  private async company(companyId: string) {
    const c = await this.companies.findOne({
      where: { id: companyId },
      select: [
        'id',
        'name',
        'smsName',
        'customerPhone',
        'promoSmsRulesAcceptedAt',
        'promoSmsRulesAcceptedBy',
        'promoSmsRulesVersion',
      ],
    });
    if (!c) throw new NotFoundException('Korxona topilmadi');
    return c;
  }
}
