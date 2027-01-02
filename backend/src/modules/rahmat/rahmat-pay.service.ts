import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, MoreThan, Not, Or, Repository } from 'typeorm';
import { PaymentStatus } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Payment } from '../../entities/payment.entity';
import { companyBotDeepLink } from '../companies/company-telegram.util';
import {
  PaymentsService,
  type RahmatRefusal,
} from '../payments/payments.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  CompanyRahmatService,
  type CompanyRahmatConfig,
} from './company-rahmat.service';
import { RahmatClient } from './rahmat.client';
import {
  asText,
  buildRahmatInvoiceId,
  parseRahmatInvoiceId,
  toTiyin,
  verifyRahmatSign,
  type RahmatCallbackBody,
} from './rahmat.util';

const MINUTE = 60_000;
/** Hujjatdagi sukut muddati ham bir kun. Eskirsa — keyingi bosishda yangisi ochiladi. */
const INVOICE_TTL_MS = 24 * 60 * MINUTE;
/** Mijoz kartasini terib ulgursin: tugashiga oz qolgan hisob qayta ishlatilmaydi. */
const MIN_LEFT_MS = 15 * MINUTE;

export type RahmatOpenResult =
  { kind: 'redirect'; url: string } | { kind: 'paid' | 'gone' | 'unavailable' };

/** Mijoz Rahmat sahifasida ko'radigan rad sababi (pul unga qaytariladi). */
const REFUSAL_TEXT: Record<RahmatRefusal, string> = {
  not_found: 'To‘lov topilmadi',
  already_paid: 'Bu buyurtma allaqachon to‘langan',
  closed: 'Bu to‘lov so‘rovi endi amalda emas',
  amount: 'Buyurtma summasi o‘zgargan — havolani qaytadan oching',
};

@Injectable()
export class RahmatPayService {
  private readonly logger = new Logger(RahmatPayService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly payments: PaymentsService,
    private readonly settings: CompanyRahmatService,
    private readonly client: RahmatClient,
    private readonly platformSettings: PlatformSettingsService,
  ) {}

  /** Mijoz havolani bosdi: amaldagi hisobga yuboramiz, kerak bo'lsa yangisini ochamiz. */
  async open(paymentId: string): Promise<RahmatOpenResult> {
    const found = await this.findOwn(paymentId);
    if (!found) return { kind: 'gone' };
    if (found.status === PaymentStatus.COMPLETED) return { kind: 'paid' };
    if (found.status !== PaymentStatus.PENDING) return { kind: 'gone' };

    // Naqd olingan yoki narx o'zgargan bo'lishi mumkin — summa avval moslanadi.
    if ((await this.payments.reconcileClickLink(found.id)) === 'closed')
      return { kind: 'gone' };
    const payment = await this.findOwn(paymentId);
    if (!payment || payment.status !== PaymentStatus.PENDING)
      return { kind: 'gone' };
    if (isInvoiceUsable(payment))
      return { kind: 'redirect', url: payment.externalUrl! };

    const [cfg, base, company] = await Promise.all([
      this.settings.configFor(payment.companyId),
      this.platformSettings.getPublicApiBaseUrl(),
      this.companyRepo.findOne({
        where: { id: payment.companyId },
        select: ['id', 'telegramBotUsername'],
      }),
    ]);
    if (!cfg || !base) return { kind: 'unavailable' };

    try {
      const invoice = await this.client.createInvoice(cfg, {
        amount: toTiyin(payment.amount),
        invoiceId: buildRahmatInvoiceId(payment.id),
        callbackUrl: `${base}/rahmat/callback`,
        returnUrl: companyBotDeepLink(company?.telegramBotUsername),
        ttlSeconds: INVOICE_TTL_MS / 1000,
        item: {
          name: 'Tozalash xizmati',
          mxik: cfg.mxik,
          packageCode: cfg.packageCode,
          vat: cfg.vatPercent,
        },
      });
      const old = payment.externalUrl ? payment.externalId : null;
      // Faqat hali ochiq to'lovga: shu orada yopilgan bo'lsa raqami ustiga yozilmasin.
      await this.paymentRepo.update(
        {
          id: payment.id,
          status: PaymentStatus.PENDING,
          externalProvider: 'rahmat',
        },
        {
          externalId: invoice.uuid,
          externalUrl: invoice.checkoutUrl,
          externalAmount: payment.amount,
          externalExpiresAt: new Date(Date.now() + INVOICE_TTL_MS),
          externalCheckedAt: null,
        },
      );
      // Eski hisob ochiq qolsa ham pul yo'qolmaydi (xabarida rad etiladi), lekin
      // mijoz bekorga to'lab, qaytishini kutib o'tirmasin.
      if (old) void this.client.cancelInvoice(cfg, old);
      return { kind: 'redirect', url: invoice.checkoutUrl };
    } catch (err) {
      this.logger.error(
        `Rahmat hisobi ochilmadi: payment=${payment.id} ${String(err)}`,
      );
      return { kind: 'unavailable' };
    }
  }

