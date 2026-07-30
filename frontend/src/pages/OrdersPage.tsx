import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, Plus, ShoppingBag, Trash2, Zap } from "lucide-react";
import { queryKeys } from "@/api";
import { type Order, useDeleteOrder } from "@/modules/orders";
import { useAuthStore } from "@/stores/auth-store";
import { canCreateOrder, canDeleteOrder } from "@/lib/role-access";
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  ConfirmDialog,
  IconActionButton,
  SortableTableHead,
  TableIndexHead,
  TableIndexCell,
  DateRangeFilter,
  DateRangeChips,
} from "@/components/common";
import { useListFilters } from "@/hooks/useListFilters";
import { Button } from "@/components/ui/button";
import { OrderStatusCell } from "@/components/orders/OrderStatusCell";
import { OrderAttentionCell } from "@/components/orders/OrderAttentionCell";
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
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";

export function OrdersPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatusOptions, orderPriorityOptions } = useLabels();
  const user = useAuthStore((s) => s.user);
  const showCreate = canCreateOrder(user?.role);
  const showDelete = canDeleteOrder(user?.role);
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
    toggleSort,
  } = useListFilters(
    { status: "", priority: "", fulfillmentMode: "", period: "", dateFrom: "", dateTo: "" },
    300,
    { defaultSortBy: "createdAt", defaultSortOrder: "desc" },
  );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteOrder.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("orders.title")}
        description={t("orders.description")}
        icon={ShoppingBag}
        action={
          <div className="flex flex-wrap gap-2">
            <StatusGlossaryDialog variant="order" />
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
        filters={[
          {
            key: "status",
            label: t("orders.filters.status"),
            value: filters.status,
            options: orderStatusOptions,
            onChange: (value) => setFilter("status", value),
          },
          {
            key: "priority",
            label: t("orders.filters.priority"),
            value: filters.priority,
            options: orderPriorityOptions,
            onChange: (value) => setFilter("priority", value),
          },
          {
            key: "fulfillmentMode",
            label: t("orders.filters.fulfillmentMode"),
            value: filters.fulfillmentMode,
            options: [
              { value: "workshop", label: t("fulfillmentMode.workshop") },
              { value: "on_site", label: t("fulfillmentMode.on_site") },
            ],
            onChange: (value) => setFilter("fulfillmentMode", value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <DateRangeChips value={dateRangeValue} onChange={setFilters} />

      <PaginatedListView<Order>
        queryKey={queryKeys.orders.all}
        url="/orders"
        params={params}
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
                <TableHead>{t("orders.table.priority")}</TableHead>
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
                <SortableTableHead
                  label={t("common.fields.paid")}
                  column="paidAmount"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                  className="whitespace-nowrap"
                />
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
                const remaining =
                  Number(order.totalAmount) - Number(order.paidAmount);
                return (
                  <TableRow
                    key={order.id}
                    className={cn(
                      "cursor-pointer",
                      order.status === "cancelled"
                        ? "bg-destructive/10 hover:bg-destructive/15 dark:bg-destructive/15 dark:hover:bg-destructive/20"
                        : order.priority === "express" &&
                            "bg-warning/10 hover:bg-warning/15 dark:bg-warning/15 dark:hover:bg-warning/20",
                    )}
                    onClick={() => navigate(`/orders/${order.id}`)}
                  >
                    <TableIndexCell index={index} rowOffset={rowOffset} />
                    <TableCell className="font-semibold text-primary">
                      #{order.orderNumber}
                    </TableCell>
                    <TableCell>{order.customer?.fullName ?? "—"}</TableCell>
                    <TableCell>
                      {order.priority === "express" ? (
                        <Badge variant="warning" className="gap-1">
                          <Zap className="size-3" />
                          {t("orderPriority.express")}
                        </Badge>
                      ) : (
                        <Badge variant="muted">
                          {t("orderPriority.normal")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={order.fulfillmentMode === "on_site" ? "success" : "muted"}>
                        {t(`fulfillmentMode.${order.fulfillmentMode ?? "workshop"}`)}
                      </Badge>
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
                      <span
                        className={
                          remaining > 0 ? "text-amber-600" : "text-emerald-600"
                        }
                      >
                        {formatMoney(order.paidAmount)}
                      </span>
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
          number: deleteTarget?.orderNumber ?? "",
        })}
        onConfirm={handleDelete}
        isLoading={deleteOrder.isPending}
      />
    </div>
  );
}
