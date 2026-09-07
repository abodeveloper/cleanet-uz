import {
  CalendarClock,
  Eraser,
  FileCheck,
  HandCoins,
  type LucideIcon,
} from 'lucide-react';
import { MoneyInput } from '@/components/ui/money-input';
import { WaiverTypePicker } from '@/components/payments/WaiverTypePicker';
import {
  useLeftoverWaiveUi,
  type LeftoverWaiveVariant,
} from '@/modules/payments/hooks/useLeftoverWaiveUi';
import type { ManualWaiverTypeId, WaiverTypeId } from '@/lib/waiver-types';
import { useTranslation } from '@/i18n';
import { formatMoney, cn } from '@/lib/utils';

const PRESET_ICONS: Record<string, LucideIcon> = {
  small: HandCoins,
  'all-waive': Eraser,
  'all-debt': CalendarClock,
};

function LeftoverPresetButton({
  title,
  description,
  icon: Icon,
  active,
  disabled,
  onClick,
  tone = 'default',
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  tone?: 'default' | 'amber';
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all disabled:opacity-50',
        active
          ? tone === 'amber'
            ? 'border-amber-500/50 bg-amber-50/80 ring-1 ring-amber-500/20 dark:bg-amber-950/25'
            : 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
          : 'border-border/60 bg-background hover:border-muted-foreground/30 hover:bg-muted/30',
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg',
          active
            ? tone === 'amber'
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
              : 'bg-primary/10 text-primary'
            : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium leading-snug">{title}</span>
        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
          {description}
        </span>
      </span>
    </button>
  );
}

export interface LeftoverWaiveFieldsProps {
  leftover: number;
  waiveAmount: string;
  onWaiveAmountChange: (value: string) => void;
  variant?: LeftoverWaiveVariant;
  waiveReason?: string;
  onWaiveReasonChange?: (value: string) => void;
  waiveType?: WaiverTypeId | '';
  onWaiveTypeChange?: (value: ManualWaiverTypeId) => void;
  debtDueAt?: string;
  onDebtDueAtChange?: (value: string) => void;
  debtDueLabel?: string;
  disabled?: boolean;
  typeError?: string;
  reasonError?: string;
}

/** Kechish/qarz bo'linishi — barcha to'lov oqimlarida bir xil UI. */
export function LeftoverWaiveFields({
  leftover,
  waiveAmount,
  onWaiveAmountChange,
  variant = 'order',
  waiveReason = '',
  onWaiveReasonChange,
  waiveType = '',
  onWaiveTypeChange,
  debtDueAt = '',
  onDebtDueAtChange,
  debtDueLabel,
  disabled,
  typeError,
  reasonError,
}: LeftoverWaiveFieldsProps) {
  const { t } = useTranslation();
  const ui = useLeftoverWaiveUi({ leftover, waiveAmount, variant });

  if (!ui.visible) return null;

  const applyPreset = (target: number, clearReason?: boolean) => {
    if (disabled) return;
    onWaiveAmountChange(target > 0.01 ? String(target) : '');
    if (clearReason) onWaiveReasonChange?.('');
  };

  const showDebtDue =
    ui.debt > 0.01 &&
    onDebtDueAtChange &&
    (variant === 'order' || variant === 'debt');

  return (
    <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <div>
        <p className="text-sm font-medium">
          {t('payment.leftover.title', { amount: formatMoney(leftover) })}
        </p>
        <p className="text-xs text-muted-foreground">{ui.hintText}</p>
      </div>

      {ui.needsApproval && ui.waive > 0.01 ? (
        <p className="rounded-lg border border-amber-500/40 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          {t('payment.leftover.approvalNotice', {
            amount: formatMoney(ui.waive),
          })}
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <div
          className={cn(
            'flex items-start gap-2.5 rounded-xl border px-3 py-2.5',
            ui.waive > 0.01
              ? 'border-primary/40 bg-primary/5'
              : 'border-border/60 bg-background',
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Eraser className="size-3.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {ui.needsApproval
                ? t('payment.leftover.willRequest')
                : t('payment.leftover.willWaive')}
            </span>
            <span className="block text-sm font-semibold tabular-nums">
              {formatMoney(ui.waive)}
            </span>
          </span>
        </div>
        <div
          className={cn(
            'flex items-start gap-2.5 rounded-xl border px-3 py-2.5',
            ui.debt > 0.01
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
              {formatMoney(ui.debt)}
            </span>
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          {t('payment.leftover.presetLabel')}
        </p>
        <div className="flex flex-col gap-2">
          {ui.presets.map((preset) => {
            const icon =
              preset.id === 'all-waive' && preset.tone === 'amber'
                ? FileCheck
                : (PRESET_ICONS[preset.id] ?? Eraser);
            return (
              <LeftoverPresetButton
                key={preset.id}
                title={preset.title}
                description={preset.description}
                icon={icon}
                active={preset.active}
                tone={preset.tone}
                disabled={disabled}
                onClick={() =>
                  applyPreset(preset.waiveTarget, preset.clearReason)
                }
              />
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">
          {t('payment.leftover.customAmountLabel')}
        </label>
        <MoneyInput
          value={waiveAmount}
          onChange={(raw) => {
            if (disabled) return;
            onWaiveAmountChange(raw);
          }}
          disabled={disabled}
          className={cn(ui.customActive && 'ring-1 ring-primary/30')}
          placeholder={t('payment.leftover.waiveCapHint', {
            max: formatMoney(ui.waiveCap),
          })}
        />
        {ui.exceeds ? (
          <p className="text-xs text-destructive">
            {t('waiver.exceeds', { max: formatMoney(ui.waiveCap) })}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t('payment.leftover.waiveCapHint', {
              max: formatMoney(ui.waiveCap),
            })}
          </p>
        )}
      </div>

      {onWaiveTypeChange && onWaiveReasonChange ? (
        <WaiverTypePicker
          waiveAmount={ui.waive}
          waiveType={waiveType}
          onWaiveTypeChange={onWaiveTypeChange}
          waiveReason={waiveReason}
          onWaiveReasonChange={onWaiveReasonChange}
          disabled={disabled}
          reasonMode={variant === 'debt' ? 'debt' : 'order'}
          typeError={typeError}
          reasonError={reasonError}
        />
      ) : null}

      {showDebtDue ? (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {debtDueLabel ??
              (variant === 'debt'
                ? t('customers.debt.dueDateHint')
                : t('orderDetail.paymentDialog.dueDateLabel'))}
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
