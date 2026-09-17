import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useLeftoverWaiveUi } from '@/modules/payments/hooks/useLeftoverWaiveUi';
import type { LeftoverWaiveVariant } from '@/modules/payments/hooks/useLeftoverWaiveUi';
import { useWaiverSettings } from '@/modules/companies/hooks/useCompanyBranding';
import { orderWaiveNeedsManualType } from '@/modules/payments/utils/waive-type-required';
import {
  WAIVER_TYPE_MANUAL_IDS,
  type WaiverTypeId,
} from '@/modules/reports/waiver-type-ids';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { cn } from '~/lib/utils';
import { DateLocalField, NumberField, Text, TextField } from '~/components/ui';

function PresetCard({
  title,
  description,
  active,
  tone = 'default',
  onPress,
}: {
  title: string;
  description: string;
  active: boolean;
  tone?: 'default' | 'amber';
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      className={cn(
        'rounded-xl border px-3 py-3',
        active
          ? tone === 'amber'
            ? 'border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/20'
            : 'border-primary/50 bg-primary/10'
          : 'border-border bg-card',
      )}
    >
      <Text variant="body" className="font-semibold leading-snug">
        {title}
      </Text>
      <Text variant="caption" tone="muted" className="mt-0.5 leading-snug">
        {description}
      </Text>
    </Pressable>
  );
}

function SummaryTile({
  label,
  value,
  active,
  tone = 'default',
}: {
  label: string;
  value: string;
  active: boolean;
  tone?: 'default' | 'amber';
}) {
  return (
    <View
      className={cn(
        'flex-1 rounded-xl border px-3 py-2.5',
        active
          ? tone === 'amber'
            ? 'border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/20'
            : 'border-primary/40 bg-primary/5'
          : 'border-border bg-card',
      )}
    >
      <Text variant="caption" tone="muted" className="text-[11px] uppercase">
        {label}
      </Text>
      <Text variant="body" className="font-semibold tabular-nums">
        {value}
      </Text>
    </View>
  );
}

