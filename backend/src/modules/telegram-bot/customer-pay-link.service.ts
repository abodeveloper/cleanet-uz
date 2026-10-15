import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PaymentStatus,
  PaymentType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { Payment } from '../../entities/payment.entity';
import { CompanyClickService } from '../click/company-click.service';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { TelegramApiService } from './telegram-api.service';
import { CUSTOMER_COPY } from './telegram-customer-copy';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';
import { withBotLocale } from './telegram-locale';
import { formatSom } from './telegram-order-format';

/** Callback: `cpay:<orderId>` — 41 bayt, chegaradan (64) ancha past. */
export const PAY_REQUEST_CALLBACK_PREFIX = 'cpay:';

/** Faqat O'ZIGA tayinlangan buyurtmada yubora oladigan rollar. */
const ASSIGNED_ONLY_ROLES: UserRole[] = [
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];

export type BotShareUnavailable = 'no_bot' | 'not_linked' | 'not_pending';

/**
 * Xodim yaratgan Click havolasini mijozga KORXONA botida yuborish.
 *
 * Ilgari havola faqat xodimning ekranida (QR) turardi: mijoz uni skaner
 * qilishi yoki xodim messenjerda qo'lda yuborishi kerak edi. Bot esa
 * haydovchi so'ragan avansdan bexabar edi («Hisobim» faqat qadoqlangan
 * buyurtmani ko'rsatadi).
 *
 * Xabardagi tugma havolaning O'ZINI emas, BUYURTMANI olib yuradi
 * (`cpay:<orderId>`). Summani o'zgartirish YANGI to'lov yozuvi yaratadi va
 * eskisini almashtiradi — URL tugmasi bo'lsa eski xabar eskirgan summaga
 * olib borardi. Bosilganda bot AMALDAGI havolani topadi; yo'q bo'lsa
 * «to'langan» yoki «so'rov amalda emas» deydi.
 *
 * Avtomatik YUBORILMAYDI — xodim summani mijoz bilan kelishib, o'zi
 * bosadi. Ruxsat havola yaratish bilan bir xil (haydovchi — faqat o'ziga
 * tayinlangan buyurtmada).
 */
