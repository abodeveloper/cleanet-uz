import { useState } from "react";
import { Inbox, RefreshCw, Truck, PackageCheck, StickyNote } from "lucide-react";
import {
  type IntakeOrder,
  useConfirmIntake,
} from "@/modules/orders";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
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
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import {
  TaskCardOrderRef,
  TaskCardPhoneRow,
  InfoPanel,
  InfoRow,
  IntakeItemsSummary,
  OrderBadges,
} from "./taskCardParts";
import { TaskCardFooter } from "./TaskCardFooter";
import { toDatetimeLocalValue } from "@/lib/format-date";
import { orderCardHighlightClass, cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useCompanyFieldRules } from "@/modules/companies";
import {
  COMPANY_FIELDS,
  isFieldRequired,
  isFieldVisible,
} from "@/lib/field-rules";
import { useLabels } from "@/i18n/useLabels";

type Disposition = "storage" | "rewash" | "reschedule";

export function IntakeCard({ order }: { order: IntakeOrder }) {
  const { t } = useTranslation();
  const { orderStatus, rewashCategories } = useLabels();
  const confirmIntake = useConfirmIntake();
  const fieldRules = useCompanyFieldRules();
  // Sexdagi joy: korxona sozlamasiga qarab ko'rinadi/majburiy bo'ladi.
  const locationVisible = isFieldVisible(
    COMPANY_FIELDS.INTAKE_LOCATION,
    fieldRules,
  );
  const locationRequired = isFieldRequired(
    COMPANY_FIELDS.INTAKE_LOCATION,
    fieldRules,
  );

  const reason = order.intakeReason;
  const intakeIntent = resolveIntakeIntent(reason, order.intakeDisposition);
  const [simpleConfirmOpen, setSimpleConfirmOpen] = useState(false);
  const [dispositionOpen, setDispositionOpen] = useState(false);
  const [dispositionConfirmOpen, setDispositionConfirmOpen] = useState(false);
  const [disposition, setDisposition] = useState<Disposition>("storage");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<RewashCategory | "">("");
  const [extraCategories, setExtraCategories] = useState<RewashCategory[]>([]);
  const [expectedAt, setExpectedAt] = useState("");
  const [intakeLocation, setIntakeLocation] = useState("");

  const locationMissing = locationRequired && !intakeLocation.trim();

  const handleAccept = async () => {
    if (locationMissing) return;
    await confirmIntake.mutateAsync({
      orderId: order.id,
      intakeLocation: locationVisible
        ? intakeLocation.trim() || undefined
        : undefined,
    });
    setSimpleConfirmOpen(false);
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
  const simpleConfirmTitle =
    reason === "rework"
      ? t("tasks.confirm.intakeReworkTitle")
      : t("tasks.confirm.intakePickupTitle");
  const simpleConfirmDesc =
    reason === "rework"
      ? t("tasks.confirm.intakeReworkDesc", {
          order: orderLabel,
          customer: customerLabel,
        })
      : t("tasks.confirm.intakePickupDesc", {
          order: orderLabel,
          customer: customerLabel,
        });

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
            <IntakeIntentBadge
              reason={reason}
              disposition={order.intakeDisposition}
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

        {order.items && order.items.length > 0 ? (
          <IntakeItemsSummary
            items={order.items}
            title={t("tasks.fields.items")}
            rewashCategories={rewashCategories}
            servicePriceOverrides={order.servicePriceOverrides}
          />
        ) : null}
      </CardHeader>

      <TaskCardFooter
        primary={
          <Button
            onClick={() => {
              if (reason === "not_accepted") {
                setDisposition(order.intakeDisposition ?? "storage");
                setNote("");
                setExpectedAt(toDatetimeLocalValue(order.expectedRetrievalAt));
                setDispositionOpen(true);
              } else {
                setSimpleConfirmOpen(true);
              }
            }}
            disabled={confirmIntake.isPending}
          >
            <PackageCheck />
            {t("tasks.intake.acceptAction")}
          </Button>
        }
      />

      {/* Qabul qilmadi — taqdirni tanlash */}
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
        isLoading={confirmIntake.isPending}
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
    </Card>
  );
}
