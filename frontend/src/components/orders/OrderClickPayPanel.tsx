import { useEffect, useRef, useState } from 'react';
import { Loader2, QrCode } from 'lucide-react';
import {
  clickLinkLabelKey,
  type OnlineClickLinkLike,
} from '@/modules/payments/utils/click-link-state';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { ClickPayLinkBlock } from '@/components/orders/ClickPayLinkBlock';
import { useOrderClickCheckout } from '@/modules/company-click';
import { cn, formatMoney } from '@/lib/utils';

type OnlinePayMethod = 'click' | 'payme';

/** Xato summa: chegara ham, fokus halqasi ham qizil (yashil halqa uni bosmasin). */
const INVALID_INPUT =
  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20';

type Props = {
  orderId: string;
  /** Click uchun mavjud qoldiq (naqddan keyin). */
  remaining: number;
  disabled?: boolean;
  /** Olib kelish avansi — backend type ADVANCE. */
  asAdvance?: boolean;
  /**
   * Jami noma'lum — erkin summa (o‘lchashdan oldin avans).
   * `remaining` 0 bo‘lsa ham forma ochiq qoladi.
   */
  unbounded?: boolean;
  /** Allaqachon ochilgan PENDING havola (kartadan / qayta ochish). */
  existingPaymentUrl?: string | null;
  existingAmount?: string | number | null;
  existingPaymentId?: string | null;
  /** Serverdagi havolaning holati (mijoz ochganmi, hozir to'layaptimi). */
  existingLinkState?: OnlineClickLinkLike | null;
  /**
   * Avans dialogi: provayder tanlovi + summa (ota karta sarlavhasi alohida).
   */
  simple?: boolean;
  /**
   * Ochiq Click havolasi bor/yo‘q — naqd/qarz pastini qulflash uchun.
   * Yaratilganda / bekor yoki to‘lov kelganda chaqiriladi.
   */
  onPendingChange?: (pending: boolean) => void;
  /** Mijoz raqami — SMS havola to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
};

/**
 * Onlayn to‘lov: Click / Payme tanlovi + havola/QR.
 * Payme hozircha «tez kunda».
 * `simple` — avans: faqat Click, tanlovsiz.
 */
export function OrderClickPayPanel({
  orderId,
  remaining,
  disabled,
  asAdvance,
  unbounded = false,
  existingPaymentUrl,
  existingAmount,
  existingPaymentId,
  existingLinkState,
  simple = false,
  onPendingChange,
  customerPhone,
}: Props) {
  const { t } = useTranslation();
  const checkout = useOrderClickCheckout();
  // Payme hali ulanmagan — usul har doim Click.
  const method: OnlinePayMethod = 'click';
  const [amount, setAmount] = useState('');
  const [paymentUrl, setPaymentUrl] = useState<string | null>(
    existingPaymentUrl ?? null,
  );
  const [linkAmount, setLinkAmount] = useState<string | number | null>(
    existingAmount ?? null,
  );
  const [linkPaymentId, setLinkPaymentId] = useState<string | null>(
    existingPaymentId ?? null,
  );
  /** Server PENDING bergan — keyin yo‘qolsa (to‘lov) lokal QR ni ham yopamiz. */
  const sawServerPending = useRef(Boolean(existingPaymentUrl));

  useEffect(() => {
    if (unbounded) {
      setAmount((prev) => prev);
      return;
    }
    // Avans summasi OLDINDAN TO'LDIRILMAYDI: avans qisman to'lov va faqat
    // ba'zi mijozdan olinadi — «hammasini oling» deb taklif qilish noto'g'ri.
    if (remaining > 0.01 && !asAdvance) {
      setAmount(String(Math.round(remaining)));
    } else {
      setAmount('');
    }
  }, [remaining, orderId, unbounded, asAdvance]);

  useEffect(() => {
    if (existingPaymentUrl) {
      sawServerPending.current = true;
      setPaymentUrl(existingPaymentUrl);
      setLinkAmount(existingAmount ?? null);
      setLinkPaymentId(existingPaymentId ?? null);
      return;
    }
    if (sawServerPending.current) {
      sawServerPending.current = false;
      setPaymentUrl(null);
      setLinkAmount(null);
      setLinkPaymentId(null);
    }
  }, [existingPaymentUrl, existingAmount, existingPaymentId]);

  useEffect(() => {
    onPendingChange?.(Boolean(paymentUrl));
  }, [paymentUrl, onPendingChange]);

  /** Qoldiqdan oshgan summa — maydon OSTIDA darhol aytiladi, tugma o'chadi.
   *  Ilgari faqat bosilganda burchakdagi toast chiqardi va oyna ochiq
   *  turganda u xira fon ostida ko'rinmasdi. */
  const amountNum = Number(amount);
  const overLimit =
    !unbounded && amount !== '' && amountNum > remaining + 0.01;
  const amountError = overLimit
    ? t('payment.clickOnline.amountTooHigh', {
        remaining: formatMoney(String(remaining)),
      })
    : null;

  const create = async () => {
    if (method !== 'click') {
      appToast.error(t('payment.clickOnline.paymeSoon'));
      return;
    }
    const n = Number(amount);
    if (!(n > 0)) {
      appToast.error(t('payment.clickOnline.amountRequired'));
      return;
    }
    if (!unbounded && n > remaining + 0.01) {
      appToast.error(
        t('payment.clickOnline.amountTooHigh', {
          remaining: formatMoney(String(remaining)),
        }),
      );
      return;
    }
    const res = await checkout.mutateAsync({
      orderId,
      amount: n,
      asAdvance: Boolean(asAdvance),
    });
    setPaymentUrl(res.paymentUrl);
    setLinkAmount(res.amount);
    setLinkPaymentId(res.paymentId);
    appToast.success('payment.clickOnline.created');
  };

  if (!(remaining > 0.01) && !unbounded && !paymentUrl) {
    return (
      <p className="rounded-lg border border-dashed border-border/70 px-3 py-2 text-xs text-muted-foreground">
        {t('payment.clickOnline.noRoom')}
      </p>
    );
  }

  if (paymentUrl) {
    return (
      <ClickPayLinkBlock
        statusLabel={
          // Holat faqat serverdagi O'SHA havolaga tegishli — xodim yangisini
          // yaratsa u oddiy «mijoz to'lashi kutilmoqda» bo'ladi.
          linkPaymentId &&
          linkPaymentId === existingPaymentId &&
          (existingLinkState?.inProgress || existingLinkState?.byCustomer)
            ? t(clickLinkLabelKey(existingLinkState, Boolean(asAdvance)))
            : null
        }
        paymentUrl={paymentUrl}
        amount={linkAmount}
        paymentId={linkPaymentId ?? undefined}
        orderId={orderId}
        asAdvance={asAdvance}
        compact={simple}
        customerPhone={customerPhone}
        onLinkSettled={(next) => {
          if (!next) {
            setPaymentUrl(null);
            setLinkAmount(null);
            setLinkPaymentId(null);
          } else {
            setPaymentUrl(next.paymentUrl);
            setLinkAmount(next.amount);
            setLinkPaymentId(next.paymentId);
          }
        }}
      />
    );
  }


  // Avans kartasi ichida: Click/Payme tanlovi + summa + havola.
  if (simple) {
    return (
      <div className="space-y-3">
        {/* Payme hali ulanmagan — «Tez kunda» varianti oynaning yarmini
            egallab, hech narsa bermasdi. Avansda faqat Click. */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium">
            {t('common.fields.paymentAmount')}
          </label>
          <MoneyInput
            value={amount}
            onChange={setAmount}
            disabled={disabled || checkout.isPending}
            placeholder={t('common.fields.paymentAmount')}
            className={cn('w-full', overLimit && INVALID_INPUT)}
            aria-invalid={overLimit}
          />
          {amountError ? (
            <p className="text-xs text-destructive">{amountError}</p>
          ) : null}
        </div>
        <Button
          type="button"
          className="w-full"
          disabled={
            disabled ||
            checkout.isPending ||
            (!unbounded && !(remaining > 0.01)) ||
            overLimit ||
            method !== 'click'
          }
          onClick={() => void create()}
        >
          {checkout.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <QrCode className="size-4" />
          )}
          {t('payment.clickOnline.createLink')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/4 p-3">
      <div className="flex items-start gap-2">
        <QrCode className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium">
            {asAdvance
              ? t('payment.clickOnline.advanceTitle')
              : t('payment.clickOnline.title')}
          </p>
          <p className="text-xs text-muted-foreground">
            {asAdvance && unbounded
              ? t('payment.clickOnline.advanceUnboundedHint')
              : asAdvance
                ? t('payment.clickOnline.advanceHint', {
                    remaining: formatMoney(String(remaining)),
                  })
                : t('payment.clickOnline.hint', {
                    remaining: formatMoney(String(remaining)),
                  })}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <MoneyInput
            value={amount}
            onChange={setAmount}
            disabled={disabled || checkout.isPending}
            placeholder={t('common.fields.paymentAmount')}
            className={cn('w-full sm:flex-1', overLimit && INVALID_INPUT)}
            aria-invalid={overLimit}
          />
          {/* Chegarali — oynada asosiy (yashil) tugma faqat pastda. */}
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={
              disabled ||
              checkout.isPending ||
              (!unbounded && !(remaining > 0.01)) ||
              overLimit ||
              method !== 'click'
            }
            onClick={() => void create()}
          >
            {checkout.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <QrCode className="size-4" />
            )}
            {t('payment.clickOnline.createLink')}
          </Button>
        </div>
        {amountError ? (
          <p className="text-xs text-destructive">{amountError}</p>
        ) : null}
      </div>
    </div>
  );
}