@Injectable()
export class CustomerPayLinkService {
  constructor(
    private readonly tenantService: TenantService,
    private readonly api: TelegramApiService,
    private readonly companyClick: CompanyClickService,
    private readonly flow: TelegramCustomerFlowService,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  // ─── Xodim tomoni ───────────────────────────────────────────────────

  /** Tugmani ko'rsatish kerakmi — bajarib bo'lmaydigan tugma chizilmasin. */
  async status(
    paymentId: string,
    actor: AuthUser,
  ): Promise<{ available: boolean; reason: BotShareUnavailable | null }> {
    const ctx = await this.load(paymentId, actor);
    const reason = this.unavailableReason(ctx);
    return { available: reason === null, reason };
  }

  async send(paymentId: string, actor: AuthUser): Promise<{ sent: true }> {
    const ctx = await this.load(paymentId, actor);
    const reason = this.unavailableReason(ctx);
    if (reason === 'no_bot') {
      throw new BadRequestException('Korxona mijoz boti ulanmagan');
    }
    if (reason === 'not_linked') {
      throw new BadRequestException(
        'Mijoz korxona botiga ulanmagan — havolani SMS yoki nusxa orqali yuboring',
      );
    }
    if (reason === 'not_pending') {
      throw new BadRequestException('Havola amalda emas — yangisini oching');
    }

    const { payment, order, company } = ctx;
    const chatId = order.customer!.telegramChatId!;
    const locale = (await this.flow.storedLocale(chatId)) ?? 'uz';
    const ok = await withBotLocale(locale, () =>
      this.api.sendMessage(
        chatId,
        CUSTOMER_COPY.payRequest({
          orderNumber: order.orderNumber,
          amount: formatSom(payment.amount),
          advance: payment.type === PaymentType.ADVANCE,
          from: actor.fullName ?? null,
        }),
        {
          token: company.telegramBotToken!.trim(),
          replyMarkup: this.api.inlineKeyboard([
            [
              {
                text: CUSTOMER_COPY.payRequestBtn(),
                callback_data: `${PAY_REQUEST_CALLBACK_PREFIX}${order.id}`,
                style: 'success',
              },
            ],
          ]),
        },
      ),
    );
    if (!ok) {
      throw new BadRequestException(
        'Telegram xabarni qabul qilmadi — mijoz botni to‘xtatgan bo‘lishi mumkin',
      );
    }
    return { sent: true };
  }

  private async load(paymentId: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId, companyId },
    });
    if (!payment) throw new NotFoundException('To‘lov topilmadi');
    const order = await this.orderRepo.findOne({
      where: { id: payment.orderId, companyId },
      relations: ['customer'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    if (
      ASSIGNED_ONLY_ROLES.includes(actor.role as UserRole) &&
      ![order.driverId, order.deliveryDriverId, order.onSiteWasherId].includes(
        actor.userId,
      )
    ) {
      throw new ForbiddenException('Bu buyurtma sizga tayinlanmagan');
    }
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'telegramBotToken', 'telegramBotUsername'],
    });
    return { payment, order, company: company! };
  }

  private unavailableReason(ctx: {
    payment: Payment;
    order: Order;
    company: Company;
  }): BotShareUnavailable | null {
    if (!companyHasCustomerBot(ctx.company)) return 'no_bot';
    if (!ctx.order.customer?.telegramChatId) return 'not_linked';
    if (
      ctx.payment.status !== PaymentStatus.PENDING ||
      ctx.payment.externalProvider !== 'click'
    ) {
      return 'not_pending';
    }
    return null;
  }

  // ─── Mijoz tomoni (korxona boti) ────────────────────────────────────

  /**
   * Mijoz `cpay:<orderId>` ni bosdi: AMALDAGI Click havolasini beradi.
   * Faqat o'z buyurtmasi; havola yangi yaratilmaydi — summani xodim
   * kelishgan, mijoz uni o'zgartira olmaydi.
   */
  async handleCustomerTap(
    chatId: string,
    orderId: string,
    customer: Customer | null,
    companyId: string,
  ): Promise<void> {
    const order = customer
      ? await this.orderRepo.findOne({
          where: { id: orderId, companyId, customerId: customer.id },
        })
      : null;
    if (!order) {
      await this.api.sendMessage(chatId, CUSTOMER_COPY.payUnavailable());
      return;
    }
    const pending = await this.paymentRepo.findOne({
      where: {
        orderId: order.id,
        companyId,
        status: PaymentStatus.PENDING,
        externalProvider: 'click',
      },
      order: { createdAt: 'DESC' },
    });
    const cfg = pending
      ? await this.companyClick.getConfigForCompany(companyId)
      : null;
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'telegramBotUsername'],
    });
    const bot = company?.telegramBotUsername?.trim().replace(/^@/, '');
    const url =
      pending && cfg
        ? this.companyClick.buildPaymentUrl({
            cfg,
            paymentId: pending.id,
            amount: pending.amount,
            returnUrl: bot ? `https://t.me/${bot}` : null,
          })
        : null;

    if (!pending || !url) {
      const remaining =
        Number(order.totalAmount) -
        Number(order.paidAmount) -
        Number(order.waivedAmount);
      const paid = Number(order.totalAmount) > 0.5 && remaining <= 0.5;
      await this.api.sendMessage(chatId, CUSTOMER_COPY.payRequestGone(paid));
      return;
    }
    await this.api.sendMessage(
      chatId,
      CUSTOMER_COPY.payLink(formatSom(pending.amount)),
      {
        replyMarkup: this.api.inlineKeyboard([
          [{ text: CUSTOMER_COPY.payOpen(), url, style: 'success' }],
        ]),
      },
    );
  }
}
