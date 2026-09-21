import { useState } from 'react';
import { useMyCompensationPlan, useMyStatement } from '@/modules/payroll';
import { AccountStatementList } from '~/features/payroll/AccountStatementList';
import { Screen, ScreenHeader, SkeletonList, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * «Hisobim» — oylik ko'chirma (web «Mening hisobim» bilan bir xil).
 * Faqat ko'rish: to'lov va tuzatishlarni rahbar/kassir kiritadi.
 */
export default function MyAccountScreen() {
  const { t } = useTranslation();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const { data, isLoading, refetch, isRefetching } = useMyStatement(month);
  const { data: plan } = useMyCompensationPlan();

  return (
    <>
      <ScreenHeader title={t('nav.myAccount')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading || !data ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <AccountStatementList
              statement={data}
              selfView
              plan={plan}
              onMonthChange={setMonth}
            />
            <Text variant="caption" tone="muted">
              {t('myReports.accountReadOnly')}
            </Text>
          </>
        )}
      </Screen>
    </>
  );
}
