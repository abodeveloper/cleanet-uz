import { useState, type ReactNode } from "react";
import {
  Truck,
  Archive,
  StickyNote,
  CheckCircle2,
  User,
  Pencil,
  Banknote,
  Calendar,
  MessageSquare,
} from "lucide-react";
import {
  type OperatorReadyOrder,
  useAssignDeliveryDriver,
  useConfirmCustomerCollect,
  useUpdateLogisticsMode,
  useOrderFormData,
  useRequestStorage,
} from "@/modules/orders";
import { TimeCountdownBadge } from "@/components/common";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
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
import { toDatetimeLocalValue } from "@/lib/format-date";
import { formatMoney, orderCardHighlightClass, cn } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { useAuthStore } from "@/stores/auth-store";
import {
  InfoRow,
  InfoPanel,
  TaskCardOrderRef,
  TaskCardPhoneRow,
  ReadyOrderItemsSummary,
  OrderBadges,
} from "./taskCardParts";
import { TaskCardFooter, type TaskCardSecondaryAction } from "./TaskCardFooter";

export function OperatorReadyCard({ order }: { order: OperatorReadyOrder }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus } = useLabels();
  const { data: formData } = useOrderFormData();
  const role = useAuthStore((s) => s.user?.role);
  const canManage = role === "operator" || role === "company_admin";
  const assignDelivery = useAssignDeliveryDriver(order.id);
  const confirmCustomerCollect = useConfirmCustomerCollect(order.id);
  const updateLogisticsMode = useUpdateLogisticsMode(order.id);
  const requestStorage = useRequestStorage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [driverId, setDriverId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [notes, setNotes] = useState("");
  const [storageOpen, setStorageOpen] = useState(false);
  const [storageReason, setStorageReason] = useState("");
  const [expectedRetrievalAt, setExpectedRetrievalAt] = useState("");
  const [logisticsConfirm, setLogisticsConfirm] = useState<
    | { kind: "deliveryMode"; next: "driver" | "customer" }
    | { kind: "customerCollect" }
    | null
  >(null);
  const isScheduled =
    order.status === "ready_for_delivery" || !!order.deliveryScheduledAt;
  const isCustomerDelivery = (order.deliveryMode ?? "driver") === "customer";

  const openDeliveryDialog = () => {
    setDriverId(order.deliveryDriverId ?? "");
    setScheduledAt(toDatetimeLocalValue(order.deliveryScheduledAt));
    setNotes(order.deliveryNotes ?? "");
    setDialogOpen(true);
  };

  const handleSaveDelivery = async () => {
    await assignDelivery.mutateAsync({
      deliveryDriverId: driverId || undefined,
      deliveryScheduledAt: scheduledAt || undefined,
      deliveryNotes: notes || undefined,
      toastIntent: isScheduled ? "update" : "schedule",
    });
    setDialogOpen(false);
  };

  const handleRequestStorage = async () => {
    await requestStorage.mutateAsync({
      orderId: order.id,
      storageReason: storageReason || undefined,
      expectedRetrievalAt: expectedRetrievalAt || undefined,
    });
    setStorageOpen(false);
    setStorageReason("");
    setExpectedRetrievalAt("");
  };

  const secondary: TaskCardSecondaryAction[] = [];
  if (canManage && !isCustomerDelivery && isScheduled) {
    secondary.push({
      key: "edit",
      label: t("tasks.operator.editSchedule"),
      icon: Pencil,
      onClick: openDeliveryDialog,
    });
  }
  if (canManage && !isCustomerDelivery) {
    secondary.push({
      key: "to-customer",
      label: t("orderDetail.actions.switchToCustomerDelivery"),
      icon: User,
      disabled: updateLogisticsMode.isPending,
      onClick: () =>
        setLogisticsConfirm({ kind: "deliveryMode", next: "customer" }),
    });
  }
  if (canManage && isCustomerDelivery) {
    secondary.push({
      key: "to-driver",
      label: t("orderDetail.actions.switchToDriverDelivery"),
      icon: Truck,
      disabled: updateLogisticsMode.isPending,
      onClick: () =>
        setLogisticsConfirm({ kind: "deliveryMode", next: "driver" }),
    });
  }
  if (canManage) {
    secondary.push({
      key: "store",
      label: t("tasks.warehouse.storeAction"),
      icon: Archive,
      onClick: () => setStorageOpen(true),
    });
  }

  let primary: ReactNode = null;
  if (canManage && !isCustomerDelivery && !isScheduled) {
    primary = (
      <Button onClick={openDeliveryDialog}>
        {t("tasks.operator.scheduleDelivery")}
      </Button>
    );
  } else if (canManage && isCustomerDelivery) {
    primary = (
      <Button
        onClick={() => setLogisticsConfirm({ kind: "customerCollect" })}
        disabled={confirmCustomerCollect.isPending}
      >
        <CheckCircle2 />
        {confirmCustomerCollect.isPending
          ? t("orderDetail.actions.customerCollecting")
          : t("orderDetail.actions.customerCollect")}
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
            {isScheduled && order.deliveryScheduledAt && (
              <TimeCountdownBadge
                targetAt={order.deliveryScheduledAt}
                purpose="delivery"
              />
            )}
            <DeadlineBadge
              deliveryScheduledAt={order.deliveryScheduledAt}
              promisedAt={order.promisedAt}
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

        {isCustomerDelivery ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm text-violet-900 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-100">
            <User className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-300" />
            <p className="leading-snug">
              {t("createOrder.fields.customerDeliveryHint")}
            </p>
          </div>
        ) : null}

        <div className="space-y-2">
          <TaskCardPhoneRow phone={order.customer?.phoneNumber} />
          <CustomerLocationLinks
            address={order.customer?.address}
            locationLat={order.customer?.locationLat}
            locationLng={order.customer?.locationLng}
          />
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
          {isScheduled && order.deliveryScheduledAt ? (
            <InfoRow
              icon={Calendar}
              iconTone="green"
              label={t("tasks.operator.scheduleLabel")}
              value={formatDateTime(order.deliveryScheduledAt)}
            />
          ) : null}
          {isScheduled && !isCustomerDelivery ? (
            <InfoRow
              icon={Truck}
              iconTone="blue"
              label={t("common.fields.driver")}
              value={
                order.deliveryDriverName
                  ? order.deliveryDriverName
                  : t("tasks.operator.scheduledDriverUnassigned")
              }
            />
          ) : null}
          {isScheduled && order.deliveryNotes ? (
            <InfoRow
              icon={MessageSquare}
              iconTone="purple"
              label={t("orderDetail.deliveryDialog.notesLabel")}
              value={order.deliveryNotes}
            />
          ) : null}
        </InfoPanel>

        {order.items && order.items.length > 0 ? (
          <ReadyOrderItemsSummary
            items={order.items}
            title={t("tasks.operator.itemsTitle")}
            servicePriceOverrides={order.servicePriceOverrides}
          />
        ) : null}
      </CardHeader>

      <TaskCardFooter secondary={secondary} primary={primary} />

      <Dialog open={storageOpen} onOpenChange={setStorageOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.warehouse.storeTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.warehouse.storeHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.reasonLabel")}
              </label>
              <Textarea
                rows={2}
                placeholder={t("tasks.warehouse.reasonPlaceholder")}
                value={storageReason}
                onChange={(e) => setStorageReason(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.warehouse.expectedLabel")}
              </label>
              <Input
                type="datetime-local"
                value={expectedRetrievalAt}
                onChange={(e) => setExpectedRetrievalAt(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStorageOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleRequestStorage()}
              disabled={requestStorage.isPending}
            >
              {requestStorage.isPending
                ? t("common.actions.saving")
                : t("tasks.warehouse.storeSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isScheduled
                ? t("tasks.operator.editDialogTitle")
                : t("tasks.operator.scheduleDelivery")}
            </DialogTitle>
            <DialogDescription>
              {isScheduled
                ? t("tasks.operator.editHint")
                : t("tasks.operator.scheduleHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.operator.scheduleLabel")}
              </label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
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
                rows={3}
                placeholder={t("tasks.operator.deliveryNotes")}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSaveDelivery()}
              disabled={assignDelivery.isPending}
            >
              {assignDelivery.isPending
                ? t("common.actions.saving")
                : isScheduled
                  ? t("tasks.operator.saveDelivery")
                  : t("orderDetail.deliveryDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(logisticsConfirm)}
        onOpenChange={(open) => {
          if (!open) setLogisticsConfirm(null);
        }}
        title={
          logisticsConfirm?.kind === "customerCollect"
            ? t("orderDetail.confirm.customerCollectTitle")
            : logisticsConfirm?.next === "customer"
              ? t("orderDetail.confirm.customerDeliveryTitle")
              : t("orderDetail.confirm.driverDeliveryTitle")
        }
        description={
          logisticsConfirm?.kind === "customerCollect"
            ? t("orderDetail.confirm.customerCollectDesc")
            : logisticsConfirm?.next === "customer"
              ? t("orderDetail.confirm.customerDeliveryDesc")
              : t("orderDetail.confirm.driverDeliveryDesc")
        }
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
        isLoading={
          updateLogisticsMode.isPending || confirmCustomerCollect.isPending
        }
        onConfirm={() => {
          if (!logisticsConfirm) return;
          if (logisticsConfirm.kind === "customerCollect") {
            confirmCustomerCollect.mutate(undefined, {
              onSuccess: () => setLogisticsConfirm(null),
            });
            return;
          }
          updateLogisticsMode.mutate(
            { deliveryMode: logisticsConfirm.next },
            { onSuccess: () => setLogisticsConfirm(null) },
          );
        }}
      />
    </Card>
  );
}
