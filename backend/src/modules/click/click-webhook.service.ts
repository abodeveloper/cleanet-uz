import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import type { SmsTopup } from '../../entities/sms-topup.entity';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { PaymentsService } from '../payments/payments.service';
import { CompanyClickService } from './company-click.service';
import {
  amountsMatch,
  ClickError,
  decodeClickTransParam,
  verifyClickSign,
  type ClickAction,
} from './click.util';
import {
  PaymentStatus,
  SubscriptionInvoiceStatus,
} from '../../common/enums';
import type { Payment } from '../../entities/payment.entity';
import type { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';

export type ClickWebhookBody = {
  click_trans_id?: string | number;
  service_id?: string | number;
  click_paydoc_id?: string | number;
  merchant_trans_id?: string;
  merchant_prepare_id?: string | number;
  amount?: string | number;
  action?: string | number;
  error?: string | number;
  error_note?: string;
  sign_time?: string;
  sign_string?: string;
};

export type ClickWebhookResponse = {
  click_trans_id: number | string;
  merchant_trans_id: string;
  merchant_prepare_id?: number | string;
  merchant_confirm_id?: number | string;
  error: number;
  error_note: string;
};

type ClickTarget =
  | { kind: 'payment'; payment: Payment; secretKey: string; serviceId: string }
  | {
      kind: 'subscription';
      invoice: SubscriptionInvoice;
      secretKey: string;
      serviceId: string;
    }
  | {
      /** Korxona SMS balansini to'ldirish — platformaning Click hisobi. */
      kind: 'sms_topup';
      topup: SmsTopup;
      secretKey: string;
      serviceId: string;
    };

/**
 * Click SHOP API Prepare (0) / Complete (1).
 * Avval tenant to‘lov, keyin platforma obuna invoice.
 */
@Injectable()
export class ClickWebhookService {
  private readonly logger = new Logger(ClickWebhookService.name);

  constructor(
    private readonly platform: PlatformSettingsService,
    @Inject(forwardRef(() => SubscriptionsService))
    private readonly subscriptions: SubscriptionsService,
    @Inject(forwardRef(() => PaymentsService))
    private readonly payments: PaymentsService,
    private readonly companyClick: CompanyClickService,
    private readonly smsBalance: SmsBalanceService,
  ) {}

  async handle(body: ClickWebhookBody): Promise<ClickWebhookResponse> {
    const action = Number(body.action) as ClickAction;
    const clickTransId = body.click_trans_id ?? '';
    // XOM qiymat — imzo ham, javobdagi `merchant_trans_id` ham Click AYNAN
    // nima yuborgan bo'lsa shu bo'yicha ketadi. Dekodlangani faqat QIDIRUV
    // uchun: imzo o'zgartirilgan qiymat ustida hisoblansa har doim yiqilardi.
    const transParam = String(body.merchant_trans_id ?? '');
    const invoiceId = decodeClickTransParam(transParam);
    const amount = String(body.amount ?? '');
    const signTime = String(body.sign_time ?? '');
    const signString = String(body.sign_string ?? '');
    const serviceIdRaw = String(body.service_id ?? '');
    const merchantPrepareId = body.merchant_prepare_id;

    this.logger.log(
      `Click webhook: action=${action} trans=${transParam} id=${invoiceId ?? '—'} amount=${amount} service=${serviceIdRaw}`,
    );

    const base = {
      click_trans_id: clickTransId,
      merchant_trans_id: transParam,
    };

    if (action !== 0 && action !== 1) {
      return {
        ...base,
        error: ClickError.ACTION_NOT_FOUND,
        error_note: 'Action not found',
      };
    }

    if (!invoiceId) {
      this.logger.warn(`Click: noto'g'ri merchant_trans_id=${transParam}`);
      return {
        ...base,
        error: ClickError.USER_NOT_FOUND,
        error_note: 'Invoice not found',
      };
    }

    const target = await this.resolveTarget(invoiceId, serviceIdRaw);
    if (!target) {
      return {
        ...base,
        error: ClickError.USER_NOT_FOUND,
        error_note: 'Invoice not found',
      };
    }

    if (String(target.serviceId) !== serviceIdRaw) {
      return {
        ...base,
        error: ClickError.REQUEST_ERROR,
        error_note: 'Invalid service_id',
      };
    }

    const signOk = verifyClickSign(
      {
        clickTransId: String(clickTransId),
        serviceId: String(target.serviceId),
        secretKey: target.secretKey,
        merchantTransId: transParam,
        amount,
        action,
        signTime,
        merchantPrepareId: action === 1 ? merchantPrepareId : undefined,
      },
      signString,
    );
    if (!signOk) {
      this.logger.warn(`Click imzo xato: id=${invoiceId}`);
      return {
        ...base,
        error: ClickError.SIGN_CHECK_FAILED,
        error_note: 'Sign check failed',
      };
    }

    if (target.kind === 'payment') {
      if (action === 0) {
        return this.preparePayment({
          clickTransId,
          merchantTransId: transParam,
          amount,
          payment: target.payment,
        });
      }
      return this.completePayment({
        clickTransId,
        merchantTransId: transParam,
        amount,
        merchantPrepareId,
        clickError: Number(body.error ?? 0),
        payment: target.payment,
      });
    }

    if (target.kind === 'sms_topup') {
      return action === 0
        ? this.prepareSmsTopup({ clickTransId, merchantTransId: transParam, topup: target.topup, amount })
        : this.completeSmsTopup({
            clickTransId,
            merchantTransId: transParam,
            topupId: target.topup.id,
            amount,
            merchantPrepareId,
            clickError: Number(body.error ?? 0),
          });
    }

    if (action === 0) {
      return this.prepareSubscription({
        clickTransId,
        merchantTransId: transParam,
        invoiceId,
        amount,
      });
    }
    return this.completeSubscription({
      clickTransId,
      merchantTransId: transParam,
      invoiceId,
      amount,
      merchantPrepareId,
      clickError: Number(body.error ?? 0),
    });
  }

  private async resolveTarget(
    merchantTransId: string,
    serviceIdRaw: string,
  ): Promise<ClickTarget | null> {
    const payment = await this.payments.findClickPayment(merchantTransId);
    if (payment) {
      const cfg = await this.companyClick.getConfigForCompany(
        payment.companyId,
      );
      if (!cfg.enabled || !cfg.secretKey || !cfg.serviceId) {
        this.logger.warn(
          `Click payment: korxona sozlanmagan company=${payment.companyId}`,
        );
        return null;
      }
      return {
        kind: 'payment',
        payment,
        secretKey: cfg.secretKey,
        serviceId: cfg.serviceId,
      };
    }

    const invoice =
      (await this.subscriptions.findClickInvoice(merchantTransId)) ??
      (await this.subscriptions.findClickPendingInvoice(merchantTransId));
    if (!invoice) {
      // Uchinchi tur — korxona SMS balansini to'ldirish (platforma hisobi).
      const topup = await this.smsBalance.findTopup(merchantTransId);
      if (!topup) return null;
      const pc = await this.platform.getClickConfig();
      if (!pc.enabled || !pc.secretKey || !pc.serviceId) {
        this.logger.warn('Click SMS to‘ldirish: platforma sozlanmagan');
        return null;
      }
      return { kind: 'sms_topup', topup, secretKey: pc.secretKey, serviceId: String(pc.serviceId) };
    }

    const cfg = await this.platform.getClickConfig();
    if (!cfg.enabled || !cfg.secretKey || !cfg.serviceId) {
      this.logger.warn('Click subscription: platforma sozlanmagan');
      return null;
    }
    // service_id mos kelmasa ham target qaytaramiz — yuqorida xato beriladi.
    void serviceIdRaw;
    return {
      kind: 'subscription',
      invoice,
      secretKey: cfg.secretKey,
      serviceId: String(cfg.serviceId),
    };
  }

  private async preparePayment(input: {
    clickTransId: string | number;
    merchantTransId: string;
    amount: string;
    payment: Payment;
  }): Promise<ClickWebhookResponse> {
    if (input.payment.status !== PaymentStatus.PENDING) {
      if (input.payment.status === PaymentStatus.COMPLETED) {
        return {
          click_trans_id: input.clickTransId,
          merchant_trans_id: input.merchantTransId,
          merchant_prepare_id: input.payment.externalPrepareId ?? undefined,
          error: ClickError.ALREADY_PAID,
          error_note: 'Already paid',
        };
      }
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Payment not pending',
      };
    }

    if (!amountsMatch(input.payment.amount, input.amount)) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        error: ClickError.INVALID_AMOUNT,
        error_note: 'Incorrect parameter amount',
      };
    }

    // Havola buyurtmaga mos emas (naqd olingan, narx kamaygan, buyurtma
    // yopilgan yoki bekor) — ORTIQCHA TO'LOV bo'lmasin. Havola qoldiqqa
    // kamaytiriladi yoki yopiladi va SHU to'lov rad etiladi; mijoz botdan
    // amaldagi havolani oladi. Ilgari faqat «summa havoladagiga tengmi»
    // tekshirilardi va himoya 60 daqiqalik muddatga tayanardi.
    if ((await this.payments.reconcileClickLink(input.payment.id)) !== 'ok') {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        error: ClickError.TRANSACTION_CANCELLED,
        error_note: 'Payment no longer payable',
      };
    }

    const prepareId = await this.payments.markClickPrepared(
      input.payment.id,
      String(input.clickTransId),
    );

    return {
      click_trans_id: input.clickTransId,
      merchant_trans_id: input.merchantTransId,
      merchant_prepare_id: prepareId,
      error: ClickError.SUCCESS,
      error_note: 'Success',
    };
  }

  private async completePayment(input: {
    clickTransId: string | number;
    merchantTransId: string;
    amount: string;
    merchantPrepareId: string | number | undefined;
    clickError: number;
    payment: Payment;
  }): Promise<ClickWebhookResponse> {
    if (input.clickError < 0) {
      await this.payments.cancelClickPending(input.payment.id);
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: input.clickError,
        error_note: 'Transaction cancelled',
      };
    }

    if (input.payment.status === PaymentStatus.COMPLETED) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        merchant_confirm_id:
          input.payment.externalPrepareId ?? input.payment.id,
        error: ClickError.SUCCESS,
        error_note: 'Success',
      };
    }

    if (input.payment.status !== PaymentStatus.PENDING) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Payment not pending',
      };
    }

    if (input.payment.externalPrepareId == null) {
      this.logger.warn(
        `Click complete: Prepare yo'q — payment=${input.payment.id}`,
      );
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Transaction not prepared',
      };
    }

    if (
      String(input.payment.externalPrepareId) !==
      String(input.merchantPrepareId ?? '')
    ) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Prepare id mismatch',
      };
    }

    if (!amountsMatch(input.payment.amount, input.amount)) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.INVALID_AMOUNT,
        error_note: 'Incorrect parameter amount',
      };
    }

    try {
      await this.payments.confirmClickPayment(
        input.payment.id,
        String(input.clickTransId),
      );
    } catch (err) {
      this.logger.error(
        `Click complete failed: ${input.payment.id}`,
        err instanceof Error ? err.stack : String(err),
      );
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.UPDATE_FAILED,
        error_note: 'Failed to update payment',
      };
    }

    return {
      click_trans_id: input.clickTransId,
      merchant_trans_id: input.merchantTransId,
      merchant_prepare_id: input.merchantPrepareId,
      merchant_confirm_id: input.merchantPrepareId ?? input.payment.id,
      error: ClickError.SUCCESS,
      error_note: 'Success',
    };
  }

  private async prepareSubscription(input: {
    clickTransId: string | number;
    /** Click yuborgan xom qiymat — javobda aynan shu qaytadi. */
    merchantTransId: string;
    /** Bizdagi invoice UUID'i — qidiruv shu bo'yicha. */
    invoiceId: string;
    amount: string;
  }): Promise<ClickWebhookResponse> {
    const invoice = await this.subscriptions.findClickPendingInvoice(
      input.invoiceId,
    );
    if (!invoice) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        error: ClickError.USER_NOT_FOUND,
        error_note: 'Invoice not found',
      };
    }

    if (!amountsMatch(invoice.amount, input.amount)) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        error: ClickError.INVALID_AMOUNT,
        error_note: 'Incorrect parameter amount',
      };
    }

    const prepareId = await this.subscriptions.markClickPrepared(
      invoice.id,
      String(input.clickTransId),
    );

    return {
      click_trans_id: input.clickTransId,
      merchant_trans_id: input.merchantTransId,
      merchant_prepare_id: prepareId,
      error: ClickError.SUCCESS,
      error_note: 'Success',
    };
  }

  private async completeSubscription(input: {
    clickTransId: string | number;
    /** Click yuborgan xom qiymat — javobda aynan shu qaytadi. */
    merchantTransId: string;
    /** Bizdagi invoice UUID'i — qidiruv shu bo'yicha. */
    invoiceId: string;
    amount: string;
    merchantPrepareId: string | number | undefined;
    clickError: number;
  }): Promise<ClickWebhookResponse> {
    const invoice = await this.subscriptions.findClickInvoice(
      input.invoiceId,
    );
    if (!invoice) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.USER_NOT_FOUND,
        error_note: 'Invoice not found',
      };
    }

    if (input.clickError < 0) {
      await this.subscriptions.cancelClickPending(
        invoice.id,
        `Click error ${input.clickError}`,
      );
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: input.clickError,
        error_note: 'Transaction cancelled',
      };
    }

    if (invoice.status === SubscriptionInvoiceStatus.PAID) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        merchant_confirm_id: invoice.externalPrepareId ?? invoice.id,
        error: ClickError.SUCCESS,
        error_note: 'Success',
      };
    }

    if (invoice.status !== SubscriptionInvoiceStatus.PENDING) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Invoice not pending',
      };
    }

    if (invoice.externalPrepareId == null) {
      this.logger.warn(`Click complete: Prepare yo'q — invoice=${invoice.id}`);
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Transaction not prepared',
      };
    }

    if (
      String(invoice.externalPrepareId) !== String(input.merchantPrepareId ?? '')
    ) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.TRANSACTION_NOT_FOUND,
        error_note: 'Prepare id mismatch',
      };
    }

    if (!amountsMatch(invoice.amount, input.amount)) {
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.INVALID_AMOUNT,
        error_note: 'Incorrect parameter amount',
      };
    }

    try {
      await this.subscriptions.confirmClickPayment(
        invoice.id,
        String(input.clickTransId),
      );
    } catch (err) {
      this.logger.error(
        `Click complete failed: ${invoice.id}`,
        err instanceof Error ? err.stack : String(err),
      );
      return {
        click_trans_id: input.clickTransId,
        merchant_trans_id: input.merchantTransId,
        merchant_prepare_id: input.merchantPrepareId,
        error: ClickError.UPDATE_FAILED,
        error_note: 'Failed to update invoice',
      };
    }

    return {
      click_trans_id: input.clickTransId,
      merchant_trans_id: input.merchantTransId,
      merchant_prepare_id: input.merchantPrepareId,
      merchant_confirm_id: input.merchantPrepareId ?? invoice.id,
      error: ClickError.SUCCESS,
      error_note: 'Success',
    };
  }

  private async prepareSmsTopup(input: {
    clickTransId: string | number;
    merchantTransId: string;
    topup: SmsTopup;
    amount: string;
  }): Promise<ClickWebhookResponse> {
    const base = { click_trans_id: input.clickTransId, merchant_trans_id: input.merchantTransId };
    if (input.topup.status === 'paid') {
      return { ...base, error: ClickError.ALREADY_PAID, error_note: 'Already paid' };
    }
    if (input.topup.status !== 'pending') {
      return { ...base, error: ClickError.TRANSACTION_CANCELLED, error_note: 'Transaction cancelled' };
    }
    if (!amountsMatch(input.topup.amount, input.amount)) {
      return { ...base, error: ClickError.INVALID_AMOUNT, error_note: 'Incorrect parameter amount' };
    }
    const prepareId = await this.smsBalance.markClickPrepared(input.topup.id, String(input.clickTransId));
    return { ...base, merchant_prepare_id: prepareId, error: ClickError.SUCCESS, error_note: 'Success' };
  }

  private async completeSmsTopup(input: {
    clickTransId: string | number;
    merchantTransId: string;
    topupId: string;
    amount: string;
    merchantPrepareId: string | number | undefined;
    clickError: number;
  }): Promise<ClickWebhookResponse> {
    const base = {
      click_trans_id: input.clickTransId,
      merchant_trans_id: input.merchantTransId,
      merchant_prepare_id: input.merchantPrepareId,
    };
    const topup = await this.smsBalance.findTopup(input.topupId);
    if (!topup) return { ...base, error: ClickError.USER_NOT_FOUND, error_note: 'Invoice not found' };
    if (input.clickError < 0) {
      await this.smsBalance.cancelClickPending(topup.id, `Click error ${input.clickError}`);
      return { ...base, error: input.clickError, error_note: 'Transaction cancelled' };
    }
    if (topup.status === 'paid') {
      return { ...base, merchant_confirm_id: topup.externalPrepareId ?? topup.id, error: ClickError.SUCCESS, error_note: 'Success' };
    }
    if (topup.status !== 'pending' || topup.externalPrepareId == null) {
      return { ...base, error: ClickError.TRANSACTION_NOT_FOUND, error_note: 'Transaction not prepared' };
    }
    if (String(topup.externalPrepareId) !== String(input.merchantPrepareId ?? '')) {
      return { ...base, error: ClickError.TRANSACTION_NOT_FOUND, error_note: 'Prepare id mismatch' };
    }
    if (!amountsMatch(topup.amount, input.amount)) {
      return { ...base, error: ClickError.INVALID_AMOUNT, error_note: 'Incorrect parameter amount' };
    }
    try {
      await this.smsBalance.confirmClickTopup(topup.id, String(input.clickTransId));
    } catch (err) {
      this.logger.error(`Click SMS to'ldirish yiqildi: ${topup.id}`, err instanceof Error ? err.stack : String(err));
      return { ...base, error: ClickError.UPDATE_FAILED, error_note: 'Failed to update invoice' };
    }
    return { ...base, merchant_confirm_id: input.merchantPrepareId ?? topup.id, error: ClickError.SUCCESS, error_note: 'Success' };
  }
}
