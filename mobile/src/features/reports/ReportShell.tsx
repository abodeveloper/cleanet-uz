import type { ReactNode } from 'react';
import { useState } from 'react';
import { View } from 'react-native';
import type { DateRangeParams } from '@/modules/reports';
import type { DateRangeValue } from '~/components/ui';
import { FilterBar, Screen, ScreenHeader } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Hisobot davri.
 *
 * Ilgari bu yerda beshta tayyor davr chipi turardi va «boshqa oraliq»
 * umuman yo'q edi — web'da bor bo'lgan «1–15 avgust» kabi so'rovni
 * telefonda olib bo'lmasdi. Endi umumiy `DateRangeSheet` ishlatiladi:
 * tayyor davrlar ham, qo'lda kiritilgan oraliq ham bir joyda.
 */
export function useReportPeriod(initialPeriod = 'thisMonth') {
  const [range, setRange] = useState<DateRangeValue>({
    period: initialPeriod,
    dateFrom: '',
    dateTo: '',
  });

  const params: DateRangeParams = {
    period: range.period || undefined,
    dateFrom: range.dateFrom || undefined,
    dateTo: range.dateTo || undefined,
  };

  return { range, setRange, params };
}

export function ReportShell({
  title,
  subtitle,
  range,
  onRangeChange,
  onRefresh,
  refreshing,
  children,
}: {
  title: string;
  subtitle?: string;
  range: DateRangeValue;
  onRangeChange: (value: DateRangeValue) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <>
      <ScreenHeader title={title} subtitle={subtitle} />
      <View className="bg-background px-4 pb-1 pt-3">
        <FilterBar
          dateRange={range}
          onDateRangeChange={onRangeChange}
          dateLabel={t('common.dateFilter.label')}
        />
      </View>
      <Screen onRefresh={onRefresh} refreshing={refreshing}>
        {children}
      </Screen>
    </>
  );
}