export function LeftoverWaiveSection({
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
  showValidation = false,
}: {
  leftover: number;
  waiveAmount: string;
  onWaiveAmountChange: (value: string) => void;
  variant?: LeftoverWaiveVariant;
  waiveReason?: string;
  onWaiveReasonChange?: (value: string) => void;
  waiveType?: WaiverTypeId | '';
  onWaiveTypeChange?: (value: WaiverTypeId | '') => void;
  debtDueAt?: string;
  onDebtDueAtChange?: (value: string) => void;
  debtDueLabel?: string;
  disabled?: boolean;
  /** Yuborish urinilgandan keyin true — xato matni shunda ko'rinadi. */
  showValidation?: boolean;
}) {
  const { t } = useTranslation();
  const { autoLimit } = useWaiverSettings();
  const ui = useLeftoverWaiveUi({ leftover, waiveAmount, variant });

  const needsManualType =
    variant === 'debt'
      ? ui.waive > 0.01
      : orderWaiveNeedsManualType(ui.waive, autoLimit);

  // Limit ichida tizim `threshold` qo'yadi — eski qo'lda tanlovni tozalaymiz.
  useEffect(() => {
    if (variant !== 'order') return;
    if (!needsManualType && (waiveType || waiveReason.trim())) {
      onWaiveTypeChange?.('');
      onWaiveReasonChange?.('');
    }
  }, [
    variant,
    needsManualType,
    waiveType,
    waiveReason,
    onWaiveTypeChange,
    onWaiveReasonChange,
  ]);

  if (!ui.visible) return null;

  const applyPreset = (target: number, clearReason?: boolean) => {
    if (disabled) return;
    onWaiveAmountChange(target > 0.01 ? String(target) : '');
    if (clearReason) {
      onWaiveReasonChange?.('');
      if (variant === 'order' && target <= autoLimit + 0.01) {
        onWaiveTypeChange?.('');
      }
    }
  };

  const showDebtDue =
    ui.debt > 0.01 &&
    onDebtDueAtChange &&
    (variant === 'order' || variant === 'debt');

  const waiveNeedsLimitReason =
    variant === 'debt' &&
    ui.waive > 0.01 &&
    Boolean(waiveType) &&
    waiveType !== 'other' &&
    ui.waive > autoLimit + 0.01;

  const typeError =
    showValidation && needsManualType && !waiveType
      ? t('waiver.typeRequired')
      : undefined;

  const showReasonField =
    ui.waive > 0.01 &&
    onWaiveReasonChange &&
    ((variant === 'debt' &&
      (waiveType === 'other' || waiveNeedsLimitReason)) ||
      (variant === 'order' && waiveType === 'other'));

  const reasonError =
    showValidation && showReasonField && !waiveReason.trim()
      ? t('waiver.reasonRequired')
      : undefined;

  return (
    <View className="gap-3 rounded-xl border border-border bg-muted/30 p-3.5">
      <View>
        <Text variant="body" className="font-medium">
          {t('payment.leftover.title', { amount: formatMoney(leftover) })}
        </Text>
        <Text variant="caption" tone="muted">
          {ui.hintText}
        </Text>
      </View>

      {ui.needsApproval && ui.waive > 0.01 ? (
        <Text variant="caption" tone="warning">
          {t('payment.leftover.approvalNotice', {
            amount: formatMoney(ui.waive),
          })}
        </Text>
      ) : null}

      <View className="flex-row gap-2">
        <SummaryTile
          label={
            ui.needsApproval
              ? t('payment.leftover.willRequest')
              : t('payment.leftover.willWaive')
          }
          value={formatMoney(ui.waive)}
          active={ui.waive > 0.01}
        />
        <SummaryTile
          label={t('payment.leftover.willDebt')}
          value={formatMoney(ui.debt)}
          active={ui.debt > 0.01}
          tone="amber"
        />
      </View>

      <View className="gap-2">
        <Text variant="caption" tone="muted" className="font-medium">
          {t('payment.leftover.presetLabel')}
        </Text>
        {ui.presets.map((preset) => (
          <PresetCard
            key={preset.id}
            title={preset.title}
            description={preset.description}
            active={preset.active}
            tone={preset.tone}
            onPress={() =>
              applyPreset(preset.waiveTarget, preset.clearReason)
            }
          />
        ))}
      </View>

      <NumberField
        label={t('payment.leftover.waiveAmountLabel')}
        value={waiveAmount}
        onChangeValue={onWaiveAmountChange}
        hint={t('payment.leftover.customWaiveHint', {
          max: formatMoney(ui.waiveCap),
        })}
        error={
          ui.exceeds
            ? t('waiver.exceeds', { max: formatMoney(ui.waiveCap) })
            : undefined
        }
        editable={!disabled}
      />

      {needsManualType && onWaiveTypeChange ? (
        <View className="gap-2">
          <Text variant="caption" tone="muted" className="font-medium">
            {t('customers.debt.waiveType')}
            <Text tone="destructive"> *</Text>
          </Text>
          <View className="gap-2 rounded-xl">
            {WAIVER_TYPE_MANUAL_IDS.map((id) => (
              <PresetCard
                key={id}
                title={t(`waiver.types.${id}`)}
                description={t(`waiver.typeHints.${id}`)}
                active={waiveType === id}
                onPress={() => {
                  onWaiveTypeChange(id);
                  if (id !== 'other') onWaiveReasonChange?.('');
                }}
              />
            ))}
          </View>
          {typeError ? (
            <Text variant="caption" tone="destructive">
              {typeError}
            </Text>
          ) : null}
          {showReasonField ? (
            <TextField
              label={t('waiver.reasonLabel')}
              placeholder={t('waiver.reasonPlaceholder')}
              value={waiveReason}
              onChangeText={onWaiveReasonChange}
              multiline
              required
              error={reasonError}
            />
          ) : null}
        </View>
      ) : null}

      {showDebtDue ? (
        <DateLocalField
          label={
            debtDueLabel ??
            (variant === 'debt'
              ? t('customers.debt.dueDateHint')
              : t('orderDetail.paymentDialog.dueDateLabel'))
          }
          value={debtDueAt}
          onChange={onDebtDueAtChange}
        />
      ) : null}
    </View>
  );
}
