import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import {
  codeSmsSamples,
  isCompanyFixedSmsKind,
  smsCompanyName,
  smsContactPhone,
  smsSamplePattern,
  smsSenderName,
  type SmsSample,
} from './customer-sms';
import { EskizSmsService } from './eskiz-sms.service';
import {
  eskizTemplateState,
  matchEskizTemplateBy,
  type EskizTemplate,
} from './eskiz-sms.util';

/** Eskiz ro'yxati shuncha vaqt eslab qolinadi — har kod SMS'ida 20 sahifa so'ralmasin. */
const CACHE_MS = 5 * 60_000;

/**
 * Kod SMS'lari (`COMPANY_FIXED_SMS_KINDS`) qaysi nom bilan ketadi.
 *
 * Eskiz bu turlarda korxona nomini o'zgaruvchan qilmaydi (2026-12-03): har
 * korxonaning o'z matni alohida tasdiqlanadi. Tasdiqni QO'LDA belgilash
 * rad etildi — unutilsa yoki noto'g'ri belgilansa SMS jimgina rad etilardi.
 * Shuning uchun Eskiz'dagi ro'yxatdan o'zimiz qaraymiz: korxona matni
 * tasdiqlangan bo'lsa — korxona nomi, aks holda «Cleanet». Korxona nomi
 * o'zgarsa eski tasdiq o'z-o'zidan mos kelmay qoladi.
 */
@Injectable()
export class SmsCodeTemplatesService {
  private readonly logger = new Logger(SmsCodeTemplatesService.name);
  private cache: { at: number; list: EskizTemplate[] } | null = null;
  private loading: Promise<EskizTemplate[] | null> | null = null;

  constructor(
    private readonly eskiz: EskizSmsService,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
  ) {}

  /**
   * SMS'ga qo'yiladigan nom: `null` — «Cleanet» (`smsCompanyName(null)`).
   * Kod bo'lmagan turlarda — doim korxona nomi.
   */
  async senderName(
    company: Pick<Company, 'name' | 'smsName'> &
      Partial<Pick<Company, 'phone' | 'customerPhone'>>,
    kind: string,
  ): Promise<string | null> {
    const own = smsSenderName(company);
    if (!isCompanyFixedSmsKind(kind)) return own;
    const list = await this.templates();
    // Eskiz sozlanmagan — SMS baribir ketmaydi, nomni tanlash ahamiyatsiz.
    if (!list) return own;
    const sample = codeSmsSamples(own, smsContactPhone(company)).find(
      (s) => s.kind === kind,
    );
    const hit = sample ? matchSample(sample, list) : null;
    return hit && eskizTemplateState(hit.status) === 'approved' ? own : null;
  }

  /**
   * Super admin: har faol korxonaning kod matnlari va Eskiz'dagi holati.
   * Ro'yxat har safar yangidan olinadi (va eslab qolinadi) — sahifani
   * yangilash tasdiqni darrov ishga tushiradi.
   */
  async companiesOverview() {
    let fetched: EskizTemplate[] | null;
    try {
      fetched = await this.templates(true);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      return { configured: true, error, companies: [] };
    }
    const list = fetched;
    if (!list) return { configured: false, error: null, companies: [] };
    const companies = (await this.companySamples()).map((c) => {
      const templates = c.templates.map((s) => {
        const hit = matchSample(s, list);
        return {
          ...s,
          eskiz: hit
            ? {
                id: hit.id,
                state: eskizTemplateState(hit.status),
                raw: hit.status,
              }
            : null,
        };
      });
      return {
        id: c.id,
        name: c.name,
        shown: c.shown,
        approved: templates.filter((t) => t.eskiz?.state === 'approved').length,
        templates,
      };
    });
    // Ishi qolganlar tepada.
    companies.sort(
      (a, b) =>
        Number(a.approved === a.templates.length) -
        Number(b.approved === b.templates.length),
    );
    return { configured: true, error: null, companies };
  }

  /** Har faol korxonaning kod matnlari (Eskiz'siz — faqat baza). */
  async companySamples() {
    const rows = await this.companies.find({
      where: { isActive: true },
      select: ['id', 'name', 'smsName', 'phone', 'customerPhone'],
      order: { name: 'ASC' },
    });
    return rows.map((c) => {
      const own = smsSenderName(c);
      return {
        id: c.id,
        name: c.name,
        shown: smsCompanyName(own),
        templates: codeSmsSamples(own, smsContactPhone(c)),
      };
    });
  }

  /** Eskiz'dagi shu shablon biror korxonaning kod matnimi. */
  async companyTemplateIds(list: EskizTemplate[]): Promise<Set<string>> {
    const ids = new Set<string>();
    for (const c of await this.companySamples()) {
      for (const s of c.templates) {
        const hit = matchSample(s, list);
        if (hit) ids.add(String(hit.id));
      }
    }
    return ids;
  }

  /**
   * Eskiz shablonlari (kesh bilan). Xatoda — oxirgi ma'lum ro'yxat, u ham
   * bo'lmasa bo'sh (hamma korxona «Cleanet» bilan ketadi). `strict` —
   * xatoni yashirmaydi (super admin sahifasi sababini ko'rsatadi).
   */
  private async templates(strict = false): Promise<EskizTemplate[] | null> {
    if (!strict && this.cache && Date.now() - this.cache.at < CACHE_MS) {
      return this.cache.list;
    }
    this.loading ??= this.eskiz
      .listTemplates()
      .then((list) => {
        if (list) this.cache = { at: Date.now(), list };
        return list;
      })
      .finally(() => {
        this.loading = null;
      });
    try {
      return await this.loading;
    } catch (err) {
      if (strict) throw err;
      this.logger.warn(`Eskiz shablonlari olinmadi: ${String(err)}`);
      return this.cache?.list ?? [];
    }
  }
}

function matchSample(sample: SmsSample, list: EskizTemplate[]) {
  const re = smsSamplePattern(sample);
  return matchEskizTemplateBy((t) => re.test(t), list);
}
