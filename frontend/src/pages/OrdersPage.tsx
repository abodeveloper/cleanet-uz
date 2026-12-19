import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
import { useCallback, useMemo, useState } from "react";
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
  ConfirmDialog,
  IconActionButton,
  SortableTableHead,
  TableIndexHead,
  TableIndexCell,
  DateRangeFilter,
  type ListFilterConfig,
} from "@/components/common";
import { useListFilters } from "@/hooks/useListFilters";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useOrderViewCounts } from "@/modules/orders/hooks/useOrders";
import { Button } from "@/components/ui/button";
import { OrderStatusCell } from "@/components/orders/OrderStatusCell";
import { OrderAttentionCell } from "@/components/orders/OrderAttentionCell";
import { OrderPaymentBalanceCell } from "@/components/orders/OrderPaymentBalanceCell";
import { FulfillmentModeBadge } from "@/components/orders/FulfillmentModeBadge";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { OrderPhoneCard } from "@/components/orders/OrderPhoneCard";
import { OrderDeadlineCell } from "@/components/orders/OrderDeadlineCell";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common/segment-tabs";
import { StatusGlossaryDialog } from "@/components/orders/StatusGlossaryDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatMoney } from "@/lib/utils";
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
  const { formatDateTime, formatDateTimeCompact } = useFormatDate();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const { orderStatus, orderStatusOnSite } = useLabels();
  const user = useAuthStore((s) => s.user);
  // Obuna tugagan bo'lsa yaratish tugmasi ko'rsatilmaydi — sahifa ochilsa ham
  // server yozuvni rad etadi (sabab bannerda yozilgan).
  const writeBlocked = useSubscriptionWriteBlocked();
  const allowedActions = useCompanyAllowedActions();
  const showCreate = canCreateOrder(user?.role, allowedActions) && !writeBlocked;
  const showDelete = canDeleteOrder(user?.role, allowedActions);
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
    toggleSort,
    setSort,
    resetFilters,
  } = useListFilters(
    {
      status: "",
      /*
       * BOSQICH — bitta URL parametri: `` (odatiy = jarayonda) | closed | all.
       *
       * Har kuni ro'yxatga qaraydigan odam «hozir nima bilan ishlayapmiz?»
       * degan savolga javob izlaydi. Yopilgan buyurtmalar vaqt o'tgani sari
       * to'planib, ochiq ishni ko'mib tashlaydi — arxiv ODATIY ko'rinish
       * bo'lolmaydi.
       *
       * Odatiy holat BO'SH satr bilan saqlanadi: shunda toza URL «Jarayonda»
       * ni ochadi va «Tozalash» ham o'sha yerga qaytaradi (ikkita bayroq
       * bo'lganda «Hammasi» ni tanlab bo'lmasdi — bo'sh qiymat odatiyga
       * qaytib ketardi).
       */
      stage: "",
      // Diqqat chiplari (bir vaqtda bittasi).
      orderType: "",
      urgent: "",
      deadline: "",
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

  /*
   * Ustunlar rejimga MOSLASHADI — jadval ikki xil ishni bir xil ko'rsatmasin.
   *
   * - «Tur» joyida yuvishda umuman yo'q (`order_type` NULL): ustun bo'sh
   *   turgani yaxshi emas, «Standart» deb to'ldirish esa oddiy yolg'on.
   * - «Bajarish turi» rejim tanlangach takror: sarlavhada ham, har qatorda
   *   ham bir xil so'z. Rol bilan chegaralangan xodimda (haydovchi, yuvuvchi,
   *   qadoqlovchi, joyida yuvuvchi) u har doim o'zgarmas — bekorga joy oladi.
   * - Muddat ustuni: sexda va’da va yetkazish ALOHIDA yorliq bilan
   *   (`OrderDeadlineCell`); joyida — tashrif. Bitta sanaga yig‘ilmasin.
   */
  const isOnSiteView = effectiveFulfillmentMode === "on_site";
  const showTypeColumn = !isOnSiteView;
  const showModeColumn = !effectiveFulfillmentMode;
  const deadlineHeader = isOnSiteView
    ? t("tasks.fields.visitAt")
    : t("orders.table.deadline");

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

  /**
   * So'rov parametrlari. `stage` — faqat UI tushunchasi: serverda u ikkita
   * mustaqil bayroqqa yoyiladi (`open` / `closed`), «Hammasi» esa ikkalasiz.
   */
  const listParams = useMemo(() => {
    const { stage, ...rest } = params as Record<string, string>;
    const next: Record<string, string> = { ...rest };
    if (stage === "closed") next.closed = "true";
    else if (stage !== "all") next.open = "true";
    if (fulfillmentScope) next.fulfillmentMode = fulfillmentScope;
    return next;
  }, [params, fulfillmentScope]);




  /*
   * RO'YXAT UCH O'QDAN IBORAT va ular ahamiyat tartibida joylashgan:
   *
   *   1) BOSQICH  — jarayonda / yopilgan (odatiy: jarayonda)
   *   2) TUR      — sexda / joyida
   *   3) DIQQAT   — kechikkan / bugun / shoshilinch / tezkor
   *
   * Ilgari uchalasi bitta chip qatoriga tiqilgan edi va chiplar bir-birini
   * o'chirardi: «Jarayonda» ni tanlab «Kechikkan» ni bosgan odam ochiq
   * ro'yxatdan chiqib ketardi. Endi har o'q o'z qatorida, pastdagisi
   * yuqoridagining ICHIDA ishlaydi.
   */
  const stageValue = filters.stage || "open";

  const setStage = (value: string) =>
    setFilters({
      stage: value === "open" ? "" : value,
      // Yopilganlar orasida «kechikkan/bugun» ma'nosiz — diqqat tozalanadi.
      ...(value === "closed"
        ? { urgent: "", deadline: "", orderType: "" }
        : {}),
    });

  const setFulfillmentMode = useCallback(
    (value: string) =>
      setFilters({
        fulfillmentMode: value === "all" ? "" : value,
        // Rejim almashganda status lug'ati ham boshqa bo'ladi.
        status: "",
        // Joyida yuvishda tur ham, shoshilinch ham yo'q.
        ...(value === "on_site" ? { urgent: "", orderType: "" } : {}),
      }),
    [setFilters],
  );

  /** 3-o'q: bir vaqtda bittasi (nomlangan ko'rinishlar). */
  const focusValue = filters.urgent
    ? "urgent"
    : filters.orderType === "express"
      ? "express"
      : filters.deadline === "overdue"
        ? "overdue"
        : filters.deadline === "today"
          ? "today"
          : "";

  const setFocus = useCallback(
    (value: string) =>
      setFilters({
        urgent: value === "urgent" ? "true" : "",
        orderType: value === "express" ? "express" : "",
        deadline:
          value === "overdue" ? "overdue" : value === "today" ? "today" : "",
      }),
    [setFilters],
  );

  // Chiplardagi sonlar ro'yxat bilan BIR XIL parametrlardan — raqam
  // bosilgandan keyingi natijaga to'g'ri kelsin.
  const { data: viewCounts } = useOrderViewCounts(listParams);

  /*
   * Toolbar tanlovlari — bosqichdan KEYINGI ikki o'q va holat.
   *
   * Ular chip qatori emas, oddiy tanlov: kamdan-kam o'zgaradi, har biri
   * uch-besh variantli va yonma-yon uchta chip qatori sahifani o'qib
   * bo'lmaydigan qilib qo'yardi. Sonlar tanlov NOMIGA yoziladi — chipdagi
   * doiralar shu tariqa yo'qoladi, ma'lumot esa qoladi.
   */
  const toolbarFilters = useMemo(() => {
    const list: ListFilterConfig[] = [];

    if (showFulfillmentFilter) {
      list.push({
        key: "fulfillmentMode",
        label: t("orders.filters.fulfillmentMode"),
        value: filters.fulfillmentMode,
        options: [
          {
            value: "workshop",
            label: t("fulfillmentMode.workshop"),
            count: viewCounts?.workshop,
          },
          {
            value: "on_site",
            label: t("fulfillmentMode.on_site"),
            count: viewCounts?.onSite,
          },
        ],
        onChange: setFulfillmentMode,
      });
    }

    list.push({
      key: "status",
      label: t("orders.filters.status"),
      value: filters.status,
      options: statusFilterOptions,
      onChange: (value: string) => setFilter("status", value),
      help: (
        <StatusGlossaryDialog
          compact
          variant={
            fulfillmentScope === "on_site"
              ? "on_site"
              : fulfillmentScope === "workshop"
                ? "order"
                : "orders"
          }
        />
      ),
    });

    // Arxivda diqqat ma'nosiz — yopilgan buyurtma «kechikkan» bo'lib
    // kutmaydi. Joyida yuvishda esa tur ham, shoshilinch ham yo'q.
    if (stageValue !== "closed") {
      list.push({
        key: "focus",
        label: t("orders.filters.focus"),
        value: focusValue,
        options: [
          {
            value: "overdue",
            label: t("orders.quickFilters.overdue"),
            count: viewCounts?.overdue,
          },
          {
            value: "today",
            label: t("orders.focus.today"),
            count: viewCounts?.today,
          },
          ...(isOnSiteView
            ? []
            : [
                {
                  value: "urgent",
                  label: t("orders.quickFilters.urgent"),
            count: viewCounts?.urgent,
                },
                {
                  value: "express",
                  label: t("orders.quickFilters.express"),
            count: viewCounts?.express,
                },
              ]),
        ],
        onChange: setFocus,
      });
    }

    return list;
  }, [
    t,
    filters.status,
    filters.fulfillmentMode,
    statusFilterOptions,
    showFulfillmentFilter,
    stageValue,
    focusValue,
    isOnSiteView,
    viewCounts,
    setFilter,
    setFocus,
    setFulfillmentMode,
    fulfillmentScope,
  ]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteOrder.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  /*
   * «Tozalash» faqat TORAYTIRISHNI olib tashlaydi, tab joyida qoladi.
   * `hasActiveFilters` tabni ham filtr deb sanaydi — «Hammasi» ning o'zi
   * tozalash tugmasini chiqarib, qatorni surib yuborardi.
   */
  const hasNarrowing =
    Boolean(search.trim()) ||
    Object.entries(filters).some(([key, value]) => key !== "stage" && value);
  const clearNarrowing = () => {
    setSearch("");
    setFilters({
      status: "",
      orderType: "",
      urgent: "",
      deadline: "",
      fulfillmentMode: "",
      period: "",
      dateFrom: "",
      dateTo: "",
    });
  };

  const phoneSort = {
    value: `${sortBy}:${sortOrder}`,
    defaultValue: "createdAt:desc",
    options: [
      { value: "createdAt:desc", label: t("orders.sort.newest") },
      { value: "createdAt:asc", label: t("orders.sort.oldest") },
      { value: "totalAmount:desc", label: t("orders.sort.amountHigh") },
      { value: "totalAmount:asc", label: t("orders.sort.amountLow") },
      { value: "customer:asc", label: t("orders.sort.customer") },
      { value: "status:asc", label: t("orders.sort.status") },
    ],
    onChange: (value: string) => {
      const [column, order] = value.split(":");
      setSort!(column, order as "asc" | "desc");
    },
  };
  // Oynadagi «Tozalash» qidiruvga tegmaydi — u oynada ko'rinmaydi.
  const hasSheetChoice =
    phoneSort.value !== phoneSort.defaultValue ||
    Object.entries(filters).some(([key, value]) => key !== "stage" && value);

  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo};

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("orders.title")}
        description={t("orders.description")}
        icon={ShoppingBag}
        // Yordam — AI yordamchining birinchi savoli (egasi, 2026-12-20).
        showHelp={false}
        action={
          showCreate ? (
            <Button asChild>
              <Link to="/orders/new">
                <Plus size={16} />
                {t("nav.newOrder")}
              </Link>
            </Button>
          ) : null
        }
      />

      {/*
        BOSQICH — sahifaning yagona bo'lim almashtirgichi.
        «Hozir nima bilan ishlayapmiz?» — birinchi savol, shuning uchun
        ro'yxat «Jarayonda» dan ochiladi, arxiv esa yonida turadi.

        Qolgan o'qlar (bajarish turi, diqqat) toolbar ichida oddiy tanlov
        bo'lib turadi: ular kamdan-kam o'zgaradi va ularni ham chip qatori
        qilib qo'yish sahifani filtr sho'rvasiga aylantirardi.
      */}
      <div className={cn(segmentTabsShell, 'w-full sm:w-fit')}>
        <Tabs value={stageValue} onValueChange={setStage}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="open" className={segmentTabsTrigger}>
              {t("orders.quickFilters.open")}
              {viewCounts ? (
                <span className={segmentTabsCountBadge}>
                  {viewCounts.open}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="closed" className={segmentTabsTrigger}>
              {t("orders.stage.closed")}
              {viewCounts ? (
                <span className={segmentTabsCountBadge}>
                  {viewCounts.closed}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="all" className={segmentTabsTrigger}>
              {t("orders.quickFilters.all")}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <PaginatedListView<Order>
        toolbar={
          <ListToolbar
            embedded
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
            showClear={hasSheetChoice}
            onClear={() => resetFilters(["stage"])}
            sort={phoneSort}
            resultsLabel={(count) => t("orders.filters.showResults", { count })}
          />
        }
        queryKey={queryKeys.orders.all}
        url="/orders"
        params={listParams}
        emptyTitle={t("orders.empty.title")}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={hasNarrowing ? clearNarrowing : clearAll}
        emptyAction={
          showCreate ? (
            <Button asChild>
              <Link to="/orders/new">{t("nav.newOrder")}</Link>
            </Button>
          ) : undefined
        }
      >
        {(orders, { rowOffset }) => (
          /*
            12 ustun — keng ekranda to'liq, torida yon tomonga suriladi. Ularni
            1440px ga tiqish rad etilgan (egasi, 2026-12-18): kataklar bir-biriga
            yopishib, belgilar yo'qolgan edi. Surilganda qaysi buyurtma ekani
            yo'qolmasin — buyurtma raqami chapda qotib turadi.
          */
          <Table phone="cards" className="sm:[&_td]:px-4 sm:[&_th]:px-4">
            {/* Telefonda saralash filtr oynasida. */}
            {isPhone ? null : (
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <SortableTableHead
                  label={t("orders.table.orderNumber")}
                  column="orderNumber"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                  className="sticky left-0 z-20 shadow-[inset_-1px_-1px_0_var(--color-divider)] bg-[color-mix(in_srgb,var(--color-muted)_40%,var(--color-card))]"
                />
                <SortableTableHead
                  label={t("common.fields.customer")}
                  column="customer"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                {showTypeColumn ? (
                  <TableHead>{t("orders.table.orderType")}</TableHead>
                ) : null}
                <TableHead className="whitespace-nowrap">
                  {deadlineHeader}
                </TableHead>
                {showModeColumn ? (
                  <TableHead>{t("orders.table.fulfillmentMode")}</TableHead>
                ) : null}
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
                  className="whitespace-nowrap text-right"
                />
                <TableHead className="whitespace-nowrap text-right">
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
            )}
            <TableBody>
              {orders.map((order, index) => {
                const deletable =
                  showDelete &&
                  order.status === "pending" &&
                  Number(order.paidAmount) === 0;
                if (isPhone) {
                  return (
                    <TableRow
                      key={order.id}
                      className="cursor-pointer active:bg-muted/60"
                      onClick={() => navigate(`/orders/${order.id}`)}
                    >
                      <TableCell colSpan={2}>
                        <OrderPhoneCard
                          order={order}
                          showMode={showModeColumn}
                          onDelete={deletable ? () => setDeleteTarget(order) : undefined}
                        />
                      </TableCell>
                    </TableRow>
                  );
                }
                return (
                  <TableRow
                    key={order.id}
                    className="group/row cursor-pointer"
                    onClick={() => navigate(`/orders/${order.id}`)}
                  >
                    <TableIndexCell index={index} rowOffset={rowOffset} />
                    <TableCell className="sticky left-0 z-10 whitespace-nowrap bg-card shadow-[inset_-1px_-1px_0_var(--color-divider)] font-semibold transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--color-muted)_40%,var(--color-card))]">
                      <span className="inline-flex items-center gap-1">
                        № {order.orderNumber}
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
                    {showTypeColumn ? (
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {order.fulfillmentMode === "on_site" ? (
                            /*
                              «Hammasi» ko'rinishida joyida yuvish qatori ham
                              shu ustunga tushadi. Unda tur YO'Q — ilgari bu
                              yerda «Standart» badge chiqib turardi, ya'ni
                              jadval mavjud bo'lmagan kelishuvni ko'rsatardi.
                            */
                            <span className="text-muted-foreground">—</span>
                          ) : order.isUrgent || order.orderType === "express" ? (
                            <>
                              <OrderBadges
                                orderType={order.orderType}
                                isUrgent={order.isUrgent}
                                status={order.status}
                              />
                              {/* Sabab belgi ICHIDA edi va ustunni 326px ga
                                  cho'zardi — endi ostida, to'lig'i title da. */}
                              {order.isUrgent && order.urgentReason?.trim() ? (
                                <p
                                  className="line-clamp-2 w-full min-w-28 text-xs leading-4 text-muted-foreground"
                                  title={order.urgentReason.trim()}
                                >
                                  {order.urgentReason.trim()}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            // Oddiy holat — belgisiz: «Tezkor» / «Shoshilinch» ajralsin.
                            <span className="text-muted-foreground">
                              {t("orderType.standard")}
                            </span>
                          )}
                        </div>
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <OrderDeadlineCell order={order} />
                    </TableCell>
                    {showModeColumn ? (
                      <TableCell>
                        <FulfillmentModeBadge
                          mode={order.fulfillmentMode}
                          short
                        />
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <OrderStatusCell order={order} />
                    </TableCell>
                    <TableCell>
                      <OrderAttentionCell order={order} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      {formatMoney(order.totalAmount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <OrderPaymentBalanceCell order={order} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      <span title={formatDateTime(order.createdAt)}>
                        {formatDateTimeCompact(order.createdAt)}
                      </span>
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
                        {deletable && (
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
