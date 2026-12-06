import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import {
  codeSmsSamples,
  isCompanyFixedSmsKind,
  smsCompanyName,
  smsSamplePattern,
  smsSenderName,
  type SmsSample,
} from './customer-sms';
import { EskizSmsService } from './eskiz-sms.service';
import {
  eskizTemplateState,
  matchEskizTemplateBy,
  normalizeTemplateText,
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
    @Optional() private readonly platformTenant?: PlatformTenantService,
  ) {}

  /**
   * SMS'ga qo'yiladigan nom: `null` — «Cleanet» (`smsCompanyName(null)`).
   * Kod bo'lmagan turlarda — doim korxona nomi.
   */
  async senderName(
    company: Pick<Company, 'name' | 'smsName'>,
    kind: string,
  ): Promise<string | null> {
    const own = smsSenderName(company);
    if (!isCompanyFixedSmsKind(kind)) return own;
    const list = await this.templates();
    // Eskiz sozlanmagan — SMS baribir ketmaydi, nomni tanlash ahamiyatsiz.
    if (!list) return own;
    const sample = codeSmsSamples(own).find((s) => s.kind === kind);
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
      select: ['id', 'name', 'smsName'],
      order: { name: 'ASC' },
    });
    // Cleanet'ning o'z (super admin) korxonasining mijozlari yo'q — unga kod
    // matni kerak emas; ro'yxatda «0 / 1 tasdiqlangan» bo'lib turardi (2026-12-06).
    const platformIds = new Set((await this.platformTenant?.getIds()) ?? []);
    return rows
      .filter((c) => !platformIds.has(c.id))
      .map((c) => {
        const own = smsSenderName(c);
        return {
          id: c.id,
          name: c.name,
          shown: smsCompanyName(own),
          templates: codeSmsSamples(own),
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

  /** Hamma kod matnlari: «Cleanet» nomidagisi va har faol korxonaniki. */
  async allCodeSamples(): Promise<SmsSample[]> {
    const seen = new Set<string>();
    return [
      ...codeSmsSamples(null),
      ...(await this.companySamples()).flatMap((c) => c.templates),
    ].filter((s) => {
      const key = normalizeTemplateText(s.text);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * Kod matnini Eskiz moderatsiyasiga API orqali yuboradi (rahbar,
   * 2026-12-04). Kabinetdagi izoh SHART EMAS: API izohni tashlab, hamma
   * joyni o'zgarmas deb tasdiqlaydi — kod matnida korxona nomi baribir
   * o'zgarmas (Eskiz, 2026-12-03). Korxona nomi o'zgaruvchan bo'lgan
   * (buyurtma) namunalar bu yo'ldan O'TMAYDI — ular kabinetdan, izoh bilan.
   * Faqat bizning namuna — erkin matn Eskiz'ga ketmaydi.
   */
  async submit(text: string): Promise<void> {
    const want = normalizeTemplateText(text);
    const sample = (await this.allCodeSamples()).find(
      (s) => normalizeTemplateText(s.text) === want,
    );
    if (!sample || sample.vars.some((v) => v.kind === 'company')) {
      throw new BadRequestException(
        'Faqat kod SMS matnlarini Eskiz’ga yuborish mumkin.',
      );
    }
    await this.send(sample.text);
  }

  /**
   * Eskiz'da hali yo'q kod matnlarining hammasini yuboradi. Rad etilgani
   * qayta yuborilmaydi — o'sha matn yana rad etilardi (alohida, qo'lda).
   */
  async submitMissing(): Promise<{
    submitted: number;
    failed: { text: string; error: string }[];
  }> {
    const list = await this.templates(true);
    if (!list) throw notConfigured();
    const missing = (await this.allCodeSamples()).filter(
      (s) => !matchSample(s, list),
    );
    let submitted = 0;
    const failed: { text: string; error: string }[] = [];
    // Ketma-ket: Eskiz API'ni bir vaqtda ko'p so'rov bilan bosmaslik uchun.
    for (const s of missing) {
      try {
        await this.send(s.text);
        submitted += 1;
      } catch (err) {
        failed.push({
          text: s.text,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return { submitted, failed };
  }

  private async send(text: string): Promise<void> {
    const ok = await this.eskiz.submitTemplate(text);
    if (!ok) throw notConfigured();
    // Yangi shablon darhol ko'rinsin (va holati shundan hisoblansin).
    this.cache = null;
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

function notConfigured() {
  return new BadRequestException(
    'Eskiz sozlanmagan. Avval Platforma → SMS da email va API parolini saqlang.',
  );
}

function matchSample(sample: SmsSample, list: EskizTemplate[]) {
  const re = smsSamplePattern(sample);
  return matchEskizTemplateBy((t) => re.test(t), list);
}
