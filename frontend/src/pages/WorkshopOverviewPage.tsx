import { useState } from 'react';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { useManagerAccess } from '@/lib/use-manager-access';
import { dayVerdict, orderSignalRow, solveOptions, useWorkshopOverview } from '@/modules/operations';
import { useAuthStore } from '@/stores/auth-store';
import { AttentionList } from './workshop/AttentionList';
import { LinesSection } from './workshop/overview/LinesSection';
import { OrdersSection } from './workshop/overview/OrdersSection';
import { SolveDialog } from './workshop/overview/SolveDialog';

/**
 * «TSEX → UMUMIY» (maket `2026-12-22-rahbar-kuni`): bo'lim sahifasi buyumlarni
 * ko'rsatadi, bu yerda esa BUYURTMA — gilami bir bo'limda, pardasi boshqasida bo'lsa
 * ham bitta qatorda. Tepadan pastga: bugungi yakun, qaror kerak bo'lganlari,
 * buyurtmalar kunlar bo'yicha, bo'limlar. Holatlar serverdan (`getWorkshopOverview`).
 */
export function WorkshopOverviewPage() {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const managerOrders = useManagerAccess().orders;
  const { data, isError, refetch } = useWorkshopOverview();
  const [solving, setSolving] = useState<string | null>(null);
  if (!data) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('workshopOverview.title')} description={t('workshopOverview.hint')} />
        {isError ? (
          <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
        ) : (
          <LoadingState />
        )}
      </div>
    );
  }
  // Bo'lish va muddat — buyurtma sahifasidagi bilan bir xil huquq; tayinlash rahbarda.
  const who = { office: role !== 'manager' || managerOrders, owner: role === 'company_admin' };
  const verdict = dayVerdict(data.orders, t);
  const rows = data.orders.flatMap(
    (o) => orderSignalRow(o, { canSolve: solveOptions(o, who) !== null, date: formatDateTimeCompact }, t) ?? [],
  );
  const order = data.orders.find((o) => o.orderId === solving);
  const options = order ? solveOptions(order, who) : null;
  return (
    <div className="space-y-6">
      <PageHeader title={verdict.title} description={verdict.text || undefined} />
      <AttentionList
        rows={rows}
        title={t('workshopOverview.solve.heading')}
        none={t('workshopOverview.solve.none')}
        onSolve={setSolving}
      />
      <OrdersSection data={data} />
      <LinesSection lines={data.lines} />
      {order && options ? <SolveDialog key={order.orderId} order={order} options={options} onClose={() => setSolving(null)} /> : null}
    </div>
  );
}
