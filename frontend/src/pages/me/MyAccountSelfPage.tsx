import { useSearchParams } from 'react-router-dom';
import { HandCoins } from 'lucide-react';
import { PageHeader, LoadingState } from '@/components/common';
import { AccountStatementView } from '@/components/payroll/AccountStatementView';
import {
  useMyBaseRateHistory,
  useMyCompensationPlan,
  useMyStatement,
} from '@/modules/payroll';
import { useTranslation } from '@/i18n';

/**
 * Mening hisobim — «menga hozir qancha beriladi va nega».
 * Admin «Xodim hisobi» bilan AYNAN bir xil ko'chirma, faqat o'qish rejimida.
 */
export function MyAccountSelfPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ?? undefined;
  const { data, isLoading, isFetching } = useMyStatement(month);
  const { data: plan } = useMyCompensationPlan();
  // Tarifim qachon va nimadan nimaga o'zgargani — o'zimga ham ko'rinsin.
  const myRates = useMyBaseRateHistory();

  const setMonth = (next: string) => {
    const p = new URLSearchParams(params);
    if (data && next === data.currentMonth) p.delete('month');
    else p.set('month', next);
    setParams(p, { replace: true });
  };

  return (
    <div>
      <PageHeader
        title={t('nav.myAccount')}
        description={t('myAccountSelf.description')}
        icon={HandCoins}
      />

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <AccountStatementView
          statement={data}
          isFetching={isFetching}
          onMonthChange={setMonth}
          plan={plan}
          baseRates={myRates.data?.rates}
          selfView
        />
      )}
    </div>
  );
}
