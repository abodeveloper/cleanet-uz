import { useLocalSearchParams, useRouter } from "expo-router";
import { TimeWindowField } from "~/features/orders/TimeWindowField";
import {
  defaultTimeWindowDraft,
  describeTimeWindow,
  orderTimeWindow,
  timeWindowDraftError,
  timeWindowDraftOf,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import {
  CalendarClock,
  PackageCheck,
  Truck,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import { View } from "react-native";
import type { OperatorReadyOrder } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  useAssignDeliveryDriver,
  useOperatorReadyCounts,
  useOrderFormData,
} from "@/modules/orders";
import {
  Badge,
  Button,
  Card,
  DateField,
  FilterBar,
  FilterChips,
  InfiniteList,
  ScreenHeader,
  SearchField,
  Select,
  Sheet,
  StatRow,
  Text,
  TextField,
} from "~/components/ui";
import { useLabels, useFormatDate, useTranslation } from "~/i18n";
import { formatMoney } from "~/lib/format";
import { fromPickedDate } from "~/lib/format-date";
import { useListFilters } from "~/lib/use-list-filters";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import { TaskItemsPriceBlock } from "~/features/tasks/TaskItemsPriceBlock";
import { useInfiniteList } from "~/lib/use-infinite-list";
import { useRouteFilterSeed } from "~/lib/use-route-filter-seed";

const URGENCY_FILTERS = ["all", "overdue", "today", "upcoming"] as const;
type ReadyTab = "unscheduled" | "scheduled";

/** Ofis: yetkazishni rejalashtirish. Sexdan berish — /dispatch. */
export default function ReadyOrdersScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const [tab, setTab] = useState<ReadyTab>("unscheduled");
  const { data: counts } = useOperatorReadyCounts();

  const filters = useListFilters(
    { orderType: "", urgent: "", urgency: "" },
    { withDateRange: true },
  );

  const routeParams = useLocalSearchParams<{
    tab?: string;
    urgency?: string;
  }>();
  const setFilter = filters.setFilter;
  useRouteFilterSeed(
    [routeParams.tab ?? "", routeParams.urgency ?? ""].join("|"),
    useCallback(() => {
      if (routeParams.tab === "dispatch") {
        router.replace("/dispatch");
        return;
      }
      if (
        routeParams.tab === "scheduled" ||
        routeParams.tab === "unscheduled"
      ) {
        setTab(routeParams.tab);
      }
      if (typeof routeParams.urgency === "string" && routeParams.urgency) {
        setFilter("urgency", routeParams.urgency);
        if (routeParams.tab !== "unscheduled") {
          setTab("scheduled");
        }
      }
    }, [routeParams.tab, routeParams.urgency, setFilter, router]),
  );

  const params = {
    ...filters.params,
    ...(tab === "unscheduled" ? { urgency: undefined } : {}),
    scheduled: tab,
  };

  const list = useInfiniteList<OperatorReadyOrder>(
    ["orders", "operator-ready"],
    "/orders/operator-ready",
    { params },
  );

  return (
    <>
      <ScreenHeader
        title={t("tasks.operator.title")}
        subtitle={t("tasks.operator.description")}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t("tasks.operator.searchPlaceholder")}
        />
        <FilterBar
          dateRange={tab === "unscheduled" ? filters.dateRange : undefined}
          onDateRangeChange={
            tab === "unscheduled" ? filters.setDateRange : undefined
          }
          dateLabel={t("common.dateFilter.byCreated")}
          groups={[
            {
              key: "orderType",
              label: t("orders.filters.orderType"),
              value: filters.filters.orderType,
              options: (["standard", "express"] as const).map((value) => ({
                value,
                label: labels.orderType[value],
              })),
            },
            {
              key: "urgent",
              label: t("orders.filters.urgent"),
              value: filters.filters.urgent,
              options: [{ value: "true", label: t("orderUrgent.badge") }],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as "orderType" | "urgent", value)
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        <FilterChips<ReadyTab>
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "unscheduled",
              label: t("tasks.operator.tabUnscheduled"),
              count: counts?.unscheduled,
            },
            {
              value: "scheduled",
              label: t("tasks.operator.tabScheduled"),
              count: counts?.scheduled,
            },
          ]}
        />
        {tab === "scheduled" ? (
          <FilterChips
            value={filters.filters.urgency}
            onChange={(value) => filters.setFilter("urgency", value)}
            options={URGENCY_FILTERS.map((key) => ({
              value: key === "all" ? "" : key,
              label: t(`tasks.warehouse.filters.${key}`),
              count:
                key === "all" ? counts?.urgency.total : counts?.urgency[key],
            }))}
          />
        ) : null}
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<OperatorReadyOrder>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(order) => order.id}
          renderItem={(order) => <ScheduleReadyCard order={order} />}
          emptyIcon={PackageCheck}
          emptyTitle={
            tab === "scheduled"
              ? t("tasks.operator.emptyScheduled")
              : t("tasks.operator.emptyUnscheduled")
          }
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function ScheduleReadyCard({ order }: { order: OperatorReadyOrder }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();
  const { data: formData } = useOrderFormData();
  const assign = useAssignDeliveryDriver(order.id);

  const [open, setOpen] = useState(false);
  // Bu ekranda vaqt majburiy — bo'sh bo'lsa «bugun, kun davomida» dan.
  const [deliveryWindow, setDeliveryWindow] = useState<TimeWindowDraft>(
    () =>
      timeWindowDraftOf(orderTimeWindow(order, "delivery")) ??
      defaultTimeWindowDraft(),
  );
  const [driverId, setDriverId] = useState(order.deliveryDriverId ?? "");
  const [notes, setNotes] = useState(order.deliveryNotes ?? "");

  const isScheduled = Boolean(order.deliveryScheduledAt);
  const isCustomerDelivery = (order.deliveryMode ?? "driver") === "customer";
  const cardTone = resolveOrderHighlightTone({
    orderType: order.orderType,
    isUrgent: order.isUrgent,
    status: order.status,
  });

  return (
    <>
      <Card tone={cardTone} onPress={() => router.push(`/orders/${order.id}`)}>
        <OrderHighlightStrip
          orderType={order.orderType}
          isUrgent={order.isUrgent}
          status={order.status}
          urgentReason={order.urgentReason}
        />
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text variant="subheading">#{order.orderNumber}</Text>
            <Text variant="body" numberOfLines={1}>
              {order.customer?.fullName ?? "—"}
            </Text>
            {order.customer?.address ? (
              <Text variant="caption" tone="muted" numberOfLines={2}>
                {order.customer.address}
              </Text>
            ) : null}
          </View>
          {!order.items?.length ? (
            <Text variant="subheading">{formatMoney(order.totalAmount)}</Text>
          ) : null}
        </View>

        <View className="mt-2">
          {!order.items?.length ? (
            <StatRow
              label={t("tasks.fields.items")}
              value={String(order.itemCount)}
            />
          ) : null}
          {order.deliveryScheduledAt ? (
            <StatRow
              label={t("tasks.operator.scheduleLabel")}
              value={
                describeTimeWindow(t, orderTimeWindow(order, "delivery")) ??
                formatDateTime(order.deliveryScheduledAt)
              }
              icon={CalendarClock}
            />
          ) : null}
          {order.deliveryDriverName ? (
            <StatRow
              label={t("common.fields.driver")}
              value={order.deliveryDriverName}
              icon={Truck}
            />
          ) : null}
        </View>

        {order.items && order.items.length > 0 ? (
          <View className="mt-2">
            <TaskItemsPriceBlock
              items={order.items}
              servicePriceOverrides={order.servicePriceOverrides}
              discountType={order.discountType}
              discountPercent={order.discountPercent}
              discountValue={order.discountValue}
              totalAmount={order.totalAmount}
              paidAmount={order.paidAmount}
              waivedAmount={order.waivedAmount}
              paidCashAmount={order.paidCashAmount}
              paidClickAmount={order.paidClickAmount}
            />
          </View>
        ) : null}

        {isScheduled ? (
          <Badge label={t("tasks.operator.scheduledTitle")} tone="success" />
        ) : null}

        {!isCustomerDelivery ? (
          <Button
            label={
              isScheduled
                ? t("tasks.operator.saveDelivery")
                : t("tasks.operator.scheduleDelivery")
            }
            size="lg"
            fullWidth
            haptic="medium"
            className="mt-2"
            onPress={() => setOpen(true)}
          />
        ) : null}
      </Card>

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={
          isScheduled
            ? t("tasks.operator.editDialogTitle")
            : t("tasks.operator.scheduleDelivery")
        }
        subtitle={t("tasks.operator.scheduleHint")}
        scrollable
      >
        <TimeWindowField
          label={t("tasks.operator.scheduleLabel")}
          value={deliveryWindow}
          optional={false}
          onChange={(next) => next && setDeliveryWindow(next)}
        />

        <Select
          label={t("common.fields.driver")}
          value={driverId}
          onChange={setDriverId}
          options={(formData?.drivers ?? []).map((driver) => ({
            value: driver.id,
            label: driver.fullName,
          }))}
        />

        <TextField
          label={t("common.fields.notes")}
          placeholder={t("tasks.operator.deliveryNotes")}
          value={notes}
          onChangeText={setNotes}
          multiline
        />

        <Button
          label={t("common.actions.save")}
          size="lg"
          fullWidth
          haptic="success"
          loading={assign.isPending}
          disabled={!!timeWindowDraftError(deliveryWindow)}
          onPress={() =>
            assign.mutate(
              {
                deliveryDriverId: driverId || undefined,
                deliveryWindow,
                deliveryNotes: notes.trim() || undefined,
                toastIntent: isScheduled ? "update" : "schedule",
              },
              { onSuccess: () => setOpen(false) },
            )
          }
        />
      </Sheet>
    </>
  );
}