  /**
   * Rahmat xabari — pul YECHILGANDAN keyin. `success: false` — Rahmat pulni
   * qaytaradi; kutilmagan xato otiladi (500) — u rad emas, takror kelishi mumkin.
   */
  async callback(
    body: RahmatCallbackBody,
  ): Promise<{ success: boolean; message?: string }> {
    const paymentId = parseRahmatInvoiceId(body?.invoice_id);
    const uuid = asText(body?.uuid);
    const tiyin = Number(asText(body?.amount) || NaN);
    const payment = paymentId ? await this.findOwn(paymentId) : null;
    const cfg = payment
      ? await this.settings.configFor(payment.companyId)
      : null;
    // Imzosiz so'rovga to'lov bor-yo'qligi aytilmaydi — hammasiga bitta javob.
    if (!payment || !cfg || !uuid || !verifyRahmatSign(body, cfg.secretKey)) {
      this.logger.warn(
        `Rahmat xabari rad etildi: invoice=${asText(body?.invoice_id).slice(0, 60)}`,
      );
      return { success: false, message: REFUSAL_TEXT.not_found };
    }
    if (!Number.isInteger(tiyin))
      return { success: false, message: REFUSAL_TEXT.amount };

    const res = await this.payments.settleRahmatPayment({
      paymentId: payment.id,
      uuid,
      tiyin,
    });
    if (res.ok) return { success: true };
    this.logger.warn(
      `Rahmat to'lovi qabul qilinmadi: payment=${payment.id} sabab=${res.reason}`,
    );
    return { success: false, message: REFUSAL_TEXT[res.reason] };
  }

