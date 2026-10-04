import { MyRewashCard } from '~/features/payroll/MyRewashCard';
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { STATEMENT_FILTERS, type StatementFilter } from '@/modules/payroll/account-statement';
import { useMyCompensationPlan, useMyStatement } from '@/modules/payroll';
import { AccountStatementList } from '~/features/payroll/AccountStatementList';
import { Screen, ScreenHeader, SkeletonList, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * «Hisobim» — xodimning PUL haqidagi yagona ekrani (web bilan bir xil):
 * hisob tarixi — jarimalar ham shu yerda, «Jarima» filtri bilan
 * (`?filter=penalty`), tarif ham shu ro'yxatda. Ilgari «Ish haqim» va
 * «Jarimalarim» alohida ekranlar edi va jarimani boshqa qoida bilan sanardi.
 * Faqat ko'rish: to'lov va tuzatishlarni rahbar/kassir kiritadi.
 */
export default function MyAccountScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ filter?: string }>();
  const initialFilter: StatementFilter = (STATEMENT_FILTERS as string[]).includes(params.filter ?? '')
    ? (params.filter as StatementFilter)
    : 'all';
  const [month, setMonth] = useState<string | undefined>(undefined);
  const { data, isLoading, refetch, isRefetching } = useMyStatement(month);
  const { data: plan } = useMyCompensationPlan();

  return (
    <>
      <ScreenHeader title={t('nav.myAccount')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <MyRewashCard compact />
        {isLoading || !data ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <AccountStatementList
              statement={data}
              selfView
              plan={plan}
              onMonthChange={setMonth}
              initialFilter={initialFilter}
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
