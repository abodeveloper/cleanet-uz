import { Banknote, Smartphone } from 'lucide-react';
import { useFormContext, useFormState } from 'react-hook-form';
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import { ClickPayLinkBlock } from '@/components/orders/ClickPayLinkBlock';
import { defaultAdvanceTenderLines } from '@/components/orders/PaymentCollectFields';
import type { AdvanceLink } from '@/components/orders/use-online-advance';
import { OutcomeOptionGrid } from '@/components/follow-ups/OutcomeOptionGrid';
import { InfoCallout } from '@/components/common';
import { MoneyInput } from '@/components/ui/money-input';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import type { TenderLineData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { useCompanyBranding } from '@/modules/companies';
import { cn, formatMoney } from '@/lib/utils';
import type { AdvanceDialogMode } from '@/modules/payments';

export type AdvanceChannel = 'cash' | 'click';

export type AdvanceCollectFormData = {
  lines: TenderLineData[];
  /** Onlayn Click yoqilganda: tanlangan usul va BITTA summa maydoni. */
  channel?: AdvanceChannel;
  advanceAmount?: string;
};

type Props = {
  orderId: string;
  remaining: number;
  disabled?: boolean;
  cashHandoverHint?: string;
  sessionKey?: string | number | boolean;
  /**
   * `full` — «Naqd | Click» tanlovi; `cashOnly` — havola ochiq, faqat naqd;
   * `clickOnly` — naqd olingan, qolgani Click bilan (`resolveAdvanceActions`).
   */
  mode?: AdvanceDialogMode;
  /** Mijoz raqami — Click havolasini SMS bilan to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
  /** Shu oynada yaratilgan havola (`useOnlineAdvance`) — o'rnida QR bloki. */
  link?: AdvanceLink | null;
  onLinkChange?: (next: AdvanceLink | null) => void;
};

/**
 * Avans qabul qilish — avans faqat ba'zi mijozlardan olinadi, shuning
 * uchun summa OLDINDAN TO'LDIRILMAYDI: haydovchi o'zi yozadi.
 * Onlayn Click bo'lsa: summa qatori → «Avans qanday olinadi?» (Naqd |
 * Click kartalari) → BITTA summa maydoni → tanlangan usul nima qilishini
 * aytadigan izoh. Oynada BITTA asosiy tugma (`useOnlineAdvance`) — ilgari
 * panel ichida ikkinchi yashil tugma turardi.
 * Aralash avans — ketma-ket to'lovlar (`mode`).
 */
export function AdvanceCollectFields({
  orderId,
  remaining,
  disabled,
  cashHandoverHint,
  sessionKey,
  mode = 'full',
  customerPhone,
  link = null,
  onLinkChange,
}: Props) {
  const { t } = useTranslation();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const { control, setValue, watch, clearErrors } =
    useFormContext<AdvanceCollectFormData>();
  const { submitCount, errors } = useFormState({ control });

  const unbounded = !(remaining > 0.01);
  const lines = watch('lines') ?? [];
  const cashSum = lines
    .filter((l) => l.paymentMethod === 'cash')
    .reduce((s, l) => s + (Number(l.amount) || 0), 0);

  const channel: AdvanceChannel =
    mode === 'clickOnly' ? 'click' : mode === 'cashOnly' ? 'cash' : (watch('channel') ?? 'cash');
  const amount = watch('advanceAmount') ?? '';

  useOnValueChange(sessionKey ?? true, () => {
    setValue('channel', mode === 'clickOnly' ? 'click' : 'cash');
    setValue('advanceAmount', '');
    setValue('lines', defaultAdvanceTenderLines(remaining, onlineClick), {
      shouldValidate: true,
    });
  });

  if (onlineClick) {
    if (link) {
      return (
        <ClickPayLinkBlock
          paymentUrl={link.paymentUrl}
          amount={link.amount}
          paymentId={link.paymentId}
          orderId={orderId}
          asAdvance
          compact
          customerPhone={customerPhone}
          onLinkSettled={(next) => onLinkChange?.(next)}
        />
      );
    }

    // Yozilayotganda tekshiriladi — xato maydon TAGIDA, bosishdan oldin.
    const amountNum = Number(amount);
    const overLimit = !unbounded && amount !== '' && amountNum > remaining + 0.01;
    const submittedError =
      typeof errors.advanceAmount?.message === 'string'
        ? errors.advanceAmount.message
        : null;
    const amountError = overLimit
      ? t('payment.clickOnline.amountTooHigh', {
          remaining: formatMoney(String(remaining)),
        })
      : submittedError;

    return (
      <div className="space-y-4">
        {unbounded ? (
          <InfoCallout tone="warning">
            {t('tasks.driver.advanceUnknownTotalHint')}
          </InfoCallout>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3.5 py-2.5">
            <span className="text-sm text-muted-foreground">
              {mode === 'clickOnly'
                ? t('tasks.driver.advanceSummaryRest')
                : t('tasks.driver.advanceSummaryTotal')}
            </span>
            <span className="text-base font-semibold tabular-nums">
              {formatMoney(String(remaining))}
            </span>
          </div>
        )}

        {mode === 'full' ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {t('tasks.driver.advanceChannelLabel')}
            </p>
            <OutcomeOptionGrid<AdvanceChannel>
              value={channel}
              onChange={(v) => {
                setValue('channel', v);
                clearErrors('advanceAmount');
              }}
              options={[
                {
                  value: 'cash',
                  icon: Banknote,
                  tone: 'primary',
                  label: t('tasks.driver.advanceChannelCash'),
                },
                {
                  value: 'click',
                  icon: Smartphone,
                  tone: 'primary',
                  label: t('tasks.driver.advanceChannelClick'),
                },
              ]}
              columns={2}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="advance-amount">
            {t('tasks.driver.advanceAmountLabel')}
          </label>
          <MoneyInput
            id="advance-amount"
            value={amount}
            onChange={(v) => {
              setValue('advanceAmount', v);
              clearErrors('advanceAmount');
            }}
            disabled={disabled}
            placeholder="0"
            className={cn(
              'w-full',
              amountError &&
                'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
            )}
            aria-invalid={Boolean(amountError)}
          />
          {amountError ? (
            <p className="text-xs text-destructive">{amountError}</p>
          ) : null}
        </div>

        {/* Tanlangan usul NIMA qilishini aytadi: pul qayerga boradi va
            haydovchidan keyin nima kutiladi. */}
        {channel === 'click' ? (
          <InfoCallout
            tone="info"
            icon={Smartphone}
            title={t('tasks.driver.advanceClickNoteTitle')}
          >
            {t('tasks.driver.advanceClickNote')}
          </InfoCallout>
        ) : (
          <InfoCallout
            tone="info"
            icon={Banknote}
            title={t('tasks.driver.advanceCashNoteTitle')}
          >
            {t('tasks.driver.advanceCashNote')}
          </InfoCallout>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {unbounded ? (
        <p className="text-sm text-muted-foreground">
          {t('tasks.driver.advanceUnknownTotalHint')}
        </p>
      ) : null}
      <TenderLinesInput
        value={lines}
        onChange={(next) => setValue('lines', next, { shouldValidate: true })}
        remaining={unbounded ? 0 : remaining}
        unbounded={unbounded}
        disabled={disabled}
        methods={['cash', 'click']}
        allowPartial
        prefillLeftoverOnAdd={false}
        showReceiptErrors={submitCount > 0}
      />
      {cashSum > 0.01 && cashHandoverHint ? (
        <p className="text-xs text-muted-foreground">{cashHandoverHint}</p>
      ) : null}
    </div>
  );
}