  /**
   * Xabar yetib kelmagan yoki javobimiz yo'qolgan holatlarni Rahmat'dan so'rab
   * tuzatadi. Pul harakatini o'zi boshlamaydi: mos kelmasa belgilab, rahbarga ko'rsatadi.
   */
  async reconcile(
    now = new Date(),
  ): Promise<{ confirmed: number; issues: number; closed: number }> {
    const ago = (ms: number) => new Date(now.getTime() - ms);
    const stale = Or(IsNull(), LessThan(ago(10 * MINUTE)));
    const base = {
      externalProvider: 'rahmat',
      externalId: Not(IsNull()),
      externalIssue: IsNull(),
    };
    const [open, done, rejected] = await Promise.all([
      this.paymentRepo.find({
        where: {
          ...base,
          status: PaymentStatus.PENDING,
          externalCheckedAt: stale,
          externalExpiresAt: MoreThan(ago(INVOICE_TTL_MS)),
        },
        order: { externalCheckedAt: { direction: 'ASC', nulls: 'FIRST' } },
        take: 50,
      }),
      // Bir marta, xabardan 15 daqiqa keyin: javobimiz yetmagan bo'lsa Rahmat
      // pulni qaytargan, bizda esa «to'langan» bo'lib turardi.
      this.paymentRepo.find({
        where: {
          ...base,
          status: PaymentStatus.COMPLETED,
          externalCheckedAt: IsNull(),
          confirmedAt: LessThan(ago(15 * MINUTE)),
        },
        order: { confirmedAt: 'ASC' },
        take: 50,
      }),
      this.paymentRepo.find({
        where: {
          ...base,
          status: PaymentStatus.REJECTED,
          externalUrl: Not(IsNull()),
        },
        order: { externalExpiresAt: 'ASC' },
        take: 50,
      }),
    ]);

    const cfgs = new Map<string, CompanyRahmatConfig | null>();
    for (const id of new Set(
      [...open, ...done, ...rejected].map((p) => p.companyId),
    )) {
      cfgs.set(id, await this.settings.configFor(id));
    }
    let confirmed = 0;
    let issues = 0;
    let closed = 0;

    for (const p of open) {
      const cfg = cfgs.get(p.companyId);
      if (!cfg) continue;
      const status = await this.client.remoteStatus(cfg, p.externalId!);
      await this.paymentRepo.update(p.id, { externalCheckedAt: now });
      if (status !== 'paid') continue;
      const res = await this.payments.settleRahmatPayment({
        paymentId: p.id,
        uuid: p.externalId!,
        tiyin: toTiyin(p.externalAmount ?? p.amount),
      });
      if (res.ok) {
        confirmed += 1;
        continue;
      }
      issues += 1;
      await this.paymentRepo.update(p.id, { externalIssue: 'unmatched' });
    }
    for (const p of done) {
      const cfg = cfgs.get(p.companyId);
      if (!cfg) continue;
      const status = await this.client.remoteStatus(cfg, p.externalId!);
      if (status === null) continue;
      const reverted = status === 'reverted';
      if (reverted) issues += 1;
      await this.paymentRepo.update(p.id, {
        externalCheckedAt: now,
        ...(reverted ? { externalIssue: 'reverted' } : {}),
      });
    }
    for (const p of rejected) {
      const cfg = cfgs.get(p.companyId);
      const expired = !p.externalExpiresAt || p.externalExpiresAt <= now;
      if (
        !expired &&
        !(cfg && (await this.client.cancelInvoice(cfg, p.externalId!)))
      )
        continue;
      await this.paymentRepo.update(p.id, { externalUrl: null });
      closed += 1;
    }
    return { confirmed, issues, closed };
  }

  /** Rahbar ko'rishi kerak bo'lgan farqlar (sozlama sahifasi). */
  async issues(companyId: string) {
    const rows = await this.paymentRepo.find({
      where: {
        companyId,
        externalProvider: 'rahmat',
        externalIssue: In(['reverted', 'unmatched']),
        // To'lov buyurtmada qaytarilgan bo'lsa farq ham yopilgan.
        status: Not(PaymentStatus.REFUNDED),
      },
      relations: ['order'],
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return rows.map((p) => ({
      paymentId: p.id,
      orderId: p.orderId,
      orderNumber: p.order?.orderNumber ?? null,
      amount: p.externalAmount ?? p.amount,
      issue: p.externalIssue as 'reverted' | 'unmatched',
      createdAt: p.createdAt,
    }));
  }

  /** Rahbar hal qildi — ro'yxatdan chiqadi va qayta tekshirilmaydi. */
  async resolveIssue(
    companyId: string,
    paymentId: string,
  ): Promise<{ ok: true }> {
    await this.paymentRepo.update(
      {
        id: paymentId,
        companyId,
        externalIssue: In(['reverted', 'unmatched']),
      },
      { externalIssue: 'resolved' },
    );
    return { ok: true };
  }

  private findOwn(id: string): Promise<Payment | null> {
    return this.paymentRepo.findOne({
      where: { id, externalProvider: 'rahmat' },
    });
  }
}

/** Ochiq hisob shu summaga va muddati yetarlimi. */
export function isInvoiceUsable(
  p: Pick<
    Payment,
    'externalUrl' | 'externalAmount' | 'externalExpiresAt' | 'amount'
  >,
  now = Date.now(),
): boolean {
  return Boolean(
    p.externalUrl &&
    p.externalAmount != null &&
    toTiyin(p.externalAmount) === toTiyin(p.amount) &&
    p.externalExpiresAt &&
    p.externalExpiresAt.getTime() - now > MIN_LEFT_MS,
  );
}
