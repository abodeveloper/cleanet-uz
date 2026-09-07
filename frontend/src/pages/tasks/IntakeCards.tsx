import { useState } from "react";
import {
  Inbox,
  RefreshCw,
  Truck,
  PackageCheck,
  StickyNote,
  Pencil,
  Package,
  Camera,
  PackageX,
  PackagePlus,
  Banknote,
  XCircle,
} from "lucide-react";
import {
  type IntakeOrder,
  useConfirmIntake,
  useReportItemNotArrived,
  useAddItemsAtIntake,
  useReceiveCustomerIntake,
  useSetPickupItemEvidence,
  useOrderFormData,
} from "@/modules/orders";
import {
  useCollectAdvance,
  useUpdateAdvance,
  useCancelAdvance,
  useUploadPaymentReceipt,
} from "@/modules/payments";
import { ConfirmDialog, MultiImageUpload, ImageUpload } from "@/components/common";
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RewashCategoryFields } from "@/components/orders/RewashCategoryFields";
import { canSubmitRewash } from "@/components/orders/rewash-submit";
import type { RewashCategory } from "@/modules/orders/rewash-categories";
import { IntakeIntentBadge } from "@/components/orders/IntakeIntentBadge";
import { resolveIntakeIntent } from "@/components/orders/intake-intent";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import {
  TaskCardOrderRef,
  TaskCardPhoneRow,
  InfoPanel,
  InfoRow,
  IntakeItemsSummary,
  OrderBadges,
  TaskCardPricingFooter,
} from "./taskCardParts";
import {
  TaskCardFooter,
  type TaskCardSecondaryAction,
} from "./TaskCardFooter";
import { PickupLinesEditor } from "./PickupLinesEditor";
import {
  buildPickupPayload,
  createPickupLine,
  pickupLinesFromItems,
} from "./pickup-lines";
import { toDatetimeLocalValue } from "@/lib/format-date";
import { orderCardHighlightClass, cn, formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useCompanyFieldRules } from "@/modules/companies";
import {
  COMPANY_FIELDS,
  isFieldRequired,
  isFieldVisible,
} from "@/lib/field-rules";
import { useLabels } from "@/i18n/useLabels";
import { toNumberValue } from "@/lib/number-format";

type Disposition = "storage" | "rewash" | "reschedule";

type AdvanceFormData = {
  amount: string;
  paymentMethod: string;
};

function isCustomerWaiting(order: IntakeOrder) {
  return order.status === "pending" && order.pickupMode === "customer";
}

function isCustomerPendingIntake(order: IntakeOrder) {
  return (
    order.status === "pending_intake" &&
    order.pickupMode === "customer" &&
    order.intakeReason === "pickup"
  );
}

