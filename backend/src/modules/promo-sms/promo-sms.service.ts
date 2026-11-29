import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { PromoSmsCampaign } from '../../entities/promo-sms-campaign.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { estimatePromoCost } from '../sms-balance/sms-balance-rules';
import { smsSenderName } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import { eskizTemplateState, matchEskizTemplate } from '../sms/eskiz-sms.util';
import { sanitizePromoAudience, type PromoAudience } from './promo-sms-audience';
import { checkPromoSmsText, PROMO_SMS_TEXT_MAX } from './promo-sms-rules';
import { PromoSmsSenderService } from './promo-sms-sender.service';

/**
 * SMS xabarnoma — tarqatmalar: matn, Eskiz moderatsiyasi, kimga, narx
 * taxmini; yuborish — `PromoSmsSenderService`. Xizmat SMS yo'liga
 * (`customer-sms.ts` shablonlari, `CustomerSmsService.claim`, `SmsChannel`)
 * TEGMAYDI — guard tekshiradi.
 */
@Injectable()
export class PromoSmsService {
  private readonly logger = new Logger(PromoSmsService.name);

  constructor(
    @InjectRepository(PromoSmsCampaign)
    private readonly repo: Repository<PromoSmsCampaign>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly db: DataSource,
    private readonly eskiz: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
    private readonly balance: SmsBalanceService,
    private readonly platform: PlatformSettingsService,
    private readonly sender: PromoSmsSenderService,
  ) {}

  /** Moderatsiyaga yuborish Eskiz kabinetiga YOZADI — faqat production (yoki aniq ruxsat). */
  private submitAllowed(): boolean {
    return process.env.NODE_ENV === 'production' || process.env.PROMO_SMS_DEV === '1';
  }

  /** Bo'lim holati: SMS yoqilganmi, balans, rozilar soni. */
  async overview(companyId: string) {
    const [policy, balance, consented] = await Promise.all([
      this.customerSms.policy(companyId),
      this.balance.balance(companyId),
      this.sender.countRecipients(companyId, { kind: 'all' }),
    ]);
    return { available: !policy.off, off: policy.off, balance, consented };
  }

  async list(companyId: string) {
    const rows = await this.repo.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const progress = await this.sender.progressMany(rows.filter((r) => r.status !== 'draft').map((r) => r.id));
    return rows.map((c) => ({
      id: c.id,
      text: c.text ?? '',
      audience: c.audience,
      status: c.status,
      moderation: c.moderation,
      sendAt: c.sendAt,
      finishedAt: c.finishedAt,
      total: c.total,
      reserved: c.reserved,
      cost: c.cost,
      error: c.error,
      createdAt: c.createdAt,
      ...(progress.get(c.id) ?? { pending: 0, sent: 0, delivered: 0, failed: 0, skipped: 0 }),
    }));
  }

  async create(companyId: string, userId: string, input: { text?: string; audience?: unknown }) {
    const c = this.repo.create({
      companyId,
      createdById: userId,
      text: this.cleanText(input.text),
      audience: sanitizePromoAudience(input.audience),
      status: 'draft',
    });
    await this.repo.save(c);
    return this.view(companyId, c.id);
  }

  async view(companyId: string, id: string) {
    const c = await this.find(companyId, id);
    const [company, policy, cfg, balance] = await Promise.all([
      this.company(companyId),
      this.customerSms.policy(companyId),
      this.platform.getSmsBalanceConfig(),
      this.balance.balance(companyId),
    ]);
    const check = checkPromoSmsText({ senderName: smsSenderName(company), text: c.text });
    const recipients = await this.sender.countRecipients(companyId, c.audience);
    const estimate = check.full
      ? estimatePromoCost({ parts: check.parts * recipients, eskizPartPrice: cfg.partPrice, markupPct: cfg.markupPct })
      : 0;
    // SMS nomi o'zgarsa matn ham o'zgaradi — tasdiqlangan eski matn amal qilmaydi.
    const stale = Boolean(c.moderation && c.full && check.full !== c.full);
    return {
      id: c.id,
      available: !policy.off,
      off: policy.off,
      text: c.text ?? '',
      textMax: PROMO_SMS_TEXT_MAX,
      audience: c.audience,
      full: check.full,
      parts: check.parts,
      problem: check.problem,
      moderation: stale ? null : c.moderation,
      stale,
      submittedAt: c.submittedAt,
      recipients,
      estimate,
      balance,
      enough: balance >= estimate,
      submitAllowed: this.submitAllowed(),
      createdAt: c.createdAt,
      send: {
        status: c.status,
        sendAt: c.sendAt,
        total: c.total,
        reserved: c.reserved,
        cost: c.cost,
        error: c.error,
        ...(c.status !== 'draft' ? await this.sender.progress(c.id) : { pending: 0, sent: 0, delivered: 0, failed: 0, skipped: 0 }),
      },
    };
  }

