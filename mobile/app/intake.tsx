import { useRouter } from "expo-router";
import { Banknote, Inbox, Package } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  useCompanyAllowedActions,
  useCompanyFieldRules,
  useCompanyPermissions,
} from "@/modules/companies/hooks/useCompanyBranding";
import { canAccessIntake } from "@/lib/role-access";
import type { IntakeOrder } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import { useConfirmIntake, useReceiveCustomerIntake } from "@/modules/orders";
import { PickupLinesSheet } from "~/features/tasks/PickupLinesSheet";
import { DriverAdvanceSheet } from "~/features/tasks/DriverAdvanceSheet";
import { queryKeys } from "~/api";
import {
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
import { useFormatDate, useLabels, useTranslation } from "~/i18n";
import { isFieldRequired, isFieldVisible } from "~/lib/field-rules";
import { fromDatetimeLocalValue } from "~/lib/format-date";
import { canSubmitRewash } from "~/lib/rewash-submit";
import { useDebouncedValue } from "~/lib/use-debounced-value";
import { useInfiniteList } from "~/lib/use-infinite-list";
import { useCurrentRole } from "~/stores/auth-store";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";

/**
 * «Sexga qabul» — haydovchi keltirgan yoki mijoz o‘zi olib kelgan buyumlarni
 * jismonan qabul qilish. Ruxsat korxona sozlamasidan (`intake_confirm`).
 */
export default function IntakeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const allowedActions = useCompanyAllowedActions();
  const perms = useCompanyPermissions();
  const canView = canAccessIntake(role, perms, allowedActions);

  useEffect(() => {
    if (allowedActions === undefined && role && role !== 'company_admin') return;
    if (!canView) router.replace('/');
  }, [allowedActions, canView, role, router]);

  if (!canView) return null;

  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 400);

  const list = useInfiniteList<IntakeOrder>(
    queryKeys.orders.all,
    "/orders/intake",
    {
      params: {
        intent: tab === "all" ? undefined : tab,
        search: debounced || undefined,
      },
    },
  );

  const hasActiveFilters = Boolean(search.trim()) || tab !== "all";
  const clearFilters = () => {
    setSearch("");
    setTab("all");
  };

  return (
    <>
      <ScreenHeader
        title={t("tasks.intake.title")}
        subtitle={t("tasks.intake.description")}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={t("tasks.intake.searchPlaceholder")}
        />
        <FilterChips
          value={tab}
          onChange={setTab}
          options={[
            { value: "all", label: t("tasks.intake.tab.all") },
            { value: "pickup", label: t("tasks.intake.tab.pickup") },
            { value: "rework", label: t("tasks.intake.tab.rework") },
            { value: "returned", label: t("tasks.intake.tab.returned") },
            { value: "customer", label: t("tasks.intake.tab.customer") },
          ]}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<IntakeOrder>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(order) => order.id}
          renderItem={(order) => <IntakeCard order={order} />}
          emptyIcon={Inbox}
          emptyTitle={t("tasks.intake.empty")}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </View>
    </>
  );
}

