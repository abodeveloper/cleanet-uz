import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Announcement } from '../../entities/announcement.entity';
import { Company } from '../../entities/company.entity';
import { audienceSql } from '../announcements/announcements.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { estimatePromoCost } from '../sms-balance/sms-balance-rules';
import { smsSenderName } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import { eskizTemplateState, matchEskizTemplate } from '../sms/eskiz-sms.util';
import { AnnouncementSmsSenderService } from './announcement-sms-sender.service';
import { checkPromoSmsText, promoSmsRecipientSql, PROMO_SMS_TEXT_MAX } from './announcement-sms-rules';

/**
 * E'lonning SMS (reklama) kanali — 1-qism: matn, Eskiz moderatsiyasi,
 * oluvchilar soni va narx taxmini. Yuborish (band qilish, `send-batch`,
 * yakun) — keyingi qism. Xizmat SMS yo'liga (`customer-sms.ts` shablonlari,
 * `CustomerSmsService.claim`, `SmsChannel`) TEGMAYDI — guard tekshiradi.
 */
@Injectable()
export class AnnouncementSmsService {
  private readonly logger = new Logger(AnnouncementSmsService.name);

  constructor(
    @InjectRepository(Announcement)
    private readonly repo: Repository<Announcement>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly db: DataSource,
    private readonly eskiz: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
    private readonly balance: SmsBalanceService,
    private readonly platform: PlatformSettingsService,
    private readonly sender: AnnouncementSmsSenderService,
  ) {}

  /** Moderatsiyaga yuborish Eskiz kabinetiga YOZADI — faqat production (yoki aniq ruxsat). */
  private submitAllowed(): boolean {
    return process.env.NODE_ENV === 'production' || process.env.ANNOUNCEMENT_SMS_DEV === '1';
  }

  async view(companyId: string, id: string) {
    const [a, company, policy, cfg, balance] = await Promise.all([
      this.find(companyId, id),
      this.company(companyId),
      this.customerSms.policy(companyId),
      this.platform.getSmsBalanceConfig(),
      this.balance.balance(companyId),
    ]);
    const check = checkPromoSmsText({
      senderName: smsSenderName(company),
      text: a.smsText,
    });
    const recipients = await this.recipients(companyId, a.audience);
    const estimate = check.full
      ? estimatePromoCost({ parts: check.parts * recipients, eskizPartPrice: cfg.partPrice, markupPct: cfg.markupPct })
      : 0;
    // Nom yoki telefon o'zgarsa matn ham o'zgaradi — tasdiqlangan eski matn amal qilmaydi.
    const stale = Boolean(a.smsModeration && a.smsFull && check.full !== a.smsFull);
    return {
      available: !policy.off,
      off: policy.off,
      text: a.smsText ?? '',
      textMax: PROMO_SMS_TEXT_MAX,
      full: check.full,
      parts: check.parts,
      problem: check.problem,
      moderation: stale ? null : a.smsModeration,
      stale,
      submittedAt: a.smsSubmittedAt,
      recipients,
      estimate,
      balance,
      enough: balance >= estimate,
      submitAllowed: this.submitAllowed(),
      send: {
        status: a.smsStatus,
        sendAt: a.smsSendAt,
        total: a.smsTotal,
        reserved: a.smsReserved,
        cost: a.smsCost,
        error: a.smsError,
        ...(a.smsStatus ? await this.sender.progress(a.id) : { pending: 0, sent: 0, delivered: 0, failed: 0, skipped: 0 }),
      },
    };
  }

  /** Matnni saqlash; o'zgarsa moderatsiya holati tushadi (yangi matn — yangi tekshiruv). */
  async setText(companyId: string, id: string, text: string) {
    const a = await this.find(companyId, id);
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, PROMO_SMS_TEXT_MAX) || null;
    if (clean !== a.smsText) {
      a.smsText = clean;
      a.smsFull = null;
      a.smsModeration = null;
      a.smsModerationRaw = null;
      a.smsSubmittedAt = null;
      await this.repo.save(a);
    }
    return this.view(companyId, id);
  }

  async submit(companyId: string, id: string) {
    const a = await this.find(companyId, id);
    const [company, policy] = await Promise.all([
      this.company(companyId),
      this.customerSms.policy(companyId),
    ]);
    if (policy.off) throw new BadRequestException('Korxonada SMS yoqilmagan');
    const check = checkPromoSmsText({
      senderName: smsSenderName(company),
      text: a.smsText,
    });
    if (!check.full || check.problem) {
      throw new BadRequestException({ message: 'SMS matni tayyor emas', code: `PROMO_SMS_${(check.problem ?? 'empty').toUpperCase()}` });
    }
    if (!this.submitAllowed()) {
      throw new BadRequestException({
        message: 'Lokal muhitda moderatsiyaga yuborilmaydi (Eskiz kabinetiga yozadi)',
        code: 'PROMO_SMS_LOCAL',
      });
    }
    const ok = await this.eskiz.submitTemplate(check.full);
    if (!ok) throw new BadRequestException('Eskiz matnni qabul qilmadi — birozdan keyin urinib ko‘ring');
    a.smsFull = check.full;
    a.smsModeration = 'moderation';
    a.smsModerationRaw = null;
    a.smsSubmittedAt = new Date();
    await this.repo.save(a);
    return this.view(companyId, id);
  }

  /** Moderatsiyadagi matnlar holati — Eskiz ro'yxatidan, 10 daqiqada bir. */
  @Cron('*/10 * * * *')
  async refreshModeration(): Promise<void> {
    if (!this.submitAllowed()) return;
    const waiting = await this.repo.find({
      where: { smsModeration: 'moderation' },
      select: ['id', 'companyId', 'smsFull'],
      take: 200,
    });
    if (!waiting.length) return;
    const list = await this.eskiz.listTemplates();
    if (!list) return;
    for (const a of waiting) {
      if (!a.smsFull) continue;
      const hit = matchEskizTemplate(a.smsFull, list);
      if (!hit) continue;
      const st = eskizTemplateState(hit.status);
      if (st !== 'approved' && st !== 'rejected') continue;
      await this.repo.update(
        { id: a.id, smsModeration: 'moderation' },
        { smsModeration: st, smsModerationRaw: String(hit.status ?? '').slice(0, 32) },
      );
      this.logger.log(`E'lon SMS moderatsiyasi: ${a.id} → ${st} (${hit.status})`);
    }
  }

  async recipients(companyId: string, audience: Announcement['audience']): Promise<number> {
    const [row] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c
        WHERE c.company_id = $1 AND ${promoSmsRecipientSql('c')} AND ${audienceSql(audience)}`,
      [companyId],
    )) as { n: string }[];
    return Number(row?.n ?? 0);
  }

  private async find(companyId: string, id: string) {
    const a = await this.repo.findOne({ where: { id, companyId } });
    if (!a) throw new NotFoundException('E‘lon topilmadi');
    return a;
  }

  private async company(companyId: string) {
    const c = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'name', 'smsName'],
    });
    if (!c) throw new NotFoundException('Korxona topilmadi');
    return c;
  }
}
