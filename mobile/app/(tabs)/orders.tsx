import { useRouter } from 'expo-router';
import { CircleHelp, Plus, ShoppingBag, User } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Order } from '@/modules/orders';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  Button,
  Fab,
  FilterBar,
  FilterChips,
  IconButton,
  InfiniteList,
  SearchField,
  type FilterGroup,
  type SwipeAction,
} from '~/components/ui';
import { OrderCard } from '~/features/orders/OrderCard';
import { StatusGlossarySheet } from '~/features/orders/StatusGlossarySheet';
import { callSwipeAction } from '~/lib/swipe-actions';
import { useInfiniteList } from '~/lib/use-infinite-list';
import {
  ON_SITE_ORDER_STATUS_FLOW,
  ORDER_STATUS_FLOW,
} from '~/lib/order-status-flow';
import { useListFilters } from '~/lib/use-list-filters';
import { useLabels, useTranslation } from '~/i18n';
import {
  canCreateOrder,
  canFilterOrdersByFulfillmentMode,
  ordersFulfillmentScope,
} from '~/lib/role-access';
import { useCurrentRole } from '~/stores/auth-store';

interface OrderFilters extends Record<string, string> {
  status: string;
  /** `` (odatiy = jarayonda) | closed | all — web bilan bir xil qoida. */
  stage: string;
  orderType: string;
  urgent: string;
  fulfillmentMode: string;
}

const DEFAULTS: OrderFilters = {
  status: '',
  stage: '',
  orderType: '',
  urgent: '',
  fulfillmentMode: '',
};

/**
 * Buyurtmalar ro'yxati — qidiruv, holat chiplari, qo'shimcha filtrlar
 * (ustuvorlik, bajarish turi), sana oralig'i va cheksiz aylantirish.
 * Filtrlar to'plami web'dagi «Buyurtmalar» sahifasi bilan bir xil.
 */
