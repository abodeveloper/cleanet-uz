import { Inbox } from 'lucide-react';
import type { IntakeOrder } from '@/modules/orders';
import { PageHeader, PaginatedListView, ListToolbar } from '@/components/common';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import { useListFilters } from '@/hooks/useListFilters';
import { useTranslation } from '@/i18n';
import { IntakeCard } from './tasks/IntakeCards';

const INTENT_FILTERS = [
  'pickup',
  'rework',
  'storage',
  'reschedule',
  'unknown',
] as const;

export function IntakePage() {
  const { t } = useTranslation();
  const filters = useListFilters({ intent: '' }, 300, undefined, {
    persistSearchInUrl: true,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('tasks.intake.title')}
        description={t('tasks.intake.description')}
        icon={Inbox}
        action={<StatusGlossaryDialog variant="intake" />}
      />
      <ListToolbar
        search={filters.search}
        onSearchChange={filters.setSearch}
        searchPlaceholder={t('tasks.intake.searchPlaceholder')}
        filters={[
          {
            key: 'intent',
            label: t('tasks.intake.intentFilter'),
            value: filters.filters.intent,
            options: INTENT_FILTERS.map((intent) => ({
              value: intent,
              label: t(`tasks.intake.intent.${intent}`),
            })),
            onChange: (value) => filters.setFilter('intent', value),
          },
        ]}
        onClear={filters.clearAll}
        showClear={filters.hasActiveFilters}
      />
      <PaginatedListView<IntakeOrder>
        bare
        queryKey={['orders', 'intake', filters.params]}
        url="/orders/intake"
        params={filters.params}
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
