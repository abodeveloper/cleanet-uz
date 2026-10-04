import { useCallback, useEffect } from 'react';
import { View } from 'react-native';
import {
  rateChangeToast,
  type RateChangeOutcome,
  type RateEffectiveMode,
  type RateEffectiveState,
} from '@/modules/payroll';
import { addDaysIso, todayIso } from '@/modules/payroll/open-period';
import { Callout, DateField, SegmentedControl, Text } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { appToast } from '~/lib/app-toast';

function toIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/**
 * «Yangi ish tarifi QACHONDAN amal qiladi?» — web `RateEffectivePicker`
 * ning mobil ko'zgusi. Mantiq ulashilgan (`modules/payroll/rate-changes.ts`),
 * bu yerda faqat ko'rinish.
 *
 * Pasaytirishda «Hozirdan» faqat bugun kiritilgan tarifni tuzatishda
 * (`correctable`, serverdan). Aks holda variant KO'RSATILMAYDI — ilgari u
 * tanlanar va saqlashda server rad etardi.
 */
export function RateEffectivePicker({
  value,
  onChange,
  reduction = false,
  correctable = false,
}: {
  value: RateEffectiveState;
  onChange: (next: RateEffectiveState) => void;
  reduction?: boolean;
  correctable?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const tomorrow = addDaysIso(todayIso(), 1);
  const nowBlocked = reduction && !correctable;

  useEffect(() => {
    if (nowBlocked && value.mode === 'now') {
      onChange({ ...value, mode: 'tomorrow' });
    }
  }, [nowBlocked, value, onChange]);

  const hint =
    value.mode === 'now'
      ? t('rateChange.effective.nowHint')
      : value.mode === 'tomorrow'
        ? t('rateChange.effective.tomorrowHint', {
            date: formatDateAbsolute(tomorrow),
          })
        : value.date
          ? t('rateChange.effective.dateHint', {
              date: formatDateAbsolute(value.date),
            })
          : t('rateChange.effective.datePick');

  return (
    <View className="gap-2">
      <Text variant="label">{t('rateChange.effective.label')}</Text>
      <SegmentedControl<RateEffectiveMode>
        value={value.mode}
        onChange={(mode) =>
          onChange({ mode, date: value.date || addDaysIso(tomorrow, 1) })
        }
        options={(nowBlocked
          ? (['tomorrow', 'date'] as const)
          : (['now', 'tomorrow', 'date'] as const)
        ).map((mode) => ({
          value: mode,
          label: t(`rateChange.effective.${mode}`),
        }))}
      />
      {value.mode === 'date' ? (
        <DateField
          value={fromIso(value.date || addDaysIso(tomorrow, 1))}
          onChange={(date) => {
            const iso = toIso(date);
            // O'tgan kun/bugun tanlanmaydi — server ham rad etadi.
            onChange({ mode: 'date', date: iso < tomorrow ? tomorrow : iso });
          }}
        />
      ) : null}
      <Text variant="caption" tone="muted">
        {hint}
      </Text>
      {nowBlocked ? (
        <Callout
          tone="warning"
          title={t('rateChange.effective.reductionBlocked')}
        />
      ) : reduction && value.mode === 'now' ? (
        <Callout
          tone="warning"
          title={t('rateChange.effective.reductionHint')}
        />
      ) : null}
    </View>
  );
}

/** Saqlashdan keyingi xabar (web `useRateChangeToast` ko'zgusi). */
export function useRateChangeToast() {
  const { formatDateAbsolute } = useFormatDate();
  return useCallback(
    (outcome: RateChangeOutcome | null | undefined): boolean => {
      const toast = rateChangeToast(outcome);
      if (!toast) return false;
      appToast.success(toast.key, {
        count: toast.count,
        date: toast.at ? formatDateAbsolute(toast.at) : '',
      });
      return true;
    },
    [formatDateAbsolute],
  );
}
