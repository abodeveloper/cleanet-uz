import { useLocalSearchParams, useRouter } from "expo-router";
import { describeTimeWindow, orderTimeWindow } from "@/modules/orders/utils/time-window";
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  PackageOpen,
  Truck,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type {
  CompletePaymentFormData,
  OperatorReadyOrder,
} from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  formatDispatchAwaitingLabel,
  formatDispatchDoneElapsed,
  resolveWorkshopDispatchWait,
} from "@/modules/orders/utils/workshop-dispatch-wait";
import {
  useConfirmCustomerCollect,
  useOperatorReadyCounts,
  useReleaseWorkshop,
  useUndoWorkshopDispatch,
} from "@/modules/orders";
import { useActionAccess } from "@/modules/companies/hooks/useCompanyBranding";
import {
  Badge,
  Button,
  Card,
  ConfirmSheet,
  FilterBar,
  FilterChips,
  InfiniteList,
  ScreenHeader,
  SearchField,
  StatRow,
  Text,
} from "~/components/ui";
import { useLabels, useFormatDate, useTranslation } from "~/i18n";
import { formatMoney } from "~/lib/format";
import { useListFilters } from "~/lib/use-list-filters";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import { TaskItemsPriceBlock } from "~/features/tasks/TaskItemsPriceBlock";
import { PaymentSheet } from "~/features/payments/PaymentSheet";
import { useInfiniteList } from "~/lib/use-infinite-list";
import { useRouteFilterSeed } from "~/lib/use-route-filter-seed";

type DispatchTab = "all" | "driver" | "customer";

/** Sexdan berish — Sexga qabul jufti. */
export default function DispatchScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { canDispatch } = useActionAccess();
  const [tab, setTab] = useState<DispatchTab>("all");
  const { data: counts } = useOperatorReadyCounts();

  const filters = useListFilters(
    { orderType: "", urgent: "" },
    { withDateRange: false },
  );

  const routeParams = useLocalSearchParams<{ tab?: string }>();
  useRouteFilterSeed(
    routeParams.tab ?? "",
    useCallback(() => {
      if (
        routeParams.tab === "all" ||
        routeParams.tab === "driver" ||
        routeParams.tab === "customer"
      ) {
        setTab(routeParams.tab);
      }
    }, [routeParams.tab]),
  );

  const params = {
    ...filters.params,
    scheduled: "dispatch" as const,
    ...(tab === "all" ? {} : { deliveryMode: tab }),
  };

  const list = useInfiniteList<OperatorReadyOrder>(
    ["orders", "operator-ready"],
    "/orders/operator-ready",
    { params },
  );

  const emptyTitle =
    tab === "customer"
      ? t("tasks.dispatchPage.emptyCustomer")
      : tab === "driver"
        ? t("tasks.dispatchPage.emptyDriver")
        : t("tasks.operator.emptyDispatch");

  return (
    <>
      <ScreenHeader
        title={t("tasks.dispatchPage.title")}
        subtitle={t("tasks.dispatchPage.description")}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t("tasks.operator.searchPlaceholder")}
        />
        <FilterChips<DispatchTab>
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "all",
              label: t("tasks.dispatchPage.tab.all"),
              count: counts?.dispatch,
            },
            {
              value: "driver",
              label: t("tasks.dispatchPage.tab.driver"),
              count: counts?.dispatchDriver,
            },
            {
              value: "customer",
              label: t("tasks.dispatchPage.tab.customer"),
              count: counts?.dispatchCustomer,
            },
          ]}
        />
        <FilterBar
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
          renderItem={(order) => (
            <DispatchOrderCard order={order} canDispatch={canDispatch} />
          )}
          emptyIcon={PackageOpen}
          emptyTitle={emptyTitle}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>
    </>
  );
}

