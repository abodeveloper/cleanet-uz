import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { CompanySmsTemplate } from '../../entities/company-sms-template.entity';
import {
  PER_COMPANY_SMS_KINDS,
  companyTemplateOpen,
  companyTemplateText,
  enabledSmsGroups,
  isValidSmsName,
  smsPlain,
  webOtpDomain,
  type PerCompanySmsKind,
} from './customer-sms';
import { EskizSmsService } from './eskiz-sms.service';
import {
  eskizTemplateState,
  matchEskizTemplate,
  type EskizTemplate,
} from './eskiz-sms.util';

/**
 * Korxonaning o'z kod shablonlari (`company_sms_templates`): korxona nomi
 * qotirilgan matn Eskiz'ga yuboriladi va holati kuzatiladi.
 *
 * - Yuborish: korxonada SMS yoqiq, «Kirish kodlari» guruhi tanlangan,
 *   rahbar SMS'dagi QISQA NOMNI kiritgan va matn (nom, domen) o'zgargan
 *   yoki hali yo'q — `sync`. Qisqa nomsiz yuborilmaydi: asosiy nom (uzun,
 *   kirill, qirqilgan) bilan shablon moderatsiyaga ketar, nom keyin
 *   kiritilganda ikkinchisi ketib, birinchisi Eskiz'da bekor qolardi. Sozlama saqlanganda
 *   darhol, qolgani har 30 daqiqada (nom o'zgarsa ham shu bilan).
 * - Holat: bitta `GET /api/user/templates` bilan hammasi (`refresh`).
 * Eskiz'da shu matn allaqachon bo'lsa qayta yuborilmaydi.
 */
/** Yuborilgan shablon shuncha vaqtda Eskiz ro'yxatida chiqmasa — «topilmadi». */
const MISSING_AFTER_MS = 15 * 60_000;

@Injectable()
export class CompanySmsTemplatesService {
  private readonly logger = new Logger(CompanySmsTemplatesService.name);

  constructor(
    @InjectRepository(CompanySmsTemplate)
    private readonly repo: Repository<CompanySmsTemplate>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly eskiz: EskizSmsService,
  ) {}

  /** Korxona sahifalari uchun: har kod turi va holati. */
  async listFor(companyId: string) {
    const rows = await this.repo.find({ where: { companyId } });
    return PER_COMPANY_SMS_KINDS.map((kind) => {
      const row = rows.find((r) => r.kind === kind);
      return {
        kind,
        state: row?.state ?? 'pending',
        open: companyTemplateOpen(row?.state),
        submittedAt: row?.submittedAt ?? null,
        error: row?.error ?? null,
      };
    });
  }

  /** Hamma korxonaning yuborilgan shablon matnlari (platforma ro'yxati uchun). */
  async allTexts(): Promise<string[]> {
    const rows = await this.repo.find({ select: ['id', 'text'] });
    return rows.map((r) => r.text);
  }

  /** Shu turdagi SMS korxonada ketadimi (biror nom bilan tasdiqlangan). */
  async isOpen(companyId: string, kind: PerCompanySmsKind): Promise<boolean> {
    return (await this.senderName(companyId, kind)) !== null;
  }

  /**
   * Kod SMS'i qaysi nom bilan ketadi: joriy shablon tasdiqlangan bo'lsa —
   * uning nomi; yangi nom hali tekshiruvda yoki rad etilgan bo'lsa — oxirgi
   * TASDIQLANGAN nom (kirish yopilib qolmasin); hech biri yo'q — `null`.
   */
  async senderName(
    companyId: string,
    kind: PerCompanySmsKind,
  ): Promise<string | null> {
    const row = await this.repo.findOne({
      where: { companyId, kind },
      select: ['id', 'state', 'name', 'approvedName', 'text'],
    });
    if (!row) return null;
    if (companyTemplateOpen(row.state)) {
      return row.name ?? row.text.split(': ')[0] ?? null;
    }
    return row.approvedName ?? null;
  }

