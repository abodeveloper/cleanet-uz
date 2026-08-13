import { useEffect, useState } from 'react';
import { CalendarClock, Eraser } from 'lucide-react';
import { useFormContext } from 'react-hook-form';
import { useWaiverSettings } from '@/modules/companies';
import type { CompletePaymentFormData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { formatMoney, cn } from '@/lib/utils';

export type LeftoverMode = 'debt' | 'waive';

interface PaymentLeftoverChoiceProps {
  /** To‘lovdan keyin qolgan summa. */
  leftover: number;
  /**
   * Buyurtmada allaqachon kechilgan summa.
   * Limit: (alreadyWaived + yangi) ≤ korxona maksimali.
   */
  alreadyWaivedAmount?: number;
  mode: LeftoverMode;
  onModeChange: (mode: LeftoverMode) => void;
  debtDueAt?: string;
  onDebtDueAtChange?: (value: string) => void;
  debtDueLabel?: string;
  waiveReason?: string;
  onWaiveReasonChange?: (value: string) => void;
}

/**
 * To‘lov qisman kiritilganda qoldiq uchun tanlov: qarzga qoldirish yoki kechish.
 * Kechish faqat yoqilgan va qoldiq (buyurtma bo‘yicha qolgan limitdan) oshmaganda.
 */
export function PaymentLeftoverChoice({
  leftover,
  alreadyWaivedAmount = 0,
  mode,
  onModeChange,
  debtDueAt = '',
  onDebtDueAtChange,
  debtDueLabel,
  waiveReason = '',
  onWaiveReasonChange,
}: PaymentLeftoverChoiceProps) {
  const { t } = useTranslation();
  const settings = useWaiverSettings();

  const orderRoom = Math.max(0, settings.maxAmount - alreadyWaivedAmount);
  const canWaiveFully =
    settings.enabled && leftover > 0.01 && leftover <= orderRoom + 0.01;

  const showReason =
    mode === 'waive' && leftover > settings.commentThreshold + 0.01;

  if (leftover <= 0.01) return null;

  const selectMode = (next: LeftoverMode) => {
    if (next === 'waive' && !canWaiveFully) return;
    onModeChange(next);
  };

  const options = [
    {
      id: 'debt' as const,
      icon: CalendarClock,
      title: t('payment.leftover.asDebt'),
      note: t('payment.leftover.asDebtHint'),
      disabled: false,
    },
    {
      id: 'waive' as const,
      icon: Eraser,
      title: t('payment.leftover.asWaiver'),
      note: canWaiveFully
        ? t('payment.leftover.asWaiverHint', {
            amount: formatMoney(leftover),
          })
        : settings.enabled
          ? t('payment.leftover.waiverTooLarge', {
              max: formatMoney(settings.maxAmount),
              room: formatMoney(orderRoom),
            })
          : t('payment.leftover.waiverDisabled'),
      disabled: !canWaiveFully,
    },
  ] as const;

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">
          {t('payment.leftover.title', { amount: formatMoney(leftover) })}
        </p>
        <p className="text-xs text-muted-foreground">
          {t('payment.leftover.choose')}
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map(({ id, icon: Icon, title, note, disabled }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => selectMode(id)}
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                active
                  ? 'border-primary bg-primary/[0.06] shadow-sm ring-1 ring-primary'
                  : 'border-border/70 hover:border-border hover:bg-muted/35',
                disabled &&
                  'cursor-not-allowed opacity-50 hover:border-border/70 hover:bg-transparent',
              )}
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 pt-0.5">
                <span className="block text-sm font-semibold text-foreground">
                  {title}
                </span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
                  {note}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {mode === 'debt' && onDebtDueAtChange && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {debtDueLabel ?? t('orderDetail.paymentDialog.dueDateLabel')}
          </label>
          <input
            type="datetime-local"
            value={debtDueAt}
            onChange={(e) => onDebtDueAtChange(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
      )}

      {mode === 'waive' && showReason && onWaiveReasonChange && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {t('waiver.reasonLabel')}
          </label>
          <textarea
            rows={2}
            value={waiveReason}
            onChange={(e) => onWaiveReasonChange(e.target.value)}
            placeholder={t('waiver.reasonPlaceholder')}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
      )}
    </div>
  );
}

/** react-hook-form to‘lov formasi uchun — waiveAmount / debtDueAt ni sinxronlaydi. */
export function PaymentLeftoverChoiceForm({
  leftover,
  alreadyWaivedAmount = 0,
}: {
  leftover: number;
  alreadyWaivedAmount?: number;
}) {
  const { setValue, watch } = useFormContext<CompletePaymentFormData>();
  const settings = useWaiverSettings();
  const [mode, setMode] = useState<LeftoverMode>('debt');

  const orderRoom = Math.max(0, settings.maxAmount - alreadyWaivedAmount);
  const canWaiveFully =
    settings.enabled && leftover > 0.01 && leftover <= orderRoom + 0.01;

  useEffect(() => {
    if (leftover <= 0.01) {
      setValue('waiveAmount', '', { shouldValidate: true });
      setValue('waiveReason', '', { shouldValidate: true });
      setMode('debt');
      return;
    }
    if (mode === 'waive' && canWaiveFully) {
      setValue('waiveAmount', String(leftover), { shouldValidate: true });
    } else {
      setValue('waiveAmount', '', { shouldValidate: true });
      setValue('waiveReason', '', { shouldValidate: true });
      if (mode === 'waive' && !canWaiveFully) setMode('debt');
    }
  }, [leftover, mode, canWaiveFully, setValue]);

  return (
    <PaymentLeftoverChoice
      leftover={leftover}
      alreadyWaivedAmount={alreadyWaivedAmount}
      mode={mode}
      onModeChange={setMode}
      debtDueAt={watch('debtDueAt') ?? ''}
      onDebtDueAtChange={(value) => setValue('debtDueAt', value)}
      waiveReason={watch('waiveReason') ?? ''}
      onWaiveReasonChange={(value) =>
        setValue('waiveReason', value, { shouldValidate: true })
      }
    />
  );
}
