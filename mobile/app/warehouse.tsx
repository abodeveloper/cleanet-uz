import { useRouter } from "expo-router";
import { TimeWindowField } from "~/features/orders/TimeWindowField";
import {
  defaultTimeWindowDraft,
  orderTimeWindow,
  retrievalDayDraft,
  timeWindowDraftError,
  timeWindowDraftOf,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import {
  Archive,
  MapPin,
  Package,
  PackageCheck,
  Pencil,
  Truck,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  useCompanyAllowedActions,
  useCompanyFieldRules,
  useCompanyPermissions,
} from "@/modules/companies/hooks/useCompanyBranding";
import { canAccessWarehouse, canDoAction } from "@/lib/role-access";
import type { WarehouseOrder } from "@/modules/orders";
import {
  resolveRetrievalDate,
  useAssignDeliveryDriver,
  useConfirmStorage,
  useOrderFormData,
  useUpdateStorage,
  useWarehouseCounts,
  warehouseOriginSlot,
} from "@/modules/orders";
import { queryKeys } from "~/api";
import {
  ActionRow,
  Badge,
  Button,
  Card,
  DatetimeField,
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
import { useFormatDate, useTranslation } from "~/i18n";
import { isFieldRequired, isFieldVisible } from "~/lib/field-rules";
import {
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "~/lib/format-date";
import { useInfiniteList } from "~/lib/use-infinite-list";
import { useListFilters } from "~/lib/use-list-filters";
import { useCurrentRole } from "~/stores/auth-store";
import { useThemeColors } from "~/theme/ThemeProvider";
import { WarehouseLocationPicker } from "~/features/orders/SlotPicker";

const URGENCY_FILTERS = ["", "overdue", "today", "upcoming"] as const;

/** Ombor — vaqtincha saqlashga qo'yilgan buyurtmalar va joylashtirish. */
export default function WarehouseScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const allowedActions = useCompanyAllowedActions();
  const perms = useCompanyPermissions();
  const canView = canAccessWarehouse(role, allowedActions, perms);
  useEffect(() => {
    if (allowedActions === undefined && role && role !== "company_admin")
      return;
    if (!canView) router.replace("/");
  }, [allowedActions, canView, role, router]);

  if (!canView) return null;
  const filters = useListFilters<{ status: string; urgency: string }>({
    status: "",
    urgency: "",
  });

  /*
   * Ombor sahifasida IKKI xil ish bor va ular aralashmasligi kerak:
   * «Omborga qo'yish» — bajariladigan navbat (sidebar badge'i shuni
   * sanaydi), «Omborda» — javonda turgan zaxira.
   *
   * Ikkala bo'lim ham sahifani ocha oladigan HAR KIMGA ko'rinadi: javonga
   * qo'ygan odam o'sha javondan buyumni topishi ham kerak.
   */
  const stage = filters.filters.status || "pending_storage";
  const { data: counts } = useWarehouseCounts({ status: stage }, canView);

  const list = useInfiniteList<WarehouseOrder>(
    queryKeys.orders.all,
    "/orders/warehouse",
    {
      params: { ...filters.params, status: stage },
    },
  );

  // Qadoqlovchida status filtr emas — rol chegarasi; «faol filtr» faqat
  // qidiruv va shoshilinchlikdan hisoblansin.
  // Bo'lim tanlovi «faol filtr» emas — u sahifaning odatiy holati.
  const hasActiveFilters =
    Boolean(filters.search.trim()) || Boolean(filters.filters.urgency);
  const clearFilters = () => {
    filters.clearAll();
  };

  return (
    <>
      <ScreenHeader
        title={t("tasks.warehouse.title")}
        subtitle={t("tasks.warehouse.description")}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t("tasks.warehouse.searchPlaceholder")}
        />
        <FilterChips
          value={stage}
          onChange={(value) => filters.setFilter("status", value)}
          options={[
            {
              value: "pending_storage",
              label: t("tasks.warehouse.stage.pending"),
              count: counts?.pendingStorage,
            },
            {
              value: "in_storage",
              label: t("tasks.warehouse.stage.stored"),
              count: counts?.inStorage,
            },
          ]}
        />
        <FilterChips
          value={filters.filters.urgency}
          onChange={(value) => filters.setFilter("urgency", value)}
          options={URGENCY_FILTERS.map((key) => ({
            value: key,
            label: t(
              key === ""
                ? "tasks.warehouse.filters.all"
                : `tasks.warehouse.filters.${key}`,
            ),
            count:
              key === ""
                ? counts?.total
                : counts?.[key as "overdue" | "today" | "upcoming"],
          }))}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<WarehouseOrder>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(order) => order.id}
          renderItem={(order) => <WarehouseCard order={order} />}
          emptyIcon={Archive}
          emptyTitle={t(
            stage === "pending_storage"
              ? "tasks.warehouse.emptyPending"
              : "tasks.warehouse.emptyStored",
          )}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </View>
    </>
  );
}

