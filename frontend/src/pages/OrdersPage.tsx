import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { queryKeys } from "@/api";
import { useSubscriptionWriteBlocked } from "@/modules/subscription";
import { type Order, useDeleteOrder } from "@/modules/orders";
import { useAuthStore } from "@/stores/auth-store";
import { canCreateOrder, canDeleteOrder, ordersFulfillmentScope, canFilterOrdersByFulfillmentMode } from "@/lib/role-access";
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  FilterCountChips,
  ConfirmDialog,
  IconActionButton,
  SortableTableHead,
  TableIndexHead,
  TableIndexCell,
  DateRangeFilter
} from "@/components/common";
import { useListFilters } from "@/hooks/useListFilters";
import { useOpsQueueCounts } from "@/modules/orders/hooks/useOrders";
import { Button } from "@/components/ui/button";
import { OrderStatusCell } from "@/components/orders/OrderStatusCell";
import { OrderAttentionCell } from "@/components/orders/OrderAttentionCell";
import { OrderPaymentBalanceCell } from "@/components/orders/OrderPaymentBalanceCell";
import { FulfillmentModeBadge } from "@/components/orders/FulfillmentModeBadge";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { effectiveDeadline } from "@/modules/orders/utils/deadline-urgency";
import { StatusGlossaryDialog } from "@/components/orders/StatusGlossaryDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { cn, formatMoney, orderCardHighlightClass } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import {
  ON_SITE_ORDER_STATUS_FLOW,
  ORDER_STATUS_FLOW,
} from "@/lib/order-status-flow";
import { buildOrderStatusFilterOptions } from "@/lib/order-status-labels";

