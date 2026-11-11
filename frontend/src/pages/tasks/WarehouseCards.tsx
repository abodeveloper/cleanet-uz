import { useLabelGate } from "@/components/item-labels/useLabelGate";
import { useState, type ReactNode } from "react";
import {
  Archive,
  Truck,
  Calendar,
  Clock,
  StickyNote,
  Pencil,
  Banknote,
  User,
} from "lucide-react";
import {
  type WarehouseOrder,
  useConfirmStorage,
  useUpdateStorage,
  useAssignDeliveryDriver,
  useOrderFormData,
  resolveRetrievalDate,
  warehouseOriginSlot,
  physicalLocationIcon,
} from "@/modules/orders";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TimeCountdownBadge, InfoCallout } from "@/components/common";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { WarehouseLocationPicker } from "@/components/orders/SlotPicker";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import {
  TaskCardOrderRef,
  TaskCardPhoneRow,
  InfoPanel,
  InfoRow,
  ReadyOrderItemsSummary,
  OrderBadges,
} from "./taskCardParts";
import { TaskCardFooter, type TaskCardSecondaryAction } from "./TaskCardFooter";
import { toDatetimeLocalValue } from "@/lib/format-date";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import {
  orderTimeWindow,
  retrievalDayDraft,
  timeWindowDraftError,
  timeWindowDraftOf,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import { formatMoney, orderCardHighlightClass, cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useCompanyFieldRules, useCompanyAllowedActions } from "@/modules/companies";
import {
  COMPANY_FIELDS,
  isFieldRequired,
  isFieldVisible,
} from "@/lib/field-rules";
import { canDoAction } from "@/lib/role-access";
import { useLabels } from "@/i18n/useLabels";
import { useAuthStore } from "@/stores/auth-store";
import { useMissingAtDispatchUi } from "./MissingAtDispatchAction";
import { useManagerAccess } from '@/lib/use-manager-access';

export function WarehouseCard({ order }: { order: WarehouseOrder }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const allowedActions = useCompanyAllowedActions();
  const { data: formData } = useOrderFormData();
  const missingAtDispatch = useMissingAtDispatchUi();

  const confirmStorage = useConfirmStorage();
  const labelGate = useLabelGate();
  const updateStorage = useUpdateStorage();
  const assignDelivery = useAssignDeliveryDriver(order.id);

  const isPending = order.status === "pending_storage";
  const isStored = order.status === "in_storage";
  /*
   * Yetkazish rejalashtirilgan, lekin gilam hali JAVONDA: uni sexdan
   * beruvchi keyinroq olib chiqadi. Bunday buyurtma ombor ro'yxatida
   * qoladi (aks holda ombor xodimi javonda nima turganini ko'rmasdi),
   * lekin bu yerda undan boshqa amal kutilmaydi.
   */
  const awaitingDispatch = !isPending && !isStored;
  /*
   * Kartadagi sana BITTA: kelishilgan yetkazish vaqti bo'lsa u, aks holda
   * omborga qo'yishda kiritilgan taxmin. Ikkalasini yonma-yon ko'rsatish
   * bir-biriga zid ikki muddat berardi (qaror — `resolveRetrievalDate`).
   */
  const retrieval = resolveRetrievalDate(order);
  const previousWarehouseSlot = warehouseOriginSlot(
    order.previousWarehouseLocation,
  );
  const managerAccess = useManagerAccess();
  const canManage =
    role === "operator" ||
    role === "company_admin" ||
    (role === "manager" && managerAccess.orders);
  const canConfirm = canDoAction(
    role,
    "warehouse_dispatch",
    undefined,
    allowedActions,
  );

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [warehouseLocation, setWarehouseLocation] = useState("");
  const fieldRules = useCompanyFieldRules();
  const whLocationVisible = isFieldVisible(
    COMPANY_FIELDS.WAREHOUSE_LOCATION,
    fieldRules,
  );
  const whLocationRequired = isFieldRequired(
    COMPANY_FIELDS.WAREHOUSE_LOCATION,
    fieldRules,
  );
  const [confirmExpected, setConfirmExpected] = useState("");

  const [updateOpen, setUpdateOpen] = useState(false);
  const [editLocation, setEditLocation] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editExpected, setEditExpected] = useState("");

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [driverId, setDriverId] = useState("");
  const [deliveryWindow, setDeliveryWindow] = useState<TimeWindowDraft | null>(
    null,
  );
  const [deliveryNotes, setDeliveryNotes] = useState("");

  const openConfirm = () => {
    /*
     * Buyum ombordan chiqib QAYTGAN bo'lsa — oldingi joyi taklif
     * qilinadi. Joy band bo'lishi mumkin, shuning uchun majburlanmaydi:
     * xodim uni o'chirib boshqasini yozishi mumkin.
     * `*` belgisi (joy maydoni o'chirilgan) slot emas — taklifga tushmaydi.
     */
    setWarehouseLocation(
      order.warehouseLocation ?? previousWarehouseSlot ?? "",
    );
    setConfirmExpected(toDatetimeLocalValue(order.expectedRetrievalAt));
    setConfirmOpen(true);
  };

  const openUpdate = () => {
    setEditLocation(order.warehouseLocation ?? "");
    setEditReason(order.storageReason ?? "");
    setEditExpected(toDatetimeLocalValue(order.expectedRetrievalAt));
    setUpdateOpen(true);
  };

  const openSchedule = () => {
    /*
     * Maydon omborga qo'yishda kiritilgan TAXMIN bilan to'ldiriladi —
     * operator mijoz bilan aynan shu sana haqida gaplashadi. Bu majburiy
     * emas: mijoz boshqa kunni so'rasa, kiritilgan vaqt almashtiriladi.
     */
    // Taxmin — SANA («mijoz shu kuni oladi»), soat emas: «kun davomida».
    setDeliveryWindow(
      timeWindowDraftOf(orderTimeWindow(order, "delivery")) ??
        (order.expectedRetrievalAt
          ? retrievalDayDraft(order.expectedRetrievalAt)
          : null),
    );
    // Yaratishdagi «yetkazuvchi ham shu» / oldindan tanlov — bo'sh qoldirilmasin.
    setDriverId(order.deliveryDriverId ?? "");
    setDeliveryNotes("");
    setScheduleOpen(true);
  };

  const handleConfirm = async () => {
    await confirmStorage.mutateAsync({
      orderId: order.id,
      warehouseLocation: whLocationVisible
        ? warehouseLocation.trim() || undefined
        : undefined,
      expectedRetrievalAt: confirmExpected || undefined,
    });
    setConfirmOpen(false);
  };

  const handleUpdate = async () => {
    await updateStorage.mutateAsync({
      orderId: order.id,
      warehouseLocation: editLocation || undefined,
      storageReason: editReason || undefined,
      expectedRetrievalAt: editExpected || undefined,
    });
    setUpdateOpen(false);
  };

  const handleSchedule = async () => {
    await assignDelivery.mutateAsync({
      deliveryDriverId: driverId || undefined,
      deliveryWindow,
      deliveryNotes: deliveryNotes || undefined,
      toastIntent: "schedule",
    });
    setScheduleOpen(false);
  };

  const secondary: TaskCardSecondaryAction[] = [];
  if ((isStored || isPending) && (canManage || canConfirm)) {
    secondary.push({
      key: "update",
      label: t("tasks.warehouse.updateAction"),
      icon: Pencil,
      onClick: openUpdate,
    });
  }

  let primary: ReactNode = null;
  if (isPending && canConfirm) {
    primary = (
      <Button onClick={() =>
            void labelGate.guard({ orderId: order.id, step: "storage" }, openConfirm)
          }>
        <Archive />
        {t("tasks.warehouse.confirmAction")}
      </Button>
    );
  } else if (isStored && canManage) {
    primary = (
      <Button onClick={openSchedule}>
        <Truck />
        {t("tasks.warehouse.scheduleAction")}
      </Button>
    );
  }

  return (
    <Card
      className={cn(
        "overflow-hidden",
        orderCardHighlightClass({
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          status: order.status,
        }),
      )}
    >
      <CardHeader className="space-y-3 pb-3">
        <OrderHighlightStrip
          orderType={order.orderType}
          isUrgent={order.isUrgent}
          status={order.status}
          urgentReason={order.urgentReason}
          omitExpress
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-normal">
            <TaskCardOrderRef
              orderNumber={order.orderNumber}
              customerName={order.customer?.fullName ?? "—"}
              orderHref={`/orders/${order.id}`}
            />
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {retrieval && (
              <TimeCountdownBadge
                targetAt={retrieval.at}
                soonThresholdMs={24 * 3600000}
              />
            )}
            <DeadlineBadge
              deliveryScheduledAt={order.deliveryScheduledAt}
              deliveryWindowEnd={order.deliveryWindowEnd}
              deliveryWindowKind={order.deliveryWindowKind}
              promisedAt={order.promisedAt}
              readyAt={order.readyAt}
              status={order.status}
            />
            <OrderBadges
              orderType={order.orderType}
              isUrgent={order.isUrgent}
              reason={order.urgentReason}
              status={order.status}
              hideUrgent
            />
            <StatusBadge status={order.status} labels={orderStatus} />
          </div>
        </div>

        <div className="space-y-2">
          <TaskCardPhoneRow phone={order.customer?.phoneNumber} />
          <CustomerLocationLinks address={order.customer?.address} addressOnly />
        </div>

        <InfoPanel>
          <InfoRow
            icon={Banknote}
            iconTone="amber"
            label={t("common.fields.totalAmount")}
            value={formatMoney(order.totalAmount)}
          />
          {order.notes ? (
            <InfoRow
              icon={StickyNote}
              iconTone="neutral"
              label={t("common.fields.notes")}
              value={order.notes}
            />
          ) : null}
          {order.warehouseLocation ? (
            <InfoRow
              icon={physicalLocationIcon("warehouse_location")}
              iconTone="green"
              label={t("tasks.warehouse.locationLabel")}
              value={order.warehouseLocation}
            />
          ) : null}
          {order.storedAt ? (
            <InfoRow
              icon={Clock}
              iconTone="neutral"
              label={t("tasks.warehouse.storedAt", { date: "" })
                .replace(/:\s*$/, "")
                .trim()}
              value={formatDateTime(order.storedAt)}
            />
          ) : null}
          {retrieval ? (
            <InfoRow
              icon={retrieval.source === "scheduled" ? Truck : Calendar}
              iconTone={retrieval.source === "scheduled" ? "green" : "blue"}
              label={
                retrieval.source === "scheduled"
                  ? t("tasks.operator.scheduleLabel")
                  : t("tasks.warehouse.expectedAt", { date: "" })
                      .replace(/:\s*$/, "")
                      .trim()
              }
              value={formatDateTime(retrieval.at)}
              // Eskirgan taxmin o'chirilmaydi — u so'nik iz bo'lib qoladi,
              // ya'ni sana surilgani ko'rinadi, lekin adashtirmaydi.
              hint={
                retrieval.supersededEstimate
                  ? t("tasks.warehouse.expectedSuperseded", {
                      date: formatDateTime(retrieval.supersededEstimate),
                    })
                  : undefined
              }
            />
          ) : null}
          {retrieval?.source === "scheduled" && order.deliveryDriverName ? (
            <InfoRow
              icon={Truck}
              iconTone="blue"
              label={t("common.fields.driver")}
              value={order.deliveryDriverName}
            />
          ) : null}
          {order.storageReason ? (
            <InfoRow
              icon={StickyNote}
              iconTone="amber"
              label={t("tasks.warehouse.reasonLabel")}
              value={order.storageReason}
            />
          ) : null}
          {order.storedByName ? (
            <InfoRow
              icon={User}
              iconTone="purple"
              label={t("tasks.warehouse.storedBy", { name: "" })
                .replace(/:\s*$/, "")
                .trim()}
              value={order.storedByName}
            />
          ) : null}
        </InfoPanel>

        {awaitingDispatch ? (
          <InfoCallout tone="info">
            {t("tasks.warehouse.awaitingDispatch")}
          </InfoCallout>
        ) : null}

        {isPending ? (
          <InfoCallout tone="warning">
            {t("tasks.warehouse.awaitingStorage")}
          </InfoCallout>
        ) : null}

        {order.items && order.items.length > 0 ? (
          <ReadyOrderItemsSummary
            items={order.items}
            title={t("tasks.operator.itemsTitle")}
            servicePriceOverrides={order.servicePriceOverrides}
            renderRowActions={
              canConfirm
                ? (itemId) => {
                    const item = order.items?.find((row) => row.id === itemId);
                    return item ? missingAtDispatch.rowButton(item) : null;
                  }
                : undefined
            }
          />
        ) : null}
      </CardHeader>

      <TaskCardFooter secondary={secondary} primary={primary} />

      {missingAtDispatch.dialog}
      {/* Qadoqlovchi: skladga joyladim */}
      {labelGate.gate}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.warehouse.confirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.warehouse.confirmHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            {whLocationVisible && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t("tasks.warehouse.locationLabel")}
                  {whLocationRequired ? (
                    <span className="text-destructive"> *</span>
                  ) : null}
                </label>
                <WarehouseLocationPicker
                  value={warehouseLocation}
                  onChange={setWarehouseLocation}
                  suggestion={previousWarehouseSlot ?? undefined}
                  suggestionHint={
                    previousWarehouseSlot
                      ? t("rackPicker.previousHint", {
                          code: previousWarehouseSlot,
                        })
                      : undefined
                  }
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.expectedLabel")}
              </label>
              <Input
                type="datetime-local"
                value={confirmExpected}
                onChange={(e) => setConfirmExpected(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleConfirm()}
              disabled={
                confirmStorage.isPending ||
                (whLocationRequired && !warehouseLocation.trim())
              }
            >
              {confirmStorage.isPending
                ? t("common.actions.saving")
                : t("tasks.warehouse.confirmSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ombor ma'lumotini yangilash */}
      <Dialog open={updateOpen} onOpenChange={setUpdateOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.warehouse.updateTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.warehouse.updateHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.locationLabel")}
              </label>
              <WarehouseLocationPicker
                value={editLocation}
                onChange={setEditLocation}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.expectedLabel")}
              </label>
              <Input
                type="datetime-local"
                value={editExpected}
                onChange={(e) => setEditExpected(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.reasonLabel")}
              </label>
              <Textarea
                rows={2}
                placeholder={t("tasks.warehouse.reasonPlaceholder")}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUpdateOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleUpdate()}
              disabled={updateStorage.isPending}
            >
              {updateStorage.isPending
                ? t("common.actions.saving")
                : t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Skladdan olib yetkazishni rejalashtirish */}
      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.warehouse.scheduleTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.warehouse.scheduleHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <TimeWindowField
              label={t("tasks.operator.scheduleLabel")}
              value={deliveryWindow}
              onChange={setDeliveryWindow}
            />
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("orderDetail.deliveryDialog.driverLabel")}
              </label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
              >
                <option value="">{t("common.options.unselected")}</option>
                {formData?.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("orderDetail.deliveryDialog.notesLabel")}
              </label>
              <Textarea
                rows={2}
                placeholder={t("tasks.operator.deliveryNotes")}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSchedule()}
              disabled={
                assignDelivery.isPending ||
                (!!deliveryWindow && !!timeWindowDraftError(deliveryWindow))
              }
            >
              {assignDelivery.isPending
                ? t("common.actions.saving")
                : t("orderDetail.deliveryDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
