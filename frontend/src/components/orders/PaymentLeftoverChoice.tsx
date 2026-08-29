import { useEffect } from 'react';
import { CalendarClock, Eraser } from 'lucide-react';
import { useFormContext } from 'react-hook-form';
import { MoneyInput } from '@/components/ui/money-input';
import { useWaiverSettings } from '@/modules/companies';
import type { CompletePaymentFormData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { formatMoney, cn } from '@/lib/utils';

interface PaymentLeftoverChoiceProps {
  /** To‘lovdan keyin qolgan summa. */
  leftover: number;
  /**
   * Buyurtmada allaqachon kechilgan summa.
   * Limit: (alreadyWaived + yangi) ≤ korxona maksimali.
   */
  alreadyWaivedAmount?: number;
  waiveAmount: string;
  onWaiveAmountChange: (value: string) => void;
  debtDueAt?: string;
  onDebtDueAtChange?: (value: string) => void;
  debtDueLabel?: string;
  waiveReason?: string;
  onWaiveReasonChange?: (value: string) => void;
  disabled?: boolean;
}

/**
 * To‘lov qisman kiritilganda qoldiq: qisman kechish + qisman qarz.
 * Tezkor tugmalar («hammasini kechish» / «hammasini qarzga») — qisqa yo‘l,
 * asosiy rejim emas.
 */
export function PaymentLeftoverChoice({
  leftover,
  alreadyWaivedAmount = 0,
  waiveAmount,
  onWaiveAmountChange,
  debtDueAt = '',
  onDebtDueAtChange,
  debtDueLabel,
  waiveReason = '',
  onWaiveReasonChange,
  disabled,
}: PaymentLeftoverChoiceProps) {
  const { t } = useTranslation();
  const settings = useWaiverSettings();

  const orderRoom = Math.max(0, settings.maxAmount - alreadyWaivedAmount);
  const waiveCap = settings.enabled
    ? Math.min(leftover, orderRoom)
    : 0;
  const canWaiveAny = settings.enabled && waiveCap > 0.01;

  const waive = Math.min(Number(waiveAmount) || 0, waiveCap);
  const debt = Math.max(0, leftover - waive);

  const showReason = waive > settings.commentThreshold + 0.01;
  const exceeds = (Number(waiveAmount) || 0) > waiveCap + 0.01;

  if (leftover <= 0.01) return null;

  const setWaive = (raw: string) => {
    if (disabled || !canWaiveAny) return;
    onWaiveAmountChange(raw);
  };

  const waiveAll = () => {
    if (disabled || !canWaiveAny) return;
    onWaiveAmountChange(String(waiveCap));
  };

  const allToDebt = () => {
    if (disabled) return;
    onWaiveAmountChange('');
    onWaiveReasonChange?.('');
  };

  return (
    <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <div>
        <p className="text-sm font-medium">
          {t('payment.leftover.title', { amount: formatMoney(leftover) })}
        </p>
        <p className="text-xs text-muted-foreground">
          {canWaiveAny
            ? t('payment.leftover.splitHint')
            : settings.enabled
              ? t('payment.leftover.waiverTooLarge', {
                  max: formatMoney(settings.maxAmount),
                  room: formatMoney(orderRoom),
                })
              : t('payment.leftover.waiverDisabled')}
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div
          className={cn(
            'flex items-start gap-2.5 rounded-xl border px-3 py-2.5',
            waive > 0.01
              ? 'border-primary/40 bg-primary/5'
              : 'border-border/60 bg-background',
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Eraser className="size-3.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {t('payment.leftover.willWaive')}
            </span>
            <span className="block text-sm font-semibold tabular-nums">
              {formatMoney(waive)}
            </span>
          </span>
        </div>
        <div
          className={cn(
            'flex items-start gap-2.5 rounded-xl border px-3 py-2.5',
            debt > 0.01
              ? 'border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/25'
              : 'border-border/60 bg-background',
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <CalendarClock className="size-3.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {t('payment.leftover.willDebt')}
            </span>
            <span className="block text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-300">
              {formatMoney(debt)}
            </span>
          </span>
        </div>
      </div>

      {canWaiveAny ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              {t('payment.leftover.waiveAmountLabel')}
            </label>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <button
                type="button"
                disabled={disabled}
                onClick={waiveAll}
                className="text-xs text-primary hover:underline disabled:opacity-50"
              >
                {t('payment.leftover.waiveAll')}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={allToDebt}
                className="text-xs text-primary hover:underline disabled:opacity-50"
              >
                {t('payment.leftover.allToDebt')}
              </button>
            </div>
          </div>
          <MoneyInput
            value={waiveAmount}
            onChange={setWaive}
            disabled={disabled}
            placeholder={t('payment.leftover.waiveCapHint', {
              max: formatMoney(waiveCap),
            })}
          />
          {exceeds ? (
            <p className="text-xs text-destructive">
              {t('waiver.exceeds', { max: formatMoney(waiveCap) })}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('payment.leftover.waiveCapHint', {
                max: formatMoney(waiveCap),
              })}
            </p>
          )}
        </div>
      ) : null}

      {canWaiveAny && showReason && onWaiveReasonChange ? (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {t('waiver.reasonLabel')}
          </label>
          <textarea
            rows={2}
            value={waiveReason}
            disabled={disabled}
            onChange={(e) => onWaiveReasonChange(e.target.value)}
            placeholder={t('waiver.reasonPlaceholder')}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>
      ) : null}

      {debt > 0.01 && onDebtDueAtChange ? (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {debtDueLabel ?? t('orderDetail.paymentDialog.dueDateLabel')}
          </label>
          <input
            type="datetime-local"
            value={debtDueAt}
            disabled={disabled}
            onChange={(e) => onDebtDueAtChange(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
          />
        </div>
      ) : null}
    </div>
  );
}

/** react-hook-form to‘lov formasi uchun — waiveAmount / debtDueAt ni sinxronlaydi. */
export function PaymentLeftoverChoiceForm({
  leftover,
  alreadyWaivedAmount = 0,
  disabled,
}: {
  leftover: number;
  alreadyWaivedAmount?: number;
  disabled?: boolean;
}) {
  const { setValue, watch } = useFormContext<CompletePaymentFormData>();
  const settings = useWaiverSettings();

  const waiveAmount = watch('waiveAmount') ?? '';
  const orderRoom = Math.max(0, settings.maxAmount - alreadyWaivedAmount);
  const waiveCap = settings.enabled
    ? Math.min(leftover, orderRoom)
    : 0;

  // Qoldiq yoki limit o‘zgarsa kechishni qisqartirish; qarz 0 bo‘lsa muddatni tozalash.
  useEffect(() => {
    if (!settings.enabled || leftover <= 0.01 || waiveCap <= 0.01) {
      if ((Number(waiveAmount) || 0) > 0.01) {
        setValue('waiveAmount', '', { shouldValidate: true });
        setValue('waiveReason', '', { shouldValidate: true });
      }
      return;
    }
    const current = Number(waiveAmount) || 0;
    if (current > waiveCap + 0.01) {
      setValue('waiveAmount', String(waiveCap), { shouldValidate: true });
    }
  }, [
    leftover,
    waiveCap,
    settings.enabled,
    waiveAmount,
    setValue,
  ]);

  useEffect(() => {
    const waive = Math.min(Number(waiveAmount) || 0, waiveCap);
    const debt = Math.max(0, leftover - waive);
    if (debt <= 0.01) {
      setValue('debtDueAt', '');
    }
  }, [leftover, waiveAmount, waiveCap, setValue]);

  return (
    <PaymentLeftoverChoice
      leftover={leftover}
      alreadyWaivedAmount={alreadyWaivedAmount}
      waiveAmount={waiveAmount}
      onWaiveAmountChange={(value) =>
        setValue('waiveAmount', value, { shouldValidate: true })
      }
      debtDueAt={watch('debtDueAt') ?? ''}
      onDebtDueAtChange={(value) => setValue('debtDueAt', value)}
      waiveReason={watch('waiveReason') ?? ''}
      onWaiveReasonChange={(value) =>
        setValue('waiveReason', value, { shouldValidate: true })
      }
      disabled={disabled}
    />
  );
}