function WarehouseCard({ order }: { order: WarehouseOrder }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const { formatDate, formatDateTime } = useFormatDate();
  const role = useCurrentRole();
  const allowedActions = useCompanyAllowedActions();
  const canPlace = canDoAction(
    role,
    "warehouse_dispatch",
    undefined,
    allowedActions,
  );
  const fieldRules = useCompanyFieldRules();
  const confirmStorage = useConfirmStorage();
  const updateStorage = useUpdateStorage();
  const assignDelivery = useAssignDeliveryDriver(order.id);
  const { data: formData } = useOrderFormData();

  const [sheet, setSheet] = useState<null | "confirm" | "update" | "schedule">(
    null,
  );
  const [location, setLocation] = useState("");
  const [reason, setReason] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [driverId, setDriverId] = useState("");
  const [deliveryWindow, setDeliveryWindow] = useState<TimeWindowDraft>(() =>
    defaultTimeWindowDraft(),
  );
  const [deliveryNotes, setDeliveryNotes] = useState("");

  useEffect(() => {
    if (!sheet) return;
    const previousSlot = warehouseOriginSlot(order.previousWarehouseLocation);
    setLocation(order.warehouseLocation ?? previousSlot ?? "");
    setReason(order.storageReason ?? "");
    setExpectedAt(toDatetimeLocalValue(order.expectedRetrievalAt ?? null));
    // Yaratishdagi «yetkazuvchi ham shu» / oldindan tanlov — bo'sh qoldirilmasin.
    setDriverId(order.deliveryDriverId ?? "");
    // Rejalashtirishda maydon TAXMIN bilan to'ldiriladi — operator mijoz
    // bilan aynan shu sana haqida gaplashadi (majburiy emas).
    // Taxmin SANA — «shu kuni, kun davomida» (web bilan bir xil qoida).
    setDeliveryWindow(
      timeWindowDraftOf(orderTimeWindow(order, "delivery")) ??
        (order.expectedRetrievalAt
          ? retrievalDayDraft(order.expectedRetrievalAt)
          : null) ??
        defaultTimeWindowDraft(),
    );
    setDeliveryNotes("");
  }, [sheet, order]);

  const locationVisible = isFieldVisible("warehouse_location", fieldRules);
  const locationRequired = isFieldRequired("warehouse_location", fieldRules);
  const awaitingPlacement = order.status === "pending_storage";
  const retrieval = resolveRetrievalDate(order);
  const previousWarehouseSlot = warehouseOriginSlot(
    order.previousWarehouseLocation,
  );

  return (
    <>
      <Card
        tone={awaitingPlacement ? "warning" : "default"}
        onPress={() => router.push(`/orders/${order.id}`)}
      >
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text variant="subheading">#{order.orderNumber}</Text>
            <Text variant="body" numberOfLines={1}>
              {order.customer?.fullName ?? "—"}
            </Text>
          </View>
          {order.warehouseLocation ? (
            <View className="flex-row items-center gap-1">
              <MapPin size={13} color={colors.mutedForeground} />
              <Text variant="caption" tone="muted">
                {order.warehouseLocation}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="mt-2">
          <StatRow
            label={t("tasks.fields.items")}
            value={String(order.itemCount)}
            icon={Package}
          />
          {/* Tarjima to'liq jumla («Omborga qo'yildi: {{date}}»), shuning
              uchun sana o'rniga bo'sh qiymat berib kesish o'rniga uni
              to'g'ridan-to'g'ri qatorga chiqaramiz. */}
          {order.storedAt ? (
            <Text variant="caption" tone="muted">
              {t("tasks.warehouse.storedAt", {
                date: formatDate(order.storedAt),
              })}
            </Text>
          ) : null}
          {/* Sana BITTA: kelishilgan yetkazish vaqti taxmindan ustun, eski
              taxmin esa so'nik iz bo'lib qoladi (`resolveRetrievalDate`). */}
          {retrieval ? (
            <Text
              variant="caption"
              // Amaldagi sana to'q rangda, eskirgan taxmin so'nik — aks
              // holda ikkala qator bir xil ko'rinib, qaysi biri kuchda
              // ekani bilinmasdi.
              tone={retrieval.source === "scheduled" ? "default" : "muted"}
            >
              {t(
                retrieval.source === "scheduled"
                  ? "tasks.warehouse.deliveryAt"
                  : "tasks.warehouse.expectedAt",
                { date: formatDateTime(retrieval.at) },
              )}
            </Text>
          ) : null}
          {retrieval?.supersededEstimate ? (
            <Text variant="caption" tone="muted">
              {t("tasks.warehouse.expectedSuperseded", {
                date: formatDate(retrieval.supersededEstimate),
              })}
            </Text>
          ) : null}
          {retrieval?.source === "scheduled" && order.deliveryDriverName ? (
            <Text variant="caption" tone="muted">
              {t("tasks.operator.scheduledDriver", {
                name: order.deliveryDriverName,
              })}
            </Text>
          ) : null}
          {order.storedByName ? (
            <Text variant="caption" tone="muted">
              {t("tasks.warehouse.storedBy", { name: order.storedByName })}
            </Text>
          ) : null}
          {order.storageReason ? (
            <StatRow
              label={t("tasks.warehouse.reasonLabel")}
              value={order.storageReason}
            />
          ) : null}
        </View>

        {awaitingPlacement ? (
          <Badge label={t("tasks.warehouse.awaitingStorage")} tone="warning" />
        ) : null}

        <ActionRow>
          {awaitingPlacement && canPlace ? (
            <Button
              label={t("tasks.warehouse.confirmAction")}
              icon={PackageCheck}
              fullWidth
              haptic="success"
              onPress={() => setSheet("confirm")}
            />
          ) : (
            <>
              {/* Ombordagi buyurtma o'z-o'zidan chiqmaydi — yetkazishni
                  shu yerdan rejalashtiriladi, aks holda operator uni
                  boshqa ekrandan qidirishga majbur bo'ladi. */}
              <Button
                label={t("tasks.warehouse.scheduleAction")}
                icon={Truck}
                className="flex-1"
                haptic="medium"
                onPress={() => setSheet("schedule")}
              />
              <Button
                label={t("tasks.warehouse.updateAction")}
                icon={Pencil}
                variant="outline"
                className="flex-1"
                onPress={() => setSheet("update")}
              />
            </>
          )}
        </ActionRow>
      </Card>

      <Sheet
        visible={sheet === "confirm"}
        onClose={() => setSheet(null)}
        title={t("tasks.warehouse.confirmTitle")}
        subtitle={t("tasks.warehouse.confirmHint")}
        scrollable
      >
        {locationVisible ? (
          <WarehouseLocationPicker
            label={t("tasks.warehouse.locationLabel")}
            value={location}
            onChange={setLocation}
            required={locationRequired}
            suggestion={previousWarehouseSlot ?? undefined}
            suggestionHint={
              previousWarehouseSlot
                ? t("rackPicker.previousHint", {
                    code: previousWarehouseSlot,
                  })
                : undefined
            }
          />
        ) : null}

        <DatetimeField
          label={t("tasks.warehouse.expectedLabel")}
          value={expectedAt}
          onChange={setExpectedAt}
        />

        <Button
          label={t("tasks.warehouse.confirmSubmit")}
          size="lg"
          fullWidth
          haptic="success"
          loading={confirmStorage.isPending}
          disabled={locationRequired && !location.trim()}
          onPress={() =>
            confirmStorage.mutate(
              {
                orderId: order.id,
                warehouseLocation: location.trim() || undefined,
                expectedRetrievalAt:
                  fromDatetimeLocalValue(expectedAt) ?? undefined,
              },
              { onSuccess: () => setSheet(null) },
            )
          }
        />
      </Sheet>

      <Sheet
        visible={sheet === "update"}
        onClose={() => setSheet(null)}
        title={t("tasks.warehouse.updateTitle")}
        subtitle={t("tasks.warehouse.updateHint")}
        scrollable
      >
        <WarehouseLocationPicker
          label={t("tasks.warehouse.locationLabel")}
          value={location}
          onChange={setLocation}
        />
        <DatetimeField
          label={t("tasks.warehouse.expectedLabel")}
          value={expectedAt}
          onChange={setExpectedAt}
        />
        <TextField
          label={t("tasks.warehouse.reasonLabel")}
          placeholder={t("tasks.warehouse.reasonPlaceholder")}
          value={reason}
          onChangeText={setReason}
          multiline
        />

        <Button
          label={t("common.actions.save")}
          size="lg"
          fullWidth
          haptic="success"
          loading={updateStorage.isPending}
          onPress={() =>
            updateStorage.mutate(
              {
                orderId: order.id,
                warehouseLocation: location.trim() || undefined,
                storageReason: reason.trim() || undefined,
                expectedRetrievalAt:
                  fromDatetimeLocalValue(expectedAt) ?? undefined,
              },
              { onSuccess: () => setSheet(null) },
            )
          }
        />
      </Sheet>

      <Sheet
        visible={sheet === "schedule"}
        onClose={() => setSheet(null)}
        title={t("tasks.warehouse.scheduleTitle")}
        subtitle={t("tasks.warehouse.scheduleHint")}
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
          value={deliveryNotes}
          onChangeText={setDeliveryNotes}
          multiline
        />

        <Button
          label={t("common.actions.save")}
          size="lg"
          fullWidth
          haptic="success"
          loading={assignDelivery.isPending}
          disabled={!!timeWindowDraftError(deliveryWindow)}
          onPress={() =>
            assignDelivery.mutate(
              {
                deliveryDriverId: driverId || undefined,
                deliveryWindow,
                deliveryNotes: deliveryNotes.trim() || undefined,
                toastIntent: "schedule",
              },
              { onSuccess: () => setSheet(null) },
            )
          }
        />
      </Sheet>
    </>
  );
}