export function IntakeCard({ order }: { order: IntakeOrder }) {
  const { t } = useTranslation();
  const { orderStatus, rewashCategories, paymentMethods } = useLabels();
  const confirmIntake = useConfirmIntake();
  const receiveCustomer = useReceiveCustomerIntake();
  const setPickupEvidence = useSetPickupItemEvidence();
  const collectAdvance = useCollectAdvance();
  const updateAdvance = useUpdateAdvance();
  const cancelAdvance = useCancelAdvance();
  const uploadReceipt = useUploadPaymentReceipt();
  const { data: formData } = useOrderFormData();
  const fieldRules = useCompanyFieldRules();
  const locationVisible = isFieldVisible(
    COMPANY_FIELDS.INTAKE_LOCATION,
    fieldRules,
  );
  const locationRequired = isFieldRequired(
    COMPANY_FIELDS.INTAKE_LOCATION,
    fieldRules,
  );

  const customerWaiting = isCustomerWaiting(order);
  const customerIntake = isCustomerPendingIntake(order);
  const canAddDefect = customerWaiting || customerIntake;
  // «Kelmadi» — faqat HAYDOVCHI olib kelgan buyurtmada va faqat qabul
  // kutayotgan buyumda. Mijoz o'zi keltirganda nomuvofiqlik bo'lishi mumkin
  // emas: buyumlarni qabul qiluvchining o'zi yozadi.
  const notArrived = useReportItemNotArrived();
  const [notArrivedItem, setNotArrivedItem] = useState<{
    id: string;
    shortId: string;
  } | null>(null);
  // «Kelmadi» ning ko'zgusi: haydovchi KAM yozgan bo'lsa qabul qiluvchi
  // qatorni o'zi qo'shadi. Bu yerda XABAR bilan cheklanmaymiz — gilam
  // jismonan sexda turibdi va ro'yxatga kirmasa umuman kuzatilmaydi.
  const addExtra = useAddItemsAtIntake(order.id);
  const [extraOpen, setExtraOpen] = useState(false);
  const [extraLines, setExtraLines] = useState([createPickupLine()]);
  const [extraNote, setExtraNote] = useState("");
  const hasItems = (order.items?.length ?? 0) > 0;
  const reason = order.intakeReason;
  const intakeIntent = resolveIntakeIntent(reason, order.intakeDisposition, {
    status: order.status,
    pickupMode: order.pickupMode,
  });
  const [simpleConfirmOpen, setSimpleConfirmOpen] = useState(false);
  const [customerItemsOpen, setCustomerItemsOpen] = useState(false);
  const [dispositionOpen, setDispositionOpen] = useState(false);
  const [dispositionConfirmOpen, setDispositionConfirmOpen] = useState(false);
  const [disposition, setDisposition] = useState<Disposition>("storage");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<RewashCategory | "">("");
  const [extraCategories, setExtraCategories] = useState<RewashCategory[]>([]);
  const [expectedAt, setExpectedAt] = useState("");
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [cancelAdvanceOpen, setCancelAdvanceOpen] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const advanceForm = useForm<AdvanceFormData>({
    defaultValues: { amount: "", paymentMethod: "cash" },
  });
  const advancePaymentMethod = useWatch({
    control: advanceForm.control,
    name: "paymentMethod",
  });
  const advanceWindow = customerWaiting || customerIntake;
  const canCollectAdvance = advanceWindow && hasItems && !order.hasAdvance;
  const canEditAdvance = advanceWindow && !!order.pendingAdvance;
  const [intakeLocation, setIntakeLocation] = useState("");
  const [lines, setLines] = useState([createPickupLine()]);
  const [evidenceItem, setEvidenceItem] = useState<
    NonNullable<IntakeOrder["items"]>[number] | null
  >(null);
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [defectNote, setDefectNote] = useState("");

  const locationMissing = locationRequired && !intakeLocation.trim();
  const pickupPayload = buildPickupPayload(lines);
  const canSaveItems = pickupPayload.length > 0;

  const handleAccept = async () => {
    if (locationMissing) return;
    // Mijoz kutilmoqda: avval sexga topshirish, keyin joy + qabul
    // (haydovchi «Sexga topshirish» + sex «Qabul qildim» — bir odamda).
    if (customerWaiting) {
      await receiveCustomer.mutateAsync({ orderId: order.id });
    }
    await confirmIntake.mutateAsync({
      orderId: order.id,
      intakeLocation: locationVisible
        ? intakeLocation.trim() || undefined
        : undefined,
    });
    setSimpleConfirmOpen(false);
  };

  /** Buyumlarni yozish / tahrirlash (pending da qoralama). */
  const handleSaveCustomerItems = async () => {
    if (!canSaveItems) return;
    await receiveCustomer.mutateAsync({
      orderId: order.id,
      lines: pickupPayload,
    });
    setCustomerItemsOpen(false);
    setLines([createPickupLine()]);
  };

  const openEvidence = (item: NonNullable<IntakeOrder["items"]>[number]) => {
    setEvidenceItem(item);
    setDefectPhotos(item.defectPhotos ?? []);
    setDefectNote(item.defectNote ?? "");
  };

  const saveEvidence = async () => {
    if (!evidenceItem) return;
    await setPickupEvidence.mutateAsync({
      itemId: evidenceItem.id,
      photos: defectPhotos,
      note: defectNote.trim() || undefined,
    });
    setEvidenceItem(null);
  };

  const handleAcceptNotAccepted = async () => {
    if (disposition === "rewash" && !canSubmitRewash(category, note)) return;
    if (locationMissing) return;
    await confirmIntake.mutateAsync({
      orderId: order.id,
      intakeLocation: locationVisible
        ? intakeLocation.trim() || undefined
        : undefined,
      disposition,
      category: disposition === "rewash" ? category : undefined,
      extraCategories:
        disposition === "rewash" && extraCategories.length
          ? extraCategories
          : undefined,
      note: note.trim() || undefined,
      expectedRetrievalAt:
        disposition === "storage" ? expectedAt || undefined : undefined,
    });
    setDispositionConfirmOpen(false);
    setDispositionOpen(false);
  };

  const orderLabel = `#${order.orderNumber}`;
  const customerLabel = order.customer?.fullName ?? "—";
  const simpleConfirmTitle = customerWaiting
    ? t("tasks.confirm.intakeCustomerTitle")
    : reason === "rework"
      ? t("tasks.confirm.intakeReworkTitle")
      : t("tasks.confirm.intakePickupTitle");
  const simpleConfirmDesc = customerWaiting
    ? t("tasks.confirm.intakeCustomerDesc", {
        order: orderLabel,
        customer: customerLabel,
      })
    : reason === "rework"
      ? t("tasks.confirm.intakeReworkDesc", {
          order: orderLabel,
          customer: customerLabel,
        })
      : t("tasks.confirm.intakePickupDesc", {
          order: orderLabel,
          customer: customerLabel,
        });

  const openItemsEditor = () => {
    setLines(pickupLinesFromItems(order.items ?? []));
    setCustomerItemsOpen(true);
  };

  const acceptBusy = confirmIntake.isPending || receiveCustomer.isPending;

  const openAdvance = (edit = false) => {
    if (edit && order.pendingAdvance) {
      setEditingAdvanceId(order.pendingAdvance.id);
      advanceForm.reset({
        amount: String(Number(order.pendingAdvance.amount) || ""),
        paymentMethod: order.pendingAdvance.paymentMethod || "cash",
      });
      setReceiptUrl(order.pendingAdvance.receiptUrl ?? null);
    } else {
      setEditingAdvanceId(null);
      advanceForm.reset({ amount: "", paymentMethod: "cash" });
      setReceiptUrl(null);
    }
    setAdvanceOpen(true);
  };

  const submitAdvance = async (data: AdvanceFormData) => {
    const amount = toNumberValue(data.amount) ?? 0;
    if (amount <= 0) return;
    const receipt =
      data.paymentMethod !== "cash" ? (receiptUrl ?? undefined) : undefined;
    if (editingAdvanceId) {
      await updateAdvance.mutateAsync({
        paymentId: editingAdvanceId,
        amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: receipt,
      });
    } else {
      await collectAdvance.mutateAsync({
        orderId: order.id,
        amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: receipt,
      });
    }
    setAdvanceOpen(false);
    setEditingAdvanceId(null);
    setReceiptUrl(null);
    advanceForm.reset({ amount: "", paymentMethod: "cash" });
  };

  const handleAdvanceReceipt = (file: File) => {
    uploadReceipt.mutate(file, { onSuccess: (url) => setReceiptUrl(url) });
  };

  const secondary: TaskCardSecondaryAction[] = [];
  // Faqat HAYDOVCHI olib kelgan buyurtmada: mijoz o'zi keltirganda
  // buyumlarni qabul qiluvchining o'zi yozadi, nomuvofiqlik bo'lmaydi.
  if (!canAddDefect && order.status === "pending_intake") {
    secondary.push({
      key: "add-extra-items",
      label: t("tasks.intake.extraArrived"),
      icon: PackagePlus,
      onClick: () => {
        setExtraLines([createPickupLine()]);
        setExtraNote("");
        setExtraOpen(true);
      },
      disabled: addExtra.isPending,
    });
  }
  if ((customerWaiting || customerIntake) && hasItems) {
    secondary.push({
      key: "edit-customer-items",
      label: t("tasks.intake.customerEditItems"),
      icon: Pencil,
      onClick: openItemsEditor,
      disabled: acceptBusy,
    });
  }
  if (canCollectAdvance) {
    secondary.push({
      key: "collect-advance",
      label: t("tasks.driver.collectAdvance"),
      icon: Banknote,
      onClick: () => openAdvance(false),
      disabled: collectAdvance.isPending,
    });
  }
  if (canEditAdvance) {
    secondary.push({
      key: "edit-advance",
      label: t("tasks.driver.editAdvance"),
      icon: Pencil,
      onClick: () => openAdvance(true),
      disabled: updateAdvance.isPending,
    });
    secondary.push({
      key: "cancel-advance",
      label: t("tasks.driver.cancelAdvance"),
      icon: XCircle,
      destructive: true,
      onClick: () => setCancelAdvanceOpen(true),
      disabled: cancelAdvance.isPending,
    });
  }

  const notArrivedDialog = notArrivedItem ? (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) setNotArrivedItem(null);
      }}
      title={t("tasks.intake.notArrivedTitle")}
      description={t("tasks.intake.notArrivedDescription", {
        shortId: notArrivedItem.shortId,
      })}
      confirmLabel={t("tasks.intake.notArrived")}
      confirmVariant="destructive"
      isLoading={notArrived.isPending}
      onConfirm={() =>
        notArrived.mutate(
          { itemId: notArrivedItem.id },
          { onSuccess: () => setNotArrivedItem(null) },
        )
      }
    />
  ) : null;

  let primary: React.ReactNode = null;
  if (customerWaiting && !hasItems) {
    primary = (
      <Button onClick={openItemsEditor} disabled={receiveCustomer.isPending}>
        <Package />
        {t("tasks.intake.customerReceiveTitle")}
      </Button>
    );
  } else if (customerWaiting && hasItems) {
    primary = (
      <Button
        onClick={() => setSimpleConfirmOpen(true)}
        disabled={acceptBusy}
      >
        <PackageCheck />
        {t("tasks.intake.acceptAction")}
      </Button>
    );
  } else if (reason === "not_accepted") {
    primary = (
      <Button
        onClick={() => {
          setDisposition(order.intakeDisposition ?? "storage");
          setNote("");
          setExpectedAt(toDatetimeLocalValue(order.expectedRetrievalAt));
          setDispositionOpen(true);
        }}
        disabled={confirmIntake.isPending}
      >
        <PackageCheck />
        {t("tasks.intake.acceptAction")}
      </Button>
    );
  } else {
    primary = (
      <Button
        onClick={() => setSimpleConfirmOpen(true)}
        disabled={confirmIntake.isPending}
      >
        <PackageCheck />
        {t("tasks.intake.acceptAction")}
      </Button>
    );
  }

  return (
    <>
      {notArrivedDialog}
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
            <IntakeIntentBadge
              reason={reason}
              disposition={order.intakeDisposition}
              status={order.status}
              pickupMode={order.pickupMode}
            />
            <DeadlineBadge promisedAt={order.promisedAt} />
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
          <CustomerLocationLinks address={order.customer?.address} />
        </div>

        <InfoPanel>
          {order.driverName ? (
            <InfoRow
              icon={Truck}
              iconTone="blue"
              label={t("common.fields.driver")}
              value={order.driverName}
            />
          ) : null}
          {order.notes ? (
            <InfoRow
              icon={StickyNote}
              iconTone="neutral"
              label={t("common.fields.notes")}
              value={order.notes}
            />
          ) : null}
          {reason === "not_accepted" && order.storageReason ? (
            <InfoRow
              icon={StickyNote}
              iconTone="amber"
              label={t("tasks.warehouse.reasonLabel")}
              value={order.storageReason}
            />
          ) : null}
        </InfoPanel>

        {hasItems ? (
          <IntakeItemsSummary
            items={order.items!}
            title={t("tasks.fields.items")}
            rewashCategories={rewashCategories}
            servicePriceOverrides={order.servicePriceOverrides}
            renderRowActions={(itemId) => {
              const item = order.items?.find((row) => row.id === itemId);
              if (!item) return null;
              const hasEvidence =
                (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
              // Oxirgi qabul kutayotgan buyum bo'lsa server rad etadi
              // (hech narsa kelmagani — boshqa hodisa), tugmani ham
              // ko'rsatmaymiz.
              const pendingCount = (order.items ?? []).filter(
                (row) => row.itemStatus === "pending_intake",
              ).length;
              const canReportMissing =
                !canAddDefect &&
                item.itemStatus === "pending_intake" &&
                pendingCount > 1;
              return (
                <div className="flex items-center gap-1.5">
                  {canAddDefect ? (
                    <Button
                      type="button"
                      size="icon"
                      variant={hasEvidence ? "secondary" : "outline"}
                      className="size-8"
                      onClick={() => openEvidence(item)}
                      disabled={setPickupEvidence.isPending}
                      aria-label={
                        hasEvidence
                          ? t("orderDetail.correction.editDefect")
                          : t("tasks.driver.addDefect")
                      }
                    >
                      <Camera className="size-3.5" />
                    </Button>
                  ) : null}
                  {canReportMissing ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() =>
                        setNotArrivedItem({
                          id: item.id,
                          shortId: item.shortId,
                        })
                      }
                      disabled={notArrived.isPending}
                    >
                      <PackageX className="size-3.5" />
                      {t("tasks.intake.notArrived")}
                    </Button>
                  ) : null}
                </div>
              );
            }}
            footer={
              <TaskCardPricingFooter
                items={order.items!}
                servicePriceOverrides={order.servicePriceOverrides}
                discountType={order.discountType ?? undefined}
                discountPercent={order.discountPercent}
                discountValue={order.discountValue}
                totalAmount={order.totalAmount}
                paidAmount={order.paidAmount}
                advanceTotal={order.advanceTotal}
              />
            }
          />
        ) : customerWaiting ? (
          <p className="text-sm text-muted-foreground">
            {t("tasks.intake.customerWaitingHint")}
          </p>
        ) : null}
        {customerWaiting && hasItems ? (
          <p className="text-sm text-muted-foreground">
            {t("tasks.intake.customerReadyHint")}
          </p>
        ) : null}
      </CardHeader>

      <TaskCardFooter secondary={secondary} primary={primary} />

      <Dialog
        open={!!evidenceItem}
        onOpenChange={(open) => {
          if (!open) setEvidenceItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tasks.driver.defectDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.driver.defectDialogDesc", {
                item: evidenceItem?.shortId ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                {t("tasks.driver.defectPhotos")}
              </label>
              <MultiImageUpload
                value={defectPhotos}
                onChange={setDefectPhotos}
              />
              <p className="text-xs text-muted-foreground">
                {t("tasks.driver.defectPhotoHint")}
              </p>
            </div>
            <Textarea
              value={defectNote}
              onChange={(e) => setDefectNote(e.target.value)}
              placeholder={t("tasks.driver.defectNotePlaceholder")}
              rows={3}
            />
          </DialogBody>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEvidenceItem(null)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void saveEvidence()}
              disabled={setPickupEvidence.isPending}
            >
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={extraOpen}
        onOpenChange={(open) => {
          setExtraOpen(open);
          if (!open) {
            setExtraLines([createPickupLine()]);
            setExtraNote("");
          }
        }}
      >
        <DialogContent className="overflow-x-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("tasks.intake.extraArrivedTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.intake.extraArrivedDescription", {
                order: orderLabel,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <PickupLinesEditor
              lines={extraLines}
              services={formData?.services ?? []}
              onChange={setExtraLines}
              disabled={addExtra.isPending}
              hideHeader
              servicePriceOverrides={order.servicePriceOverrides}
            />
            <div>
              <Label className="mb-1.5 block">
                {t("tasks.intake.extraArrivedNoteLabel")}
              </Label>
              <Textarea
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder={t("tasks.intake.extraArrivedNotePlaceholder")}
                rows={2}
                maxLength={1000}
                disabled={addExtra.isPending}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setExtraOpen(false)}
              disabled={addExtra.isPending}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                // Narx ATAYLAB yuborilmaydi — server katalogdan oladi.
                const lines = buildPickupPayload(extraLines).map(
                  ({ serviceId, quantity, width, length }) => ({
                    serviceId,
                    quantity,
                    width,
                    length,
                  }),
                );
                if (!lines.length) return;
                addExtra.mutate(
                  { lines, note: extraNote.trim() || undefined },
                  { onSuccess: () => setExtraOpen(false) },
                );
              }}
              disabled={
                addExtra.isPending || buildPickupPayload(extraLines).length === 0
              }
            >
              {t("tasks.intake.extraArrivedSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={customerItemsOpen}
        onOpenChange={(open) => {
          setCustomerItemsOpen(open);
          if (!open) setLines([createPickupLine()]);
        }}
      >
        <DialogContent className="overflow-x-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t("tasks.intake.customerReceiveTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("tasks.intake.customerReceiveDesc", {
                order: orderLabel,
                customer: customerLabel,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <PickupLinesEditor
              lines={lines}
              services={formData?.services ?? []}
              onChange={setLines}
              disabled={receiveCustomer.isPending}
              hideHeader
              servicePriceOverrides={order.servicePriceOverrides}
            />
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCustomerItemsOpen(false)}
              disabled={receiveCustomer.isPending}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSaveCustomerItems()}
              disabled={receiveCustomer.isPending || !canSaveItems}
            >
              {receiveCustomer.isPending
                ? t("tasks.intake.customerReceiving")
                : t("tasks.intake.customerReceiveAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dispositionOpen} onOpenChange={setDispositionOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.intake.dispositionTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.intake.dispositionHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div className="grid gap-2">
              {(
                [
                  { value: "storage", icon: Inbox },
                  { value: "rewash", icon: RefreshCw },
                  { value: "reschedule", icon: Truck },
                ] as { value: Disposition; icon: typeof Inbox }[]
              ).map(({ value, icon: Icon }) => {
                const selected = disposition === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDisposition(value)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      selected
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span>
                      <span className="font-medium">
                        {t(`tasks.intake.disposition.${value}.label`)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t(`tasks.intake.disposition.${value}.hint`)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {disposition === "rewash" ? (
              <RewashCategoryFields
                category={category}
                extraCategories={extraCategories}
                note={note}
                onCategoryChange={setCategory}
                onExtraChange={setExtraCategories}
                onNoteChange={setNote}
              />
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t("tasks.warehouse.returnNoteLabel")}
                </label>
                <Textarea
                  rows={2}
                  placeholder={
                    disposition === "storage"
                      ? t("tasks.warehouse.reasonPlaceholder")
                      : t("tasks.warehouse.returnNotePlaceholder")
                  }
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            )}
            {disposition === "storage" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t("tasks.warehouse.expectedLabel")}
                </label>
                <Input
                  type="datetime-local"
                  value={expectedAt}
                  onChange={(e) => setExpectedAt(e.target.value)}
                />
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDispositionOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => {
                if (
                  disposition === "rewash" &&
                  !canSubmitRewash(category, note)
                ) {
                  return;
                }
                setDispositionConfirmOpen(true);
              }}
              disabled={
                disposition === "rewash" && !canSubmitRewash(category, note)
              }
            >
              {t("tasks.intake.acceptAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={simpleConfirmOpen}
        onOpenChange={setSimpleConfirmOpen}
        title={simpleConfirmTitle}
        description={simpleConfirmDesc}
        onConfirm={() => void handleAccept()}
        isLoading={acceptBusy}
        confirmLabel={t("tasks.intake.acceptAction")}
        confirmVariant="default"
        confirmDisabled={locationMissing}
      >
        {locationVisible ? (
          <div className="space-y-1.5">
            <label
              htmlFor={`intake-location-${order.id}`}
              className="text-sm font-medium"
            >
              {t("tasks.intake.locationLabel")}
              {locationRequired ? (
                <span className="text-destructive"> *</span>
              ) : null}
            </label>
            <Input
              id={`intake-location-${order.id}`}
              value={intakeLocation}
              onChange={(e) => setIntakeLocation(e.target.value)}
              placeholder={t("tasks.intake.locationPlaceholder")}
              maxLength={50}
            />
            <p className="text-xs text-muted-foreground">
              {t("tasks.intake.locationHint")}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={dispositionConfirmOpen}
        onOpenChange={setDispositionConfirmOpen}
        title={t("tasks.confirm.intakeNotAcceptedTitle")}
        description={t("tasks.confirm.intakeNotAcceptedDesc", {
          order: orderLabel,
          customer: customerLabel,
          disposition: t(`tasks.intake.disposition.${disposition}.label`),
          intent: intakeIntent
            ? t(`tasks.intake.intent.${intakeIntent}`)
            : t("tasks.intake.intent.unknown"),
        })}
        onConfirm={() => void handleAcceptNotAccepted()}
        isLoading={confirmIntake.isPending}
        confirmLabel={t("tasks.intake.acceptAction")}
        confirmVariant="default"
        confirmDisabled={locationMissing}
      >
        {locationVisible ? (
          <div className="space-y-1.5">
            <label
              htmlFor={`intake-location-disp-${order.id}`}
              className="text-sm font-medium"
            >
              {t("tasks.intake.locationLabel")}
              {locationRequired ? (
                <span className="text-destructive"> *</span>
              ) : null}
            </label>
            <Input
              id={`intake-location-disp-${order.id}`}
              value={intakeLocation}
              onChange={(e) => setIntakeLocation(e.target.value)}
              placeholder={t("tasks.intake.locationPlaceholder")}
              maxLength={50}
            />
            <p className="text-xs text-muted-foreground">
              {t("tasks.intake.locationHint")}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>

      <FormDialog
        open={advanceOpen}
        onOpenChange={setAdvanceOpen}
        title={
          editingAdvanceId
            ? t("tasks.driver.editAdvance")
            : t("tasks.driver.advanceDialogTitle")
        }
        description={t("tasks.driver.advanceDialogDescription")}
        form={advanceForm}
        onSubmit={submitAdvance}
        submitLabel={
          editingAdvanceId
            ? t("common.actions.save")
            : t("tasks.driver.collectAdvance")
        }
        loadingLabel={t("tasks.driver.paymentSubmitting")}
        isSubmitting={collectAdvance.isPending || updateAdvance.isPending}
      >
        {Number(order.advanceTotal ?? 0) > 0 ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            {t("tasks.driver.advanceCollectedLabel")}:{" "}
            <span className="font-semibold">
              {formatMoney(order.advanceTotal ?? "0")}
            </span>
          </p>
        ) : null}
        <FormInput<AdvanceFormData>
          name="amount"
          label={t("common.fields.paymentAmount")}
          money
        />
        <FormSelect<AdvanceFormData>
          name="paymentMethod"
          label={t("common.fields.paymentMethod")}
          options={[...paymentMethods]}
        />
        {advancePaymentMethod !== "cash" && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium">
              {t("tasks.driver.receiptLabel")}
            </label>
            <ImageUpload
              value={receiptUrl}
              isUploading={uploadReceipt.isPending}
              onFileSelected={handleAdvanceReceipt}
              onRemove={() => setReceiptUrl(null)}
              hint={t("tasks.driver.receiptHint")}
            />
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {t("tasks.driver.advanceHint")}
        </p>
      </FormDialog>

      <ConfirmDialog
        open={cancelAdvanceOpen}
        onOpenChange={setCancelAdvanceOpen}
        title={t("tasks.driver.cancelAdvanceTitle")}
        description={t("tasks.driver.cancelAdvanceDesc")}
        onConfirm={() => {
          if (order.pendingAdvance) {
            cancelAdvance.mutate(order.pendingAdvance.id, {
              onSuccess: () => setCancelAdvanceOpen(false),
            });
          }
        }}
        isLoading={cancelAdvance.isPending}
        confirmLabel={t("tasks.driver.cancelAdvance")}
      />
      </Card>
    </>
  );
}
