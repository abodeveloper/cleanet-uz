import { CheckCircle2, Truck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import type { DriverTask, OnSiteTask, QueueItem } from '@/modules/orders';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  FilterBar,
  FilterChips,
  InfiniteList,
  SearchField,
} from '~/components/ui';
import { DriverTaskCard } from '~/features/tasks/DriverTaskCard';
import { OnSiteTaskCard } from '~/features/tasks/OnSiteTaskCard';
import { QueueItemCard } from '~/features/tasks/QueueItemCard';
import { useTranslation } from '~/i18n';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { useCurrentRole } from '~/stores/auth-store';

type DriverTab = 'picked-up' | 'delivered';

/**
 * «Bajarilgan ishlarim» — ish jurnalidagi yozuvlar (`order_item_work_logs`).
 * Qayta yuvishga qaytgan urinish ham shu yerda ko'rinadi, chunki KPI
 * aynan shu jadvaldan hisoblanadi.
 *
 * Haydovchida ikki bo'lim bor (web'dagi kabi): olib kelganlari va
 * yetkazganlari — bittasi yetmaydi, kun oxirida ikkalasi ham so'raladi.
 */
export default function MyWorkScreen() {
  const { t } = useTranslation();
  const role = useCurrentRole();
  const [driverTab, setDriverTab] = useState<DriverTab>('picked-up');
  const filters = useListFilters({}, { withDateRange: true });

  const isDriver = role === 'driver';
  const isOnSite = role === 'on_site_washer';

  const url = isDriver || isOnSite ? '/orders/my-tasks' : '/orders/items/queue';
  const driverPhase = driverTab === 'picked-up' ? 'pickup' : 'delivery';
  const driverStage = driverTab === 'picked-up' ? 'picked_up' : 'delivered';

  const params = isDriver
    ? { ...filters.params, phase: driverPhase, stage: driverStage }
    : isOnSite
      ? { ...filters.params, phase: 'on_site', stage: 'done' }
      : { ...filters.params, stage: 'done' };

  const list = useInfiniteList<QueueItem | DriverTask | OnSiteTask>(
    queryKeys.orders.myTasks({ done: true, role, tab: driverTab }),
    url,
    { params },
  );

  return (
    <>
      <AppTopBar title={t('myWork.title')} />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          dateLabel={t('common.dateFilter.byDone')}
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        {isDriver ? (
          <FilterChips<DriverTab>
            value={driverTab}
            onChange={setDriverTab}
            options={[
              {
                value: 'picked-up',
                label: t('tasks.driver.pickedUpSection'),
              },
              {
                value: 'delivered',
                label: t('tasks.driver.tabs.deliveryDone'),
              },
            ]}
          />
        ) : null}
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(item) => item.id}
          renderItem={(item) =>
            isDriver ? (
              <DriverTaskCard
                task={item as DriverTask}
                phase={driverPhase}
                stage={driverStage}
              />
            ) : isOnSite ? (
              <OnSiteTaskCard task={item as OnSiteTask} stage="done" />
            ) : (
              <QueueItemCard
                item={item as QueueItem}
                role={role === 'washer' ? 'washer' : 'packager'}
                stage="done"
              />
            )
          }
          emptyIcon={isDriver && driverTab === 'delivered' ? Truck : CheckCircle2}
          emptyTitle={
            isDriver
              ? driverTab === 'picked-up'
                ? t('tasks.driver.pickedUpEmpty')
                : t('tasks.driver.deliveryDoneEmpty')
              : isOnSite
                ? t('tasks.onSite.empty.done')
                : t('tasks.queue.emptyDone')
          }
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}