  /** Matn va kimga — faqat yuborish boshlanmagan bo'lsa; matn o'zgarsa moderatsiya qaytadan. */
  async update(companyId: string, id: string, input: { text?: string; audience?: unknown }) {
    const c = await this.find(companyId, id);
    this.assertEditable(c);
    if (input.text !== undefined) {
      const clean = this.cleanText(input.text);
      if (clean !== c.text) {
        c.text = clean;
        c.full = null;
        c.moderation = null;
        c.moderationRaw = null;
        c.submittedAt = null;
      }
    }
    if (input.audience !== undefined) c.audience = sanitizePromoAudience(input.audience);
    await this.repo.save(c);
    return this.view(companyId, id);
  }

  /** O'chirish — faqat hali hech narsa yubormagan va puli band bo'lmagan tarqatma. */
  async remove(companyId: string, id: string) {
    const c = await this.find(companyId, id);
    const untouched = c.status === 'draft' || (c.status === 'cancelled' && (c.reserved === 0 || c.settledAt));
    if (!untouched) {
      throw new BadRequestException({ message: 'Yuborilgan xabarnomani o‘chirib bo‘lmaydi', code: 'PROMO_SMS_LOCKED' });
    }
    await this.repo.delete({ id: c.id, companyId });
    return { ok: true };
  }

  async submit(companyId: string, id: string) {
    const c = await this.find(companyId, id);
    this.assertEditable(c);
    const [company, policy] = await Promise.all([this.company(companyId), this.customerSms.policy(companyId)]);
    if (policy.off) throw new BadRequestException('Korxonada SMS yoqilmagan');
    const check = checkPromoSmsText({ senderName: smsSenderName(company), text: c.text });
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
    c.full = check.full;
    c.moderation = 'moderation';
    c.moderationRaw = null;
    c.submittedAt = new Date();
    await this.repo.save(c);
    return this.view(companyId, id);
  }

  /** Moderatsiyadagi matnlar holati — Eskiz ro'yxatidan, 10 daqiqada bir. */
  @Cron('*/10 * * * *')
  async refreshModeration(): Promise<void> {
    if (!this.submitAllowed()) return;
    const waiting = await this.repo.find({
      where: { moderation: 'moderation', status: In(['draft', 'cancelled']) },
      select: ['id', 'full'],
      take: 200,
    });
    if (!waiting.length) return;
    const list = await this.eskiz.listTemplates();
    if (!list) return;
    for (const c of waiting) {
      if (!c.full) continue;
      const hit = matchEskizTemplate(c.full, list);
      if (!hit) continue;
      const st = eskizTemplateState(hit.status);
      if (st !== 'approved' && st !== 'rejected') continue;
      await this.repo.update(
        { id: c.id, moderation: 'moderation' },
        { moderation: st, moderationRaw: String(hit.status ?? '').slice(0, 32) },
      );
      this.logger.log(`SMS xabarnoma moderatsiyasi: ${c.id} → ${st} (${hit.status})`);
    }
  }

  /** Kimga tanlovi bo'yicha son va taxmin — forma tanlovni o'zgartirganda. */
  async audiencePreview(companyId: string, audience: PromoAudience, parts: number) {
    const [recipients, cfg] = await Promise.all([
      this.sender.countRecipients(companyId, sanitizePromoAudience(audience)),
      this.platform.getSmsBalanceConfig(),
    ]);
    const p = Math.max(1, Math.min(2, Math.round(parts) || 1));
    return {
      recipients,
      estimate: estimatePromoCost({ parts: p * recipients, eskizPartPrice: cfg.partPrice, markupPct: cfg.markupPct }),
    };
  }

  private assertEditable(c: PromoSmsCampaign) {
    if (c.status === 'scheduled' || c.status === 'sending' || c.status === 'sent') {
      throw new BadRequestException({
        message: 'Rejalashtirilgan yoki yuborilgan xabarnomani o‘zgartirib bo‘lmaydi',
        code: 'PROMO_SMS_LOCKED',
      });
    }
  }

  private cleanText(text: string | undefined): string | null {
    return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, PROMO_SMS_TEXT_MAX) || null;
  }

  private async find(companyId: string, id: string) {
    const c = await this.repo.findOne({ where: { id, companyId } });
    if (!c) throw new NotFoundException('Xabarnoma topilmadi');
    return c;
  }

  private async company(companyId: string) {
    const c = await this.companies.findOne({ where: { id: companyId }, select: ['id', 'name', 'smsName'] });
    if (!c) throw new NotFoundException('Korxona topilmadi');
    return c;
  }
}
