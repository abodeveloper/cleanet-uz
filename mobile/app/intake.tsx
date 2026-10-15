import { REWASH_CATEGORIES } from '@/modules/orders/rewash-categories';
import { useRouter } from "expo-router";
import { Banknote, Inbox, Package, Smartphone } from "lucide-react-native";
import {
  resolveAdvanceActions,
  type AdvanceDialogMode,
} from "@/modules/payments";
import {
  isOrderPricingIncomplete,
  orderItemsForPricingCheck,
  resolveAdvanceRemaining,
} from "@/lib/order-pricing";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  useCompanyAllowedActions,
  useCompanyBranding,
  useCompanyFieldRules,
  useCompanyPermissions,
} from "@/modules/companies/hooks/useCompanyBranding";
import { canAccessIntake } from "@/lib/role-access";
import type { IntakeOrder } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  suggestExpressSlot,
  useConfirmIntake,
  useIntakeLocations,
  useReceiveCustomerIntake,
} from "@/modules/orders";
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
import { liveItems } from "@/modules/orders/utils/terminal-item";
import {
  hasWarehouseOrigin,
  warehouseOriginSlot,
} from "@/modules/orders/utils/warehouse-origin";
import { useDebouncedValue } from "~/lib/use-debounced-value";
import { useInfiniteList } from "~/lib/use-infinite-list";
import { useCurrentRole } from "~/stores/auth-store";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import {
  IntakeLocationPicker,
  RackPicker,
  WarehouseLocationPicker,
} from "~/features/orders/SlotPicker";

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
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const confirmIntake = useConfirmIntake();
  const receiveCustomer = useReceiveCustomerIntake();

  const [open, setOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [advanceMode, setAdvanceMode] = useState<AdvanceDialogMode | "edit">(
    "full",
  );
  /**
   * Sexdagi joy. `null` = odam hali tanlamagan — bunda tezkor/shoshilinch
   * buyurtmaga «tezkor uchun» ajratilgan joylardan eng bo'shi taklif
   * qilinadi (majburiy emas).
   */
  const [location, setLocation] = useState<string | null>(null);
  const { data: intakeMap } = useIntakeLocations();
  const needsFastIntake = order.orderType === "express" || order.isUrgent;
  const intakeSuggestion = needsFastIntake
    ? suggestExpressSlot(intakeMap)
    : "";
  const effectiveLocation = location ?? intakeSuggestion ?? "";
  const [disposition, setDisposition] = useState<string>("");
  /*
   * Qayta yetkazishda buyum qaysi javonga qo'yildi. Eski javon band
   * bo'lishi mumkin, shuning uchun oldingisi TAKLIF qilinadi — majburiy
   * emas, o'chirib boshqasini yozish mumkin.
   */
  /*
    Buyumlar BIR NECHTA javonda turgan bo'lishi mumkin. Taklif faqat
    hammasi bitta joyda bo'lganda beriladi; bir nechta bo'lsa ular sanab
    o'tiladi va odam o'zi tanlaydi (qabulda BITTA javon yoziladi).
  */
  const previousRacks = [
    ...new Set(
      liveItems(order.items ?? [])
        .map((item) => item.rackNumber?.trim())
        .filter((rack): rack is string => Boolean(rack)),
    ),
  ].sort();
  const previousRack = previousRacks.length === 1 ? previousRacks[0] : "";
  const [rackNumber, setRackNumber] = useState("");
  /*
   * Omborga qo'yishda joy shu yerda so'raladi: qabul qiluvchi gilamni
   * qo'lida ushlab turibdi va qaysi javonga qo'yishini biladi. Ombordan
   * chiqib qaytgan buyumda oldingi joy taklif qilinadi.
   * Joy maydoni o'chirilgan korxonada `*` belgisi kelishi mumkin — u
   * slot emas, faqat «ombordan» degani.
   */
  const previousWarehouse = warehouseOriginSlot(
    order.previousWarehouseLocation,
  );
  const [warehouseLocation, setWarehouseLocation] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [expectedAt, setExpectedAt] = useState("");

  const locationVisible = isFieldVisible("intake_location", fieldRules);
  const locationRequired = isFieldRequired("intake_location", fieldRules);
  // Qayta yetkazishda javon — «qadoqlash javoni» sozlamasi bo'yicha.
  const rackVisible = isFieldVisible("packaging_rack", fieldRules);
  const rackRequired = isFieldRequired("packaging_rack", fieldRules);
  const whVisible = isFieldVisible("warehouse_location", fieldRules);
  const whRequired = isFieldRequired("warehouse_location", fieldRules);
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
  // Qaysi avans tugmasi chiqishi — web/mobil, haydovchi/sex uchun bitta qoida.
  const advanceActions = resolveAdvanceActions({
    onlineClick,
    window: advanceWindow && hasItems,
    hasAdvance: !!order.hasAdvance,
    pendingAdvance: !!order.pendingAdvance,
    pendingOnlineAdvance: !!order.pendingOnlineAdvance,
    remaining: resolveAdvanceRemaining(
      order.totalAmount,
      order.paidAmount,
      orderItemsForPricingCheck(order.items ?? []),
    ),
    pricingIncomplete: isOrderPricingIncomplete(
      orderItemsForPricingCheck(order.items ?? []),
    ),
  });

  const cardTone = resolveOrderHighlightTone({
    orderType: order.orderType,
    isUrgent: order.isUrgent,
    status: order.status,
  });

  const openAccept = () => {
    setLocation(null);
    // Odatiy taqdir — web bilan bir xil: ombordan kelgan → omborga,
    // aks holda qayta yetkazish. Bo'sh qoldirish operatorni har safar
    // qo'lda tanlashga majbur qilardi.
    setDisposition(
      needsDisposition
        ? hasWarehouseOrigin(order.previousWarehouseLocation)
          ? "storage"
          : "reschedule"
        : "",
    );
    setCategory("");
    setNote("");
    setExpectedAt("");
    setRackNumber("");
    setWarehouseLocation("");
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

        {advanceActions.edit ? (
          <Button
            label={
              onlineClick
                ? t("tasks.driver.editCashAdvance")
                : t("tasks.driver.editAdvance")
            }
            icon={Banknote}
            variant="outline"
            size="md"
            fullWidth
            className="mt-2"
            onPress={() => {
              setAdvanceMode("edit");
              setAdvanceOpen(true);
            }}
          />
        ) : null}
        {advanceActions.open ? (
          <Button
            label={
              advanceActions.first
                ? t("tasks.driver.collectAdvance")
                : advanceActions.open === "cashOnly"
                  ? t("tasks.driver.addCashAdvance")
                  : advanceActions.open === "clickOnly"
                    ? t("tasks.driver.addClickAdvance")
                    : t("tasks.driver.addMoreAdvance")
            }
            icon={advanceActions.open === "clickOnly" ? Smartphone : Banknote}
            variant="outline"
            size="md"
            fullWidth
            className="mt-2"
            onPress={() => {
              setAdvanceMode(advanceActions.open ?? "full");
              setAdvanceOpen(true);
            }}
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
        mode={advanceMode}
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
        initialItems={order.items}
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
                options={REWASH_CATEGORIES.map((v) => ({ value: v, label: labels.rewashCategories[v] ?? v }))}
              />
            ) : null}

            {/*
              «Sexdagi joy» faqat buyum SEXDA qoladigan taqdirda: qayta
              yuvishga. Omborga qo'yishda joyni keyinroq ombor xodimi
              kiritadi, qayta yetkazishda esa javon alohida so'raladi.
            */}
            {disposition === "rewash" && locationVisible ? (
              <IntakeLocationPicker
                label={t("tasks.intake.locationLabel")}
                value={effectiveLocation}
                onChange={setLocation}
                required={locationRequired}
                suggestion={intakeSuggestion}
                suggestionHint={
                  intakeSuggestion
                    ? t("rackPicker.expressSuggested", {
                        code: intakeSuggestion,
                      })
                    : undefined
                }
              />
            ) : null}

            {disposition === "storage" && whVisible ? (
              <WarehouseLocationPicker
                label={t(
                  "orderDetail.physicalLocationLabels.warehouse_location",
                )}
                value={warehouseLocation}
                onChange={setWarehouseLocation}
                required={whRequired}
                suggestion={previousWarehouse ?? undefined}
                suggestionHint={
                  previousWarehouse
                    ? t("rackPicker.previousHint", { code: previousWarehouse })
                    : undefined
                }
              />
            ) : null}
            {disposition === "storage" ? (
              <DatetimeField
                label={t("tasks.warehouse.expectedLabel")}
                value={expectedAt}
                onChange={setExpectedAt}
              />
            ) : null}
            {disposition === "reschedule" && rackVisible ? (
              <RackPicker
                label={t("tasks.intake.rackTitle")}
                value={rackNumber}
                onChange={setRackNumber}
                required={rackRequired}
                // Oldingi javon — TAKLIF: bo'sh qoldirilsa o'sha olinadi.
                suggestion={previousRack}
                suggestionHint={
                  previousRacks.length > 1
                    ? t("tasks.intake.rackPreviousMany", {
                        places: previousRacks.join(", "),
                      })
                    : previousRack
                      ? t("rackPicker.previousHint", { code: previousRack })
                      : undefined
                }
              />
            ) : null}

            {/*
              IZOH — HAR TANLOVNING MAYDONLARIDAN KEYIN. Ilgari u tanlov
              bilan o'sha tanlovning maydonlari (ombor joyi, javon)
              ORASIDA turardi va odam qaysi maydon qaysi tanlovga
              tegishli ekanini taxmin qilishga majbur bo'lardi. Qoida
              bitta: avval tanlangan taqdir nima so'rasa — o'shalar,
              izoh esa oxirida (u hamma taqdirda bir xil).
            */}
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
          </>
        ) : null}

        {/*
          Taqdir so'ralmaydigan oddiy qabul — «Sexdagi joy» yagona
          maydon. Qayta yuvish shoxida u taqdir maydonlari ichida
          so'raladi (yuqorida), aks holda odam tanlovni qilib bo'lgach
          yana bir maydonga duch kelardi.
        */}
        {locationVisible && !needsDisposition ? (
          <IntakeLocationPicker
            label={t("tasks.intake.locationLabel")}
            value={effectiveLocation}
            onChange={setLocation}
            required={locationRequired}
            suggestion={intakeSuggestion}
            suggestionHint={
              intakeSuggestion
                ? t("rackPicker.expressSuggested", { code: intakeSuggestion })
                : undefined
            }
          />
        ) : null}

        <Button
          label={t("tasks.intake.acceptAction")}
          size="lg"
          fullWidth
          haptic="success"
          loading={acceptBusy}
          disabled={
            // Ko'rinmaydigan majburiy maydon tugmani o'chirib qo'ymasin.
            (locationRequired &&
              locationVisible &&
              (!needsDisposition || disposition === "rewash") &&
              !effectiveLocation.trim()) ||
            (needsDisposition && !disposition) ||
            (disposition === "rewash" &&
              !canSubmitRewash(category as never, note)) ||
            (disposition === "reschedule" &&
              rackVisible &&
              rackRequired &&
              !(rackNumber.trim() || previousRack)) ||
            (disposition === "storage" &&
              whVisible &&
              whRequired &&
              !(warehouseLocation.trim() || previousWarehouse))
          }
          onPress={async () => {
            try {
              if (customerWaiting) {
                await receiveCustomer.mutateAsync({ orderId: order.id });
              }
              await confirmIntake.mutateAsync({
                orderId: order.id,
                intakeLocation:
                  !needsDisposition || disposition === "rewash"
                    ? effectiveLocation.trim() || undefined
                    : undefined,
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
                // Bo'sh qoldirilsa oldingi javon saqlanadi.
                rackNumber:
                  disposition === "reschedule" && rackVisible
                    ? rackNumber.trim() || previousRack || undefined
                    : undefined,
                // Bo'sh qoldirilsa oldingi ombor joyi taklifi olinadi.
                warehouseLocation:
                  disposition === "storage" && whVisible
                    ? warehouseLocation.trim() || previousWarehouse || undefined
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