export function OrdersPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, orderStatusOnSite } = useLabels();
  const user = useAuthStore((s) => s.user);
  // Obuna tugagan bo'lsa yaratish tugmasi ko'rsatilmaydi — sahifa ochilsa ham
  // server yozuvni rad etadi (sabab bannerda yozilgan).
  const writeBlocked = useSubscriptionWriteBlocked();
  const showCreate = canCreateOrder(user?.role) && !writeBlocked;
  const showDelete = canDeleteOrder(user?.role);
  const fulfillmentScope = ordersFulfillmentScope(user?.role);
  const showFulfillmentFilter = canFilterOrdersByFulfillmentMode(user?.role);
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const deleteOrder = useDeleteOrder();
  const {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    clearAll,
    hasActiveFilters,
    params,
    sortBy,
    sortOrder,
    toggleSort} = useListFilters(
    {
      status: "",
      // Tez-filtr chiplari shu to'rtasini boshqaradi (bir vaqtda bittasi).
      orderType: "",
      urgent: "",
      deadline: "",
      open: "",
      fulfillmentMode: "",
      period: "",
      dateFrom: "",
      dateTo: "",
    },
    300,
    { defaultSortBy: "createdAt", defaultSortOrder: "desc" },
  );

  const effectiveFulfillmentMode =
    fulfillmentScope ?? (filters.fulfillmentMode || undefined);

  const statusFilterOptions = useMemo(
    () =>
      buildOrderStatusFilterOptions(
        effectiveFulfillmentMode,
        orderStatus,
        orderStatusOnSite,
        ORDER_STATUS_FLOW,
        ON_SITE_ORDER_STATUS_FLOW,
      ),
    [effectiveFulfillmentMode, orderStatus, orderStatusOnSite],
  );

  const listParams = useMemo(() => {
    if (!fulfillmentScope) return params;
    return { ...params, fulfillmentMode: fulfillmentScope };
  }, [params, fulfillmentScope]);

  const toolbarFilters = useMemo(() => {
    const base = [
      {
        key: "status",
        label: t("orders.filters.status"),
        value: filters.status,
        options: statusFilterOptions,
        onChange: (value: string) => setFilter("status", value)},
    ];
    if (!showFulfillmentFilter) return base;
    return [
      ...base,
      {
        key: "fulfillmentMode",
        label: t("orders.filters.fulfillmentMode"),
        value: filters.fulfillmentMode,
        options: [
          { value: "workshop", label: t("fulfillmentMode.workshop") },
          { value: "on_site", label: t("fulfillmentMode.on_site") },
        ],
        onChange: (value: string) => {
          setFilters({ fulfillmentMode: value, status: "" });
        }},
    ];
  }, [
    t,
    filters.status,
    filters.fulfillmentMode,
    statusFilterOptions,
    showFulfillmentFilter,
    setFilter,
    setFilters,
  ]);

  // «Shoshilinch» soni — sidebar badge'i bilan bir manbadan.
  const { data: opsCounts } = useOpsQueueCounts(true);

  /**
   * Tez-filtr: alohida paramlar bitta chip qatoriga yig'ilgan. Alohida
   * sahifa ochilmaydi — shoshilinch ro'yxati shu jadvalning filtri
   * (`/orders?urgent=true` — havola qilinadi, sidebar badge'i shu yerga olib keladi).
   */
  const quickFilter = filters.urgent
    ? "urgent"
    : filters.open
      ? "open"
      : filters.orderType === "express"
        ? "express"
        : filters.deadline === "overdue"
          ? "overdue"
          : "";

  const setQuickFilter = (value: string) =>
    setFilters({
      urgent: value === "urgent" ? "true" : "",
      open: value === "open" ? "true" : "",
      orderType: value === "express" ? "express" : "",
      deadline: value === "overdue" ? "overdue" : "",
    });

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteOrder.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo};

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("orders.title")}
        description={t("orders.description")}
        icon={ShoppingBag}
        action={
          <div className="flex flex-wrap gap-2">
            <StatusGlossaryDialog
              variant={
                fulfillmentScope === "on_site"
                  ? "on_site"
                  : fulfillmentScope === "workshop"
                    ? "order"
                    : "orders"
              }
            />
            {showCreate ? (
              <Button asChild>
                <Link to="/orders/new">
                  <Plus size={16} />
                  {t("nav.newOrder")}
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t("orders.searchPlaceholder")}
        dateFilter={
          <DateRangeFilter
            value={dateRangeValue}
            onChange={setFilters}
            label={t("common.dateFilter.byCreated")}
          />
        }
        filters={toolbarFilters}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <FilterCountChips
        activeValue={quickFilter}
        onSelect={setQuickFilter}
        items={[
          { value: "", label: t("orders.quickFilters.all") },
          {
            value: "open",
            label: t("orders.quickFilters.open"),
            count: opsCounts?.open,
          },
          // «Shoshilinch» va «Tezkor» — sex oqimining tushunchalari. Joyida
          // yuvuvchining ro'yxatida ikkalasi ham har doim bo'sh chiqardi:
          // u yerda na buyurtma turi, na shoshilinch bor (ustuvorlikni
          // tashrif vaqti aytadi).
          ...(fulfillmentScope === "on_site"
            ? []
            : [
                {
                  value: "urgent",
                  label: t("orders.quickFilters.urgent"),
                  count: opsCounts?.urgent,
                },
                {
                  value: "express",
                  label: t("orders.quickFilters.express"),
                  count: opsCounts?.express,
                },
              ]),
          {
            value: "overdue",
            label: t("orders.quickFilters.overdue"),
            count: opsCounts?.overdue,
          },
        ]}
      />

      <PaginatedListView<Order>
        queryKey={queryKeys.orders.all}
        url="/orders"
        params={listParams}
        emptyTitle={t("orders.empty.title")}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
        emptyAction={
          showCreate ? (
            <Button asChild>
              <Link to="/orders/new">{t("nav.newOrder")}</Link>
            </Button>
          ) : undefined
        }
      >
        {(orders, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <SortableTableHead
                  label={t("orders.table.orderNumber")}
                  column="orderNumber"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t("common.fields.customer")}
                  column="customer"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <TableHead>{t("orders.table.orderType")}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t("orders.table.deadline")}
                </TableHead>
                <TableHead>{t("orders.table.fulfillmentMode")}</TableHead>
                <SortableTableHead
                  label={t("common.fields.status")}
                  column="status"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <TableHead className="whitespace-nowrap">
                  {t("orders.table.attention")}
                </TableHead>
                <SortableTableHead
                  label={t("common.fields.total")}
                  column="totalAmount"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                  className="whitespace-nowrap"
                />
                <TableHead className="whitespace-nowrap">
                  {t("common.fields.remaining")}
                </TableHead>
                <SortableTableHead
                  label={t("common.fields.createdAt")}
                  column="createdAt"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <TableHead className="text-right">
                  {t("common.fields.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order, index) => {
                return (
                  <TableRow
                    key={order.id}
                    className={cn(
                      "cursor-pointer",
                      orderCardHighlightClass({
                        orderType: order.orderType,
                        isUrgent: order.isUrgent,
                        status: order.status,
                        fulfillmentMode: order.fulfillmentMode,
                        interactive: true,
                      }),
                    )}
                    onClick={() => navigate(`/orders/${order.id}`)}
                  >
                    <TableIndexCell index={index} rowOffset={rowOffset} />
                    <TableCell className="font-semibold text-primary">
                      <span className="inline-flex items-center gap-1">
                        #{order.orderNumber}
                        {order.status === "completed" ? (
                          <span
                            className="text-emerald-600 dark:text-emerald-400"
                            aria-label={
                              order.fulfillmentMode === "on_site"
                                ? t("orderStatusOnSite.completed")
                                : t("orderStatus.completed")
                            }
                          >
                            ✓
                          </span>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell>{order.customer?.fullName ?? "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {order.isUrgent || order.orderType === "express" ? (
                          <OrderBadges
                            orderType={order.orderType}
                            isUrgent={order.isUrgent}
                            reason={order.urgentReason}
                            status={order.status}
                          />
                        ) : (
                          <Badge variant="muted">
                            {t("orderType.standard")}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const deadlineAt = effectiveDeadline(
                          order.deliveryScheduledAt,
                          order.promisedAt,
                        );
                        return (
                          <div className="flex flex-col items-start gap-1">
                            {deadlineAt ? (
                              <span className="whitespace-nowrap text-sm tabular-nums">
                                {formatDateTime(deadlineAt)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            <DeadlineBadge
                              deliveryScheduledAt={order.deliveryScheduledAt}
                              promisedAt={order.promisedAt}
                              status={order.status}
                              deliveredAt={order.deliveredAt}
                              completedAt={order.completedAt}
                              fulfillmentMode={order.fulfillmentMode}
                              pickedUpAt={order.pickedUpAt}
                            />
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      <FulfillmentModeBadge
                        mode={order.fulfillmentMode}
                        short
                      />
                    </TableCell>
                    <TableCell>
                      <OrderStatusCell order={order} />
                    </TableCell>
                    <TableCell>
                      <OrderAttentionCell order={order} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatMoney(order.totalAmount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <OrderPaymentBalanceCell order={order} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDateTime(order.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <IconActionButton
                          label={t("common.actions.view")}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/orders/${order.id}`);
                          }}
                        >
                          <Eye className="size-4" />
                        </IconActionButton>
                        {showDelete &&
                          order.status === "pending" &&
                          Number(order.paidAmount) === 0 && (
                            <IconActionButton
                              label={t("common.actions.delete")}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(order);
                              }}
                            >
                              <Trash2 className="size-4" />
                            </IconActionButton>
                          )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t("orders.delete.title")}
        description={t("orders.delete.description", {
          number: deleteTarget?.orderNumber ?? ""})}
        onConfirm={handleDelete}
        isLoading={deleteOrder.isPending}
      />
    </div>
  );
}
