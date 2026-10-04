import { CheckCircle2, Truck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import type { DriverTask, OnSiteTask, QueueItem } from '@/modules/orders';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import { useLocalSearchParams } from 'expo-router';
import {
  FilterBar,
  FilterChips,
  InfiniteList,
  Screen,
  SearchField,
  SegmentedControl,
} from '~/components/ui';
import { MyStatsView } from '~/features/payroll/MyStatsView';
import { MyRewashCard } from '~/features/payroll/MyRewashCard';
import { IncentiveProgressCard } from '~/features/incentives/IncentiveProgressCard';
import { useIncentiveProgress } from '@/modules/incentives';
import { hasRewashExposure } from '@/modules/payroll';
import { isFieldRole } from '~/lib/role-access';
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
type MyWorkView = 'done' | 'incentives' | 'rewash' | 'stats';
const ALL_VIEWS: MyWorkView[] = ['done', 'incentives', 'rewash', 'stats'];

/**
 * «Natijalarim» — web bilan bir xil bo'limlar: bajarilgan ishlar (maydon
 * xodimi), rag'bat (faol reja bo'lsa), qayta yuvish (jarima tushishi mumkin
 * bo'lgan rolda) va statistika. Rag'bat va qayta yuvish bosh sahifadan shu
 * yerga ko'chgan — u yerda faqat bir qatorli «Bugun» xulosasi.
 */
export default function MyWorkScreen() {
  const { t } = useTranslation();
  const role = useCurrentRole();
  const params = useLocalSearchParams<{ view?: string }>();
  const field = isFieldRole(role);
  const { data: incentives } = useIncentiveProgress();
  const views = ALL_VIEWS.filter((v) =>
    v === 'done'
      ? field
      : v === 'incentives'
        ? (incentives ?? []).length > 0
        : v === 'rewash'
          ? hasRewashExposure(role)
          : true,
  );
  const fallback: MyWorkView = field ? 'done' : 'stats';
  const [picked, setView] = useState<MyWorkView | null>(
    ALL_VIEWS.includes(params.view as MyWorkView) ? (params.view as MyWorkView) : null,
  );
  // Tanlangan bo'lim hali (yoki endi) mavjud bo'lmasa — odatiysiga.
  const view: MyWorkView = picked && views.includes(picked) ? picked : fallback;

  return (
    <>
      <AppTopBar title={t('nav.myWork')} />
      {views.length > 1 ? (
        <View className="bg-background px-4 pt-3">
          <SegmentedControl<MyWorkView>
            value={view}
            onChange={setView}
            options={views.map((v) => ({ value: v, label: t(`myWork.views.${v}`) }))}
          />
        </View>
      ) : null}
      {view === 'stats' ? (
        <Screen>
          <MyStatsView />
        </Screen>
      ) : view === 'incentives' ? (
        <Screen>
          <IncentiveProgressCard />
        </Screen>
      ) : view === 'rewash' ? (
        <Screen>
          <MyRewashCard />
        </Screen>
      ) : (
        <DoneWork />
      )}
    </>
  );
}

function DoneWork() {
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
