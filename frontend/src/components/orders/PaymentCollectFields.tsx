import { useState } from 'react';
import { Banknote, WalletCards } from 'lucide-react';
import { useFormContext } from 'react-hook-form';
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import { PaymentLeftoverChoiceForm } from '@/components/orders/PaymentLeftoverChoice';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import type { CompletePaymentFormData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';

export type PaymentCollectMode = 'collect' | 'none';

type Props = {
  /** To‘lanishi kerak bo‘lgan qoldiq. */
  remaining: number;
  /** Buyurtmada allaqachon kechilgan summa (limit shu bilan hisoblanadi). */
  alreadyWaivedAmount?: number;
  /** Naqd olinganda kassa topshirish izohi. */
  cashHandoverHint?: string;
  disabled?: boolean;
  /** Dialog ochilganda boshlang‘ich rejim. */
  defaultMode?: PaymentCollectMode;
  /**
   * Dialog ochilishi / sessiyasi — o‘zgaganda rejim defaultga qaytadi
   * (masalan `paymentOpen`).
   */
  sessionKey?: string | number | boolean;
};

/**
 * Mijozdan to‘lov: «Pul olindi» yoki «Pul olinmadi».
 * To‘lovsiz yakunlashda butun qoldiq qarz/kechish formasiga tushadi.
 */
export function PaymentCollectFields({
  remaining,
  alreadyWaivedAmount = 0,
  cashHandoverHint,
  disabled,
  defaultMode = 'collect',
  sessionKey,
}: Props) {
  const { t } = useTranslation();
  const { setValue, watch } = useFormContext<CompletePaymentFormData>();
  const [mode, setMode] = useState<PaymentCollectMode>(defaultMode);

  const lines = watch('lines') ?? [];
  const sumLines = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const leftover = Math.max(0, remaining - sumLines);
  const cashEntered = lines
    .filter((l) => l.paymentMethod === 'cash')
    .reduce((s, l) => s + (Number(l.amount) || 0), 0);

  // Dialog qayta ochilganda tanlovni boshlang‘ichga qaytarish.
  useOnValueChange(sessionKey ?? true, () => {
    setMode(defaultMode);
  });

  const selectMode = (next: PaymentCollectMode) => {
    if (disabled) return;
    setMode(next);
    if (next === 'none') {
      setValue('lines', [], { shouldValidate: true });
      return;
    }
    if (remaining > 0.01) {
      setValue(
        'lines',
        [
          {
            paymentMethod: 'cash',
            amount: String(remaining),
            receiptUrl: null,
          },
        ],
        { shouldValidate: true },
      );
      setValue('waiveAmount', '', { shouldValidate: true });
      setValue('waiveReason', '', { shouldValidate: true });
      setValue('debtDueAt', '');
    }
  };

  const options = [
    {
      id: 'collect' as const,
      icon: Banknote,
      title: t('payment.collect.modeCollect'),
      note: t('payment.collect.modeCollectHint'),
    },
    {
      id: 'none' as const,
      icon: WalletCards,
      title: t('payment.collect.modeNone'),
      note: t('payment.collect.modeNoneHint', {
        amount: formatMoney(remaining),
      }),
    },
  ] as const;

  return (
    <div className="space-y-4">
      {remaining > 0.01 ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {options.map(({ id, icon: Icon, title, note }) => {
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
                    ? 'border-primary bg-primary/6 shadow-sm ring-1 ring-primary'
                    : 'border-border/70 hover:border-border hover:bg-muted/35',
                  disabled && 'cursor-not-allowed opacity-50',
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
      ) : null}

      {mode === 'none' && remaining > 0.01 ? (
        <p className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-amber-100">
          {t('payment.collect.noneBanner', {
            amount: formatMoney(remaining),
          })}
        </p>
      ) : null}

      {mode === 'collect' && remaining > 0.01 ? (
        <div className="space-y-1.5">
          <label className="text-sm font-medium">
            {t('common.fields.paymentMethod')}
          </label>
          <TenderLinesInput
            value={lines}
            onChange={(next) =>
              setValue('lines', next, { shouldValidate: true })
            }
            remaining={remaining}
            disabled={disabled}
          />
        </div>
      ) : null}

      <PaymentLeftoverChoiceForm
        leftover={leftover}
        alreadyWaivedAmount={alreadyWaivedAmount}
        disabled={disabled}
      />

      {mode === 'collect' && cashEntered > 0.01 && cashHandoverHint ? (
        <p className="text-xs text-muted-foreground">{cashHandoverHint}</p>
      ) : null}
    </div>
  );
}
