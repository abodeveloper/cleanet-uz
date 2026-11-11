import { Undo2 } from 'lucide-react';
import type { IntakeOrder } from '@/modules/orders';
import { useIntakeCount } from '@/modules/orders';
import {
  ListToolbar,
  PageHeader,
  PaginatedListView,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { IntakeCard } from './tasks/IntakeCards';

const RETURN_TABS = ['all', 'rework', 'returned'] as const;
type ReturnTab = (typeof RETURN_TABS)[number];

/**
 * Mijozga chiqib SEXGA QAYTGAN gilamlar — taqdiri shu yerda hal bo'ladi: qayta
 * yuvish, ombor yoki qayta yetkazish. Sahifa gilam qayerdan kelgani bilan
 * belgilanadi, taqdiri bilan emas: taqdirni qabul qiluvchi shu yerda
 * o'zgartiradi. Sexga qabulda faqat birinchi marta kelganlar qoladi.
 */
export function ReturnedOrdersPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs('tab', RETURN_TABS, 'all');
  const { data: counts } = useIntakeCount();
  const filters = useListFilters({}, 300, undefined, { persistSearchInUrl: true });
  const params = { ...filters.params, intent: tab === 'all' ? 'came_back' : tab };
  const tabs: { value: ReturnTab; label: string; count?: number }[] = [
    { value: 'all', label: t('tasks.intake.tab.all'), count: counts?.cameBack },
    { value: 'rework', label: t('tasks.intake.tab.rework'), count: counts?.rework },
    { value: 'returned', label: t('tasks.intake.tab.notTaken'), count: counts?.returned },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.returnedOrders')}
        description={t('tasks.intake.tabHint.cameBack')}
        icon={Undo2}
      />
      <div className={segmentTabsShell}>
        <Tabs value={tab} onValueChange={(v) => setTab(v as ReturnTab)}>
          <TabsList className={segmentTabsList}>
            {tabs.map(({ value, label, count }) => (
              <TabsTrigger key={value} value={value} className={segmentTabsTrigger}>
                {label}
                {count ? <span className={segmentTabsCountBadge}>{count}</span> : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.intake.searchPlaceholder')}
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      <PaginatedListView<IntakeOrder>
        bare
        queryKey={['orders', 'intake', params]}
        url="/orders/intake"
        params={params}
        emptyTitle={t('tasks.intake.emptyReturned')}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAll}
      >
        {(orders) => (
          <div className="space-y-4">
            {orders.map((order) => (
              <IntakeCard key={order.id} order={order} />
            ))}
          </div>
        )}
      </PaginatedListView>
    </div>
  );
}