  /**
   * Korxonaga kerakli shablonlarni yuboradi (matni o'zgargan yoki yo'q
   * bo'lsa). Xato saqlanadi, chaqiruvchini yiqitmaydi.
   */
  async sync(
    companyId: string,
    list?: EskizTemplate[] | null,
    opts?: { force?: boolean },
  ): Promise<void> {
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: [
        'id',
        'name',
        'smsName',
        'customerSmsEnabled',
        'smsAllowed',
        'customerSmsGroups',
      ],
    });
    if (!company || !this.eligible(company)) return;
    const name = smsPlain(company.smsName?.trim() ?? '');
    if (!isValidSmsName(name)) return;
    const domain = webOtpDomain(process.env.FRONTEND_URL);
    let templates = list ?? null;
    for (const kind of PER_COMPANY_SMS_KINDS) {
      const text = companyTemplateText(kind, name, domain);
      const row =
        (await this.repo.findOne({ where: { companyId, kind } })) ??
        this.repo.create({ companyId, kind, text, name, state: 'pending' });
      // Matn o'zgarmagan va yuborilgan — tegilmaydi; `force` rad etilganini
      // ham qayta yuboradi (super admin tugmasi).
      const resend =
        opts?.force && (row.state === 'rejected' || row.state === 'missing');
      if (row.id && row.text === text && row.state !== 'pending' && !resend) continue;
      row.text = text;
      row.name = name;
      try {
        templates ??= (await this.eskiz.listTemplates()) ?? [];
        const hit = resend ? null : matchEskizTemplate(text, templates);
        if (hit) {
          this.apply(row, hit);
        } else {
          if (!(await this.eskiz.submitTemplate(text))) return; // sozlanmagan
          row.state = 'moderation';
          row.eskizId = null;
          row.eskizStatus = null;
          row.submittedAt = new Date();
          row.error = null;
        }
      } catch (err) {
        row.error = (err instanceof Error ? err.message : String(err)).slice(
          0,
          300,
        );
        this.logger.warn(
          `Korxona SMS shabloni yuborilmadi (${kind}): ${row.error}`,
        );
      }
      await this.repo.save(row);
    }
  }

  /** Hamma korxona: yuborish va holatni yangilash — bitta Eskiz ro'yxati. */
  @Cron(CronExpression.EVERY_30_MINUTES)
  async tick(): Promise<void> {
    let list: EskizTemplate[] | null;
    try {
      list = await this.eskiz.listTemplates();
    } catch (err) {
      this.logger.warn(`Eskiz shablonlari olinmadi: ${String(err)}`);
      return;
    }
    if (!list) return;
    const companies = await this.companies.find({
      where: { customerSmsEnabled: true, smsAllowed: true },
      select: ['id'],
    });
    for (const c of companies) await this.sync(c.id, list);
    await this.refresh(list);
  }

  /** Yuborilgan shablonlar holati (Eskiz ro'yxatidan, matn bo'yicha). */
  async refresh(list?: EskizTemplate[] | null): Promise<void> {
    const templates = list ?? (await this.eskiz.listTemplates());
    if (!templates) return;
    const rows = await this.repo.find();
    for (const row of rows) {
      if (row.state === 'pending') continue;
      const hit = matchEskizTemplate(row.text, templates);
      if (!hit) {
        // Yuborilgan, lekin Eskiz ro'yxatida yo'q — «Moderatsiyada» deb
        // yolg'on turmasin. Avtomatik qayta yuborilmaydi (matn Eskiz'da
        // o'zgargan bo'lsa har 30 daqiqada takror ketardi) — super admin
        // «Shablonni hozir yuborish» bilan.
        const sent = row.submittedAt?.getTime() ?? 0;
        if (
          (row.state === 'moderation' || row.state === 'in_process') &&
          Date.now() - sent > MISSING_AFTER_MS
        ) {
          row.state = 'missing';
          row.error = 'Eskiz ro‘yxatida topilmadi — qayta yuboring';
          row.checkedAt = new Date();
          this.logger.warn(`Korxona SMS shabloni ${row.kind}: Eskiz'da topilmadi`);
          await this.repo.save(row);
        }
        continue;
      }
      const before = `${row.state}|${row.eskizStatus}`;
      this.apply(row, hit);
      row.checkedAt = new Date();
      if (`${row.state}|${row.eskizStatus}` !== before) {
        this.logger.log(`Korxona SMS shabloni ${row.kind}: ${row.state}`);
      }
      await this.repo.save(row);
    }
  }

  private apply(row: CompanySmsTemplate, hit: EskizTemplate) {
    row.eskizId = String(hit.id);
    row.eskizStatus = hit.status.slice(0, 32);
    row.state = eskizTemplateState(hit.status);
    row.error = null;
    if (companyTemplateOpen(row.state) && row.name) row.approvedName = row.name;
  }

  private eligible(
    c: Pick<Company, 'customerSmsEnabled' | 'smsAllowed' | 'customerSmsGroups'>,
  ): boolean {
    return (
      c.customerSmsEnabled === true &&
      c.smsAllowed !== false &&
      enabledSmsGroups(c.customerSmsGroups).includes('codes')
    );
  }
}