function IntakeCard({ order }: { order: IntakeOrder }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();
  const fieldRules = useCompanyFieldRules();
  const confirmIntake = useConfirmIntake();
  const receiveCustomer = useReceiveCustomerIntake();

  const [open, setOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [location, setLocation] = useState("");
  const [disposition, setDisposition] = useState<string>("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [expectedAt, setExpectedAt] = useState("");

  const locationVisible = isFieldVisible("intake_location", fieldRules);
  const locationRequired = isFieldRequired("intake_location", fieldRules);
  const customerWaiting =
    order.status === "pending" && order.pickupMode === "customer";
  const customerIntake =
    order.status === "pending_intake" &&
    order.pickupMode === "customer" &&
    order.intakeReason === "pickup";
  const hasItems = (order.itemCount ?? 0) > 0;
  const needsDisposition = order.intakeReason === "not_accepted";
  const acceptBusy = confirmIntake.isPending || receiveCustomer.isPending;
  const advanceWindow = customerWaiting || customerIntake;
  const canCollectAdvance = advanceWindow && hasItems && !order.hasAdvance;
  const canEditAdvance = advanceWindow && !!order.pendingAdvance;

  const cardTone = resolveOrderHighlightTone({
    orderType: order.orderType,
    isUrgent: order.isUrgent,
    status: order.status,
  });

  const openAccept = () => {
    setLocation("");
    setDisposition("");
    setCategory("");
    setNote("");
    setExpectedAt("");
    setOpen(true);
  };

  const primaryLabel = customerWaiting && !hasItems
    ? t("tasks.intake.customerReceiveTitle")
    : t("tasks.intake.acceptAction");

  return (
    <>
      <Card tone={cardTone} onPress={() => router.push(`/orders/${order.id}`)}>
        <OrderHighlightStrip
          orderType={order.orderType}
          isUrgent={order.isUrgent}
          urgentReason={order.urgentReason}
          status={order.status}
        />
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text variant="subheading">#{order.orderNumber}</Text>
            <Text variant="body" numberOfLines={1}>
              {order.customer?.fullName ?? "—"}
            </Text>
            {order.driverName ? (
              <Text variant="caption" tone="muted">
                {t("tasks.intake.broughtBy", { name: order.driverName })}
              </Text>
            ) : null}
            {customerWaiting && !hasItems ? (
              <Text variant="caption" tone="muted">
                {t("tasks.intake.customerWaitingHint")}
              </Text>
            ) : null}
            {customerWaiting && hasItems ? (
              <Text variant="caption" tone="muted">
                {t("tasks.intake.customerReadyHint")}
              </Text>
            ) : null}
          </View>
          {customerWaiting ? (
            <Badge
              label={t("tasks.intake.intent.customer")}
              tone="info"
            />
          ) : order.intakeReason ? (
            <Badge
              label={t(`tasks.intake.reason.${order.intakeReason}`)}
              tone={
                order.intakeReason === "not_accepted" ? "destructive" : "info"
              }
            />
          ) : null}
        </View>

        <View className="mt-2">
          <StatRow
            label={t("tasks.fields.items")}
            value={String(order.itemCount)}
            icon={Package}
          />
          {order.createdAt ? (
            <StatRow
              label={t("common.fields.createdAt")}
              value={formatDateTime(order.createdAt)}
            />
          ) : null}
        </View>

        {(customerWaiting || customerIntake) && hasItems ? (
          <Button
            label={t("tasks.intake.customerEditItems")}
            variant="outline"
            size="md"
            fullWidth
            className="mt-2"
            disabled={acceptBusy}
            onPress={() => setCustomerOpen(true)}
          />
        ) : null}

        {canCollectAdvance || canEditAdvance ? (
          <Button
            label={
              canEditAdvance
                ? t("tasks.driver.editAdvance")
                : t("tasks.driver.collectAdvance")
            }
            icon={Banknote}
            variant="outline"
            size="md"
            fullWidth
            className="mt-2"
            onPress={() => setAdvanceOpen(true)}
          />
        ) : null}

        <Button
          label={primaryLabel}
          size="lg"
          fullWidth
          haptic="success"
          className="mt-2"
          disabled={acceptBusy}
          onPress={() => {
            if (customerWaiting && !hasItems) {
              setCustomerOpen(true);
            } else {
              openAccept();
            }
          }}
        />
      </Card>

      <DriverAdvanceSheet
        task={order}
        visible={advanceOpen}
        onClose={() => setAdvanceOpen(false)}
      />

      <PickupLinesSheet
        visible={customerOpen}
        onClose={() => setCustomerOpen(false)}
        loading={receiveCustomer.isPending}
        title={t("tasks.intake.customerReceiveTitle")}
        subtitle={`#${order.orderNumber} · ${order.customer?.fullName ?? ""}`}
        submitLabel={t("tasks.intake.customerReceiveAction")}
        servicePriceOverrides={order.servicePriceOverrides}
        onSubmit={(lines) =>
          receiveCustomer.mutate(
            { orderId: order.id, lines },
            { onSuccess: () => setCustomerOpen(false) },
          )
        }
      />

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t("tasks.intake.acceptAction")}
        subtitle={`#${order.orderNumber} · ${order.customer?.fullName ?? ""}`}
        scrollable
      >
        {needsDisposition ? (
          <>
            <Select
              label={t("tasks.intake.dispositionTitle")}
              hint={t("tasks.intake.dispositionHint")}
              value={disposition}
              onChange={setDisposition}
              options={["storage", "rewash", "reschedule"].map((value) => ({
                value,
                label: t(`tasks.intake.disposition.${value}.label`),
                description: t(`tasks.intake.disposition.${value}.hint`),
              }))}
            />

            {/* Qayta yuvishda sabab majburiy — usiz yuvuvchi nimani
                tuzatishini bilmaydi va ish qaytadan qaytadi. */}
            {disposition === "rewash" ? (
              <Select
                label={t("tasks.rewashReturn.categoryLabel")}
                value={category}
                onChange={setCategory}
                options={Object.entries(labels.rewashCategories).map(
                  ([value, label]) => ({ value, label }),
                )}
              />
            ) : null}

            {disposition ? (
              <TextField
                label={
                  disposition === "rewash"
                    ? t("tasks.rewashReturn.noteLabel")
                    : t("tasks.warehouse.returnNoteLabel")
                }
                placeholder={
                  disposition === "rewash"
                    ? category === "other"
                      ? t("tasks.rewashReturn.noteRequiredPlaceholder")
                      : t("tasks.rewashReturn.notePlaceholder")
                    : disposition === "storage"
                      ? t("tasks.warehouse.reasonPlaceholder")
                      : t("tasks.warehouse.returnNotePlaceholder")
                }
                value={note}
                onChangeText={setNote}
                multiline
                required={disposition === "rewash" && category === "other"}
              />
            ) : null}

            {disposition === "storage" ? (
              <DatetimeField
                label={t("tasks.warehouse.expectedLabel")}
                value={expectedAt}
                onChange={setExpectedAt}
              />
            ) : null}
          </>
        ) : null}

        {locationVisible ? (
          <TextField
            label={t("tasks.intake.locationLabel")}
            placeholder={t("tasks.intake.locationPlaceholder")}
            hint={t("tasks.intake.locationHint")}
            value={location}
            onChangeText={setLocation}
            required={locationRequired}
          />
        ) : null}

        <Button
          label={t("tasks.intake.acceptAction")}
          size="lg"
          fullWidth
          haptic="success"
          loading={acceptBusy}
          disabled={
            (locationRequired && !location.trim()) ||
            (needsDisposition && !disposition) ||
            (disposition === "rewash" &&
              !canSubmitRewash(category as never, note))
          }
          onPress={async () => {
            try {
              if (customerWaiting) {
                await receiveCustomer.mutateAsync({ orderId: order.id });
              }
              await confirmIntake.mutateAsync({
                orderId: order.id,
                intakeLocation: location.trim() || undefined,
                disposition: (disposition || undefined) as
                  | "storage"
                  | "rewash"
                  | "reschedule"
                  | undefined,
                category: disposition === "rewash" ? category : undefined,
                note: note.trim() || undefined,
                expectedRetrievalAt:
                  disposition === "storage"
                    ? (fromDatetimeLocalValue(expectedAt) ?? undefined)
                    : undefined,
              });
              setOpen(false);
            } catch {
              // Toast hook ichida
            }
          }}
        />
      </Sheet>
    </>
  );
}
