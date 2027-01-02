import { useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Inbox } from 'lucide-react';
import type { IntakeOrder } from '@/modules/orders';
import { useIntakeCount } from '@/modules/orders';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  segmentTabsCountBadge,
} from '@/components/common';
import { WorkerGuideButton } from '@/components/guide/WorkerGuideButton';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { IntakeCard } from './tasks/IntakeCards';

const INTAKE_TABS = ['all', 'pickup', 'customer'] as const;
type IntakeTab = (typeof INTAKE_TABS)[number];

export function IntakePage() {
  const [params] = useSearchParams();
  // Eski havolalar: mijozga chiqib qaytganlar endi alohida sahifada.
  const old = params.get('tab');
  if (old === 'returned' || old === 'rework') {
    return <Navigate to={`/returned-orders?tab=${old}`} replace />;
  }
  return <IntakeQueue />;
}

function IntakeQueue() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs('tab', INTAKE_TABS, 'all');
  const { data: counts } = useIntakeCount();
  const filters = useListFilters({}, 300, undefined, {
    persistSearchInUrl: true,
  });

  const listParams = useMemo(() => {
    return { ...filters.params, intent: tab === 'all' ? 'inbound' : tab };
  }, [filters.params, tab]);

  const tabs: { value: IntakeTab; label: string; count?: number }[] = [
    { value: 'all', label: t('tasks.intake.tab.all'), count: counts?.count },
    { value: 'pickup', label: t('tasks.intake.tab.pickup'), count: counts?.pickup },
    {
      value: 'customer',
      label: t('tasks.intake.tab.customer'),
      count: counts?.customer,
    },
  ];

  const tabHintKey =
    tab === 'customer'
      ? 'tasks.intake.tabHint.customer'
      : tab === 'pickup'
        ? 'tasks.intake.tabHint.pickup'
        : 'tasks.intake.tabHint.all';

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tasks.intake.title')}
        description={t('tasks.intake.description')}
        icon={Inbox}
        help={(compact) => (
          <WorkerGuideButton
            now="intake"
            compact={compact}
            glossary="intake"
            fallback={<StatusGlossaryDialog compact={compact} variant="intake" />}
          />
        )}
      />

      <div className="space-y-2">
        <div className={segmentTabsShell}>
          <Tabs value={tab} onValueChange={(v) => setTab(v as IntakeTab)}>
            <TabsList className={segmentTabsList}>
              {tabs.map(({ value, label, count }) => (
                <TabsTrigger key={value} value={value} className={segmentTabsTrigger}>
                  {label}
                  {typeof count === 'number' && (
                    <span className={segmentTabsCountBadge}>{count}</span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <p className="text-xs text-muted-foreground">{t(tabHintKey)}</p>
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
        queryKey={['orders', 'intake', listParams]}
        url="/orders/intake"
        params={listParams}
        emptyTitle={t('tasks.intake.empty')}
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