export default function OrdersScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const role = useCurrentRole();
  const writeBlocked = useSubscriptionWriteBlocked();
  const showCreate = canCreateOrder(role) && !writeBlocked;
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  const filters = useListFilters<OrderFilters>(DEFAULTS, {
    withDateRange: true,
    sort: { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
  });

  // Maydon roli faqat o'z oqimini ko'radi — web bilan bir xil qoida.
  const fulfillmentScope = ordersFulfillmentScope(role);
  const showFulfillmentFilter = canFilterOrdersByFulfillmentMode(role);

  /*
   * ODATIY KO'RINISH — «Jarayonda».
   *
   * Telefonda ro'yxat yanada qisqa bo'lishi kerak: yopilgan buyurtmalar
   * to'planib, hozir ishlanayotganini ko'mib tashlaydi. `stage` faqat UI
   * tushunchasi — serverga `open` / `closed` bo'lib ketadi.
   */
  const stageValue = filters.filters.stage || 'open';

  const params = useMemo(() => {
    const { stage, ...rest } = filters.params as Record<string, string>;
    const next: Record<string, string> = { ...rest };
    if (stage === 'closed') next.closed = 'true';
    else if (stage !== 'all') next.open = 'true';
    if (fulfillmentScope) next.fulfillmentMode = fulfillmentScope;
    return next;
  }, [filters.params, fulfillmentScope]);

  const list = useInfiniteList<Order>(queryKeys.orders.all, '/orders', {
    params,
  });

  const activeMode = fulfillmentScope ?? filters.filters.fulfillmentMode;

  /*
   * Holat qiymatlari qo'lda yozilmaydi — web bilan bitta oqimdan olinadi
   * (backendga yangi holat qo'shilsa mobil filtri ortda qolmasin).
   *
   * Yorliq esa web'dagi kabi «joyida / sexda» qo'shib yozilmaydi: chipga
   * «Navbat / tayinlangan / Olib kelish kutilmoqda» sig'maydi. Rejim
   * tanlanganda o'sha rejim nomi, tanlanmaganda sex nomi ishlatiladi.
   */
  const statusOptions = useMemo(() => {
    const isOnSite = activeMode === 'on_site';
    const values = isOnSite
      ? [...ON_SITE_ORDER_STATUS_FLOW, 'cancelled']
      : [...ORDER_STATUS_FLOW, 'cancelled'];
    const source = isOnSite
      ? { ...labels.orderStatus, ...labels.orderStatusOnSite }
      : labels.orderStatus;

    return [
      { value: '', label: t('common.dateFilter.all') },
      ...values.map((value) => ({
        value,
        label: source[value] ?? value,
      })),
    ];
  }, [t, labels, activeMode]);

  const groups = useMemo<FilterGroup[]>(() => {
    // Tur va shoshilinch — SEX oqimining tushunchalari. Joyida yuvishda
    // ikkalasi ham yo'q, ya'ni bu filtrlar har doim bo'sh natija berardi.
    const base: FilterGroup[] =
      activeMode === 'on_site'
        ? []
        : [
            {
              key: 'orderType',
              label: t('orders.filters.orderType'),
              value: filters.filters.orderType,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'standard', label: t('orderType.standard') },
                { value: 'express', label: t('orderType.express') },
              ],
            },
            // Shoshilinch — turdan mustaqil bayroq, alohida filtr.
            {
              key: 'urgent',
              label: t('orders.filters.urgent'),
              value: filters.filters.urgent,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'true', label: t('orderUrgent.badge') },
              ],
            },
          ];
    if (!showFulfillmentFilter) return base;
    return [
      ...base,
      {
        key: 'fulfillmentMode',
        label: t('orders.filters.fulfillmentMode'),
        value: filters.filters.fulfillmentMode,
        options: [
          { value: '', label: t('common.dateFilter.all') },
          { value: 'workshop', label: t('fulfillmentMode.workshop') },
          { value: 'on_site', label: t('fulfillmentMode.on_site') },
        ],
      },
    ];
  }, [
    t,
    activeMode,
    filters.filters.orderType,
    filters.filters.urgent,
    filters.filters.fulfillmentMode,
    showFulfillmentFilter,
  ]);

  const activeStatusLabel = useMemo(
    () =>
      statusOptions.find(
        (option) => option.value && option.value === filters.filters.status,
      )?.label,
    [statusOptions, filters.filters.status],
  );

  /*
   * Jadvaldagi qator tugmalarining o'rnini bosadi: mijozga qo'ng'iroq va
   * mijoz kartasi — ikkalasi ham aks holda 2-3 teginish talab qilardi.
   */
  const swipeActions = useCallback(
    (order: Order): SwipeAction[] => {
      const actions: SwipeAction[] = callSwipeAction(
        order.customer?.phoneNumber,
        t('common.actions.call'),
      );
      const customerId = order.customer?.id;
      if (customerId) {
        actions.push({
          label: t('common.fields.customer'),
          icon: User,
          onPress: () => router.push(`/customers/${customerId}`),
        });
      }
      return actions;
    },
    [t, router],
  );

  return (
    <>
      <AppTopBar
        title={t('orders.title')}
        right={
          /* «Bu holat nimani anglatadi?» — web sahifasidagi lug'at tugmasi. */
          <IconButton
            icon={CircleHelp}
            accessibilityLabel={t('statusGlossary.orders.title')}
            onPress={() => setGlossaryOpen(true)}
          />
        }
      />

      <View className="gap-2.5 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t('orders.searchPlaceholder')}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          dateLabel={t('common.dateFilter.byCreated')}
          groups={groups}
          onGroupChange={(key, value) => {
            // Bajarish turi almashsa holat ro'yxati boshqacha bo'ladi —
            // eski holat qiymati yangi ro'yxatda yo'q bo'lishi mumkin.
            if (key === 'fulfillmentMode') {
              filters.setFilters({ fulfillmentMode: value, status: '' });
              return;
            }
            filters.setFilter(key as keyof OrderFilters, value);
          }}
          sort={
            filters.sort
              ? {
                  sortBy: filters.sort.sortBy,
                  sortOrder: filters.sort.sortOrder,
                  onChange: filters.sort.setSort,
                  options: [
                    { value: 'createdAt', label: t('common.fields.createdAt') },
                    {
                      value: 'orderNumber',
                      label: t('orders.table.orderNumber'),
                    },
                    { value: 'customer', label: t('common.fields.customer') },
                    { value: 'status', label: t('common.fields.status') },
                    {
                      value: 'totalAmount',
                      label: t('common.fields.totalAmount'),
                    },
                    { value: 'paidAmount', label: t('common.fields.paid') },
                  ],
                }
              : undefined
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        {/*
          1-O'Q — BOSQICH. Statusdan YUQORIDA turadi: avval «hozir nima
          bilan ishlayapmiz?», keyin qaysi bosqichda.
        */}
        <FilterChips
          value={stageValue}
          onChange={(value) =>
            filters.setFilters(
              value === 'closed'
                ? { stage: 'closed', urgent: '', orderType: '' }
                : { stage: value === 'open' ? '' : value },
            )
          }
          options={[
            { value: 'open', label: t('orders.quickFilters.open') },
            { value: 'closed', label: t('orders.stage.closed') },
            { value: 'all', label: t('orders.quickFilters.all') },
          ]}
        />
        <FilterChips
          value={filters.filters.status}
          onChange={(value) => filters.setFilter('status', value)}
          options={statusOptions}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<Order>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(order) => order.id}
          renderItem={(order) => <OrderCard order={order} />}
          /* Vaqt bo'yicha saralangan ro'yxat — sana bo'limlari mo'ljal beradi
             (web'da bu sahifa raqami edi). */
          groupByDate={
            filters.sort?.sortBy === 'createdAt'
              ? (order) => order.createdAt
              : undefined
          }
          summaryHint={activeStatusLabel}
          swipeActions={swipeActions}
          hasFab={showCreate}
          emptyIcon={ShoppingBag}
          emptyTitle={t('orders.empty.title')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
          emptyAction={showCreate ? (
              <Button
                label={t('nav.newOrder')}
                icon={Plus}
                onPress={() => router.push('/orders/new')}
              />
            ) : undefined}
        />
      </View>

      <StatusGlossarySheet
        visible={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
        variant={
          fulfillmentScope === 'on_site'
            ? 'on_site'
            : fulfillmentScope === 'workshop'
              ? 'order'
              : 'orders'
        }
      />

      {showCreate ? (
        <Fab
          accessibilityLabel={t('nav.newOrder')}
          onPress={() => router.push('/orders/new')}
        />
      ) : null}
    </>
  );
}