function DispatchOrderCard({
  order,
  canDispatch,
}: {
  order: OperatorReadyOrder;
  canDispatch: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();
  const confirmCustomerCollect = useConfirmCustomerCollect(order.id);
  const releaseWorkshop = useReleaseWorkshop();
  const undoWorkshopDispatch = useUndoWorkshopDispatch();

  const [confirmRelease, setConfirmRelease] = useState(false);
  const [confirmUndoDispatch, setConfirmUndoDispatch] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);

  const isScheduled = Boolean(order.deliveryScheduledAt);
  const isCustomerDelivery = (order.deliveryMode ?? "driver") === "customer";
  const needsRelease = !order.workshopReleasedAt;
  const needsStaffConfirm = needsRelease && !order.workshopDispatchStaffAt;
  const driverWaiting =
    needsRelease &&
    !!order.workshopDispatchDriverAt &&
    !order.workshopDispatchStaffAt &&
    !isCustomerDelivery;
  const awaitingDriver =
    needsRelease && !!order.workshopDispatchStaffAt && !isCustomerDelivery;
  const showRelease =
    canDispatch && needsStaffConfirm && isScheduled && !isCustomerDelivery;
  const showAwaitingDriver = canDispatch && awaitingDriver;
  const showCustomerCollect = canDispatch && isCustomerDelivery;
  const remaining = Math.max(
    0,
    Number(order.totalAmount ?? 0) -
      Number(order.paidAmount ?? 0) -
      Number(order.waivedAmount ?? 0),
  );
  const canUndoStaffDispatch =
    canDispatch &&
    !!order.workshopDispatchStaffAt &&
    !isCustomerDelivery &&
    order.status === "ready_for_delivery";
  const showDispatchProgress =
    needsRelease &&
    !isCustomerDelivery &&
    (isScheduled ||
      !!order.workshopDispatchStaffAt ||
      !!order.workshopDispatchDriverAt);
  const [dispatchNow, setDispatchNow] = useState(() => Date.now());
  useEffect(() => {
    if (!showDispatchProgress) return;
    setDispatchNow(Date.now());
    const id = setInterval(() => setDispatchNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, [
    showDispatchProgress,
    order.workshopDispatchStaffAt,
    order.workshopDispatchDriverAt,
  ]);
  const dispatchWait = useMemo(
    () =>
      resolveWorkshopDispatchWait({
        staffAt: order.workshopDispatchStaffAt,
        driverAt: order.workshopDispatchDriverAt,
        nowMs: dispatchNow,
      }),
    [
      order.workshopDispatchStaffAt,
      order.workshopDispatchDriverAt,
      dispatchNow,
    ],
  );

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
          {/*
            OMBOR JOYI — birinchi savol «buyum qayerda?»: uni javondan
            olib kelish kerak. Qadoqlash javoni bu paytda eskirgan.
          */}
          {order.warehouseLocation ? (
            <StatRow
              label={t("orderDetail.physicalLocationLabels.warehouse_location")}
              value={order.warehouseLocation}
              icon={Archive}
            />
          ) : null}
          {order.deliveryScheduledAt ? (
            <StatRow
              label={t("tasks.operator.scheduleLabel")}
              value={describeTimeWindow(t, orderTimeWindow(order, "delivery")) ??
                formatDateTime(order.deliveryScheduledAt)}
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

        {showDispatchProgress ? (
          <View
            className={`mt-2 gap-2 rounded-xl border px-3 py-3 ${
              dispatchWait.waitingOn === "staff"
                ? "border-amber-200 bg-amber-50"
                : dispatchWait.waitingOn === "driver"
                  ? "border-sky-200 bg-sky-50"
                  : "border-border/70 bg-muted/40"
            }`}
          >
            <View className="flex-row items-center gap-2">
              <View className="min-w-0 flex-1">
                <Text variant="caption" className="font-medium">
                  {t("tasks.dispatch.staffStep")}
                </Text>
                <Text variant="caption" tone="muted">
                  {dispatchWait.staffDone
                    ? t("tasks.dispatch.stepDone")
                    : dispatchWait.waitingOn === "staff"
                      ? t("tasks.dispatch.stepWaiting")
                      : t("tasks.dispatch.stepIdle")}
                </Text>
              </View>
              <Text variant="caption" tone="muted">
                →
              </Text>
              <View className="min-w-0 flex-1 items-end">
                <Text variant="caption" className="font-medium">
                  {t("tasks.dispatch.driverStep")}
                </Text>
                <Text variant="caption" tone="muted">
                  {dispatchWait.driverDone
                    ? t("tasks.dispatch.stepDone")
                    : dispatchWait.waitingOn === "driver"
                      ? t("tasks.dispatch.stepWaiting")
                      : t("tasks.dispatch.stepIdle")}
                </Text>
              </View>
            </View>
            {dispatchWait.waitingMinutes != null ? (
              <View className="items-center">
                <View
                  className={`rounded-full px-2.5 py-1 ${
                    dispatchWait.waitingOn === "staff"
                      ? "bg-amber-500/15"
                      : "bg-sky-500/15"
                  }`}
                >
                  <Text variant="caption" className="font-medium">
                    {formatDispatchDoneElapsed(dispatchWait.waitingMinutes, t)}
                  </Text>
                </View>
              </View>
            ) : null}
            <Text variant="caption" className="text-center">
              {driverWaiting
                ? t("tasks.operator.driverWaitingHint")
                : awaitingDriver
                  ? t("tasks.operator.awaitingDriverConfirm")
                  : t("tasks.operator.dispatchHint")}
            </Text>
          </View>
        ) : null}

        {isScheduled && !isCustomerDelivery ? (
          <Badge label={t("tasks.operator.scheduledTitle")} tone="success" />
        ) : null}

        {showRelease ? (
          <Button
            label={t("tasks.operator.releaseAction")}
            icon={PackageOpen}
            size="lg"
            fullWidth
            haptic="medium"
            className="mt-2"
            onPress={() => setConfirmRelease(true)}
          />
        ) : showAwaitingDriver ? (
          <Button
            label={formatDispatchAwaitingLabel(
              t("tasks.operator.awaitingDriverConfirm"),
              order.workshopDispatchStaffAt,
              t,
              dispatchNow,
            )}
            size="lg"
            fullWidth
            variant="outline"
            disabled
            className="mt-2"
          />
        ) : showCustomerCollect ? (
          <Button
            label={
              confirmCustomerCollect.isPending
                ? t("orderDetail.actions.customerCollecting")
                : t("orderDetail.actions.customerCollect")
            }
            icon={CheckCircle2}
            size="lg"
            fullWidth
            haptic="success"
            className="mt-2"
            disabled={confirmCustomerCollect.isPending}
            onPress={() => setPaymentOpen(true)}
          />
        ) : null}
        {canUndoStaffDispatch ? (
          <Button
            label={t("tasks.operator.undoStaffDispatch")}
            size="md"
            fullWidth
            variant="outline"
            className="mt-2"
            onPress={() => setConfirmUndoDispatch(true)}
          />
        ) : null}
      </Card>

      <PaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        amountDue={remaining}
        loading={confirmCustomerCollect.isPending}
        title={t("tasks.operator.customerCollectPaymentTitle")}
        orderId={order.id}
        existingOnlinePayment={order.pendingOnlinePayment}
        customerPhone={order.customer?.phoneNumber}
        onSubmit={(data: CompletePaymentFormData) =>
          confirmCustomerCollect.mutate(data, {
            onSuccess: () => setPaymentOpen(false),
          })
        }
      />

      <ConfirmSheet
        visible={confirmRelease}
        onClose={() => setConfirmRelease(false)}
        title={t("tasks.operator.releaseConfirmTitle")}
        description={t("tasks.operator.releaseConfirmDesc")}
        confirmLabel={t("tasks.operator.releaseAction")}
        loading={releaseWorkshop.isPending}
        onConfirm={() =>
          releaseWorkshop.mutate(order.id, {
            onSuccess: () => setConfirmRelease(false),
          })
        }
      />

      <ConfirmSheet
        visible={confirmUndoDispatch}
        onClose={() => setConfirmUndoDispatch(false)}
        title={t("tasks.operator.undoStaffDispatchTitle")}
        description={t("tasks.operator.undoStaffDispatchDesc")}
        confirmLabel={t("tasks.operator.undoStaffDispatch")}
        destructive
        loading={undoWorkshopDispatch.isPending}
        onConfirm={() =>
          undoWorkshopDispatch.mutate(order.id, {
            onSuccess: () => setConfirmUndoDispatch(false),
          })
        }
      />
    </>
  );
}
