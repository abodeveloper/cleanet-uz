import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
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

/** Rahbarga ko'rinadigan farqlar (`payments.external_issue`). */
const OPEN_ISSUES = ['unconfirmed', 'reverted', 'unmatched'] as const;
/** To'langan, lekin Rahmat holatini aytmadi — farq emas, rahbarga ko'rinmaydi. */
const UNCHECKED = 'unchecked';
/** Holati bilinmagan to'lov shu oraliqda qayta so'raladi, shu muddatdan keyin to'xtaydi. */
const RECHECK_MS = 60 * MINUTE;
const RECHECK_FOR_MS = 7 * 24 * 60 * MINUTE;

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
   * Xabar yetib kelmagan yoki javobimiz yo'qolgan holatlarni topadi. Pulni O'ZI
   * yozmaydi: hujjatda javobsiz qolgan to'lov «muzlatiladi» deyilgan, so'rovda u
   * qanday ko'rinishi esa aytilmagan — belgilab, rahbarga ko'rsatiladi.
   */
  async reconcile(now = new Date()): Promise<{ issues: number }> {
    const ago = (ms: number) => new Date(now.getTime() - ms);
    const base = {
      externalProvider: 'rahmat',
      externalId: Not(IsNull()),
    };
    const paid = { ...base, status: PaymentStatus.COMPLETED };
    const [open, done] = await Promise.all([
      this.paymentRepo.find({
        where: {
          ...base,
          externalIssue: IsNull(),
          status: PaymentStatus.PENDING,
          externalCheckedAt: Or(IsNull(), LessThan(ago(10 * MINUTE))),
          externalExpiresAt: MoreThan(ago(INVOICE_TTL_MS)),
        },
        order: { externalCheckedAt: { direction: 'ASC', nulls: 'FIRST' } },
        take: 50,
      }),
      // Bir marta, to'langandan 15 daqiqa keyin: javobimiz yetmagan bo'lsa Rahmat
      // pulni qaytargan, bizda esa «to'langan» bo'lib turardi. Holati bilinmagani
      // `UNCHECKED` bo'lib navbat OXIRIGA o'tadi: ilgari belgisiz qolar, ellikta
      // yig'ilsa keyingi to'lovlar umuman tekshirilmasdi (2027-01-02).
      this.paymentRepo.find({
        where: [
          {
            ...paid,
            externalIssue: IsNull(),
            externalCheckedAt: IsNull(),
            confirmedAt: LessThan(ago(15 * MINUTE)),
          },
          {
            ...paid,
            externalIssue: UNCHECKED,
            externalCheckedAt: LessThan(ago(RECHECK_MS)),
            confirmedAt: MoreThan(ago(RECHECK_FOR_MS)),
          },
        ],
        order: {
          externalCheckedAt: { direction: 'ASC', nulls: 'FIRST' },
          confirmedAt: 'ASC',
        },
        take: 50,
      }),
    ]);
    const configOf = await this.configs([...open, ...done]);
    let issues = 0;
    for (const p of [...open, ...done]) {
      // Kalitlari o'chirilgan korxonaniki ham belgilanadi — navbatni to'smasin.
      const cfg = configOf.get(p.companyId);
      const remote = cfg
        ? await this.client.remoteStatus(cfg, p.externalId!)
        : null;
      let issue: string | null = null;
      if (p.status === PaymentStatus.COMPLETED) {
        if (remote === 'reverted') issue = 'reverted';
        else if (remote === null) issue = UNCHECKED;
      } else if (remote === 'paid') issue = 'unconfirmed';
      if (issue && issue !== UNCHECKED) issues += 1;
      // Holat sharti: shu orada xabar kelib to'lov yopilgan bo'lsa ustiga yozilmasin.
      await this.paymentRepo.update(
        { id: p.id, status: p.status },
        { externalCheckedAt: now, externalIssue: issue },
      );
    }
    return { issues };
  }

  /**
   * Kerak bo'lmay qolgan hisoblarni Rahmat'da yopadi: havola bekor qilingan yoki
   * summasi o'zgargan. Ochiq qolsa mijoz bekorga to'lab, pul qaytishini kutardi.
   */
  async closeStaleInvoices(now = new Date()): Promise<number> {
    const rows = await this.paymentRepo
      .createQueryBuilder('p')
      .where("p.external_provider = 'rahmat'")
      .andWhere('p.external_url IS NOT NULL')
      .andWhere(
        '(p.status = :rejected OR (p.status = :pending AND p.external_amount <> p.amount))',
        { rejected: PaymentStatus.REJECTED, pending: PaymentStatus.PENDING },
      )
      .orderBy('p.externalExpiresAt', 'ASC')
      .take(50)
      .getMany();
    const configOf = await this.configs(rows);
    let closed = 0;
    for (const p of rows) {
      const cfg = configOf.get(p.companyId);
      const expired = !p.externalExpiresAt || p.externalExpiresAt <= now;
      if (
        !expired &&
        !(cfg && (await this.client.cancelInvoice(cfg, p.externalId!)))
      ) {
        continue;
      }
      await this.paymentRepo.update(
        { id: p.id, externalId: p.externalId! },
        { externalUrl: null },
      );
      closed += 1;
    }
    return closed;
  }

  private async configs(rows: Payment[]) {
    const map = new Map<string, CompanyRahmatConfig | null>();
    for (const id of new Set(rows.map((p) => p.companyId))) {
      map.set(id, await this.settings.configFor(id));
    }
    return map;
  }

  /** Rahbar ko'rishi kerak bo'lgan farqlar (sozlama sahifasi). */
  async issues(companyId: string) {
    const rows = await this.paymentRepo.find({
      where: {
        companyId,
        externalProvider: 'rahmat',
        externalIssue: In([...OPEN_ISSUES]),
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
      issue: p.externalIssue as (typeof OPEN_ISSUES)[number],
      createdAt: p.createdAt,
    }));
  }

  /**
   * «To'langan deb yozish»: rahbar tasdiqladi. Avval Rahmat'dan qayta so'raladi —
   * ro'yxat ochilganidan beri pul mijozga qaytgan bo'lishi mumkin.
   */
  async confirmIssue(
    companyId: string,
    paymentId: string,
  ): Promise<{ ok: true }> {
    const p = await this.paymentRepo.findOne({
      where: { id: paymentId, companyId, externalIssue: 'unconfirmed' },
    });
    const cfg = p?.externalId ? await this.settings.configFor(companyId) : null;
    if (!p || !cfg) throw new NotFoundException('To‘lov topilmadi');
    if ((await this.client.remoteStatus(cfg, p.externalId!)) !== 'paid') {
      throw new BadRequestException(
        'Rahmat bu to‘lovni hozir tasdiqlamadi — Rahmat kabinetida tekshiring',
      );
    }
    const res = await this.payments.settleRahmatPayment({
      paymentId: p.id,
      uuid: p.externalId!,
      tiyin: toTiyin(p.externalAmount ?? p.amount),
    });
    if (res.ok) return { ok: true };
    await this.paymentRepo.update(p.id, { externalIssue: 'unmatched' });
    throw new BadRequestException(
      'Buyurtmada bu summa endi kerak emas — pulni Rahmat kabinetida mijozga qaytaring',
    );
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
        externalIssue: In([...OPEN_ISSUES]),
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
