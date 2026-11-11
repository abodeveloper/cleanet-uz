import { useEffect, useState } from "react";
import { Clock, CalendarClock, MapPinned, MoreHorizontal, PackageX } from "lucide-react";
import { ConfirmDialog, InfoCallout } from "@/components/common";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import {
  DRIVER_RETURN_REASONS,
  useReturnRequest,
  type DispatchLeg,
  type DriverReturnReason,
} from "@/modules/dispatch";
import { useDriverReschedule, useReleaseClaim, useReleaseDeliveryClaim } from "@/modules/orders";
import {
  defaultTimeWindowDraft,
  draftAsWire,
  timeWindowDraftError,
  type TimeWindowDraft,
} from "@/modules/orders/utils/time-window";
import { routeDayOf } from "@/modules/orders/utils/route-day";
import { ReasonTiles } from "./DriverTripBar";

const REASON_ICON: Record<DriverReturnReason, typeof Clock> = {
  van_full: PackageX,
  no_time: Clock,
  far: MapPinned,
  customer_time: CalendarClock,
  other: MoreHorizontal,
};

/**
 * Buyurtmani QAYTARISH — sabab bilan. «Mijoz boshqa vaqt» — yangi vaqt
 * yoziladi va biriktirish SAQLANADI (navbatga qaytmaydi). Boshqa sabablar
 * avvalgidek: tizim/o‘zi olgani navbatga, dispetcher biriktirgani — so‘rov.
 */
export function DriverReturnDialog({
  open,
  onOpenChange,
  orderId,
  leg,
  pinned,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orderId: string;
  leg: DispatchLeg;
  pinned: boolean;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<DriverReturnReason>("no_time");
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<TimeWindowDraft | null>(null);
  const releasePickup = useReleaseClaim();
  const releaseDelivery = useReleaseDeliveryClaim();
  const request = useReturnRequest();
  const reschedule = useDriverReschedule();
  const release = leg === "delivery" ? releaseDelivery : releasePickup;
  const busy = release.isPending || request.isPending || reschedule.isPending;
  const noteMissing = reason === "other" && !note.trim();
  const isTime = reason === "customer_time";
  const timeErr = isTime && draft ? timeWindowDraftError(draft) : null;
  const wire = isTime && draft && !timeErr ? draftAsWire(draft) : null;
  const leavesToday =
    wire?.at != null &&
    (routeDayOf(wire.at) === "tomorrow" || routeDayOf(wire.at) === "later");
  const done = () => {
    onOpenChange(false);
    setNote("");
    setDraft(null);
  };

  useEffect(() => {
    if (!open) return;
    setReason("no_time");
    setNote("");
    setDraft(null);
  }, [open]);

  useEffect(() => {
    if (isTime && !draft) setDraft(defaultTimeWindowDraft());
  }, [isTime, draft]);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        isTime
          ? t("dispatch.reschedule.title")
          : t(pinned ? "dispatch.return.pinnedTitle" : "dispatch.return.title")
      }
      description={
        isTime
          ? t("dispatch.reschedule.hint")
          : t(pinned ? "dispatch.return.pinnedHint" : "dispatch.return.hint")
      }
      confirmVariant={isTime || pinned ? "default" : "destructive"}
      confirmLabel={
        isTime
          ? t("dispatch.reschedule.submit")
          : t(pinned ? "dispatch.return.submitRequest" : "dispatch.return.submit")
      }
      isLoading={busy}
      confirmDisabled={isTime ? !wire : noteMissing}
      onConfirm={() => {
        if (isTime) {
          if (!wire?.at) return;
          reschedule.mutate(
            {
              orderId,
              leg,
              scheduledAt: wire.at,
              windowEnd: wire.end,
              windowKind: wire.kind,
              note: note.trim() || undefined,
            },
            { onSuccess: done },
          );
          return;
        }
        const payload = { orderId, reason, note: note.trim() || undefined };
        if (pinned) request.mutate({ ...payload, leg }, { onSuccess: done });
        else release.mutate(payload, { onSuccess: done });
      }}
    >
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("dispatch.return.reason")}</p>
        <ReasonTiles
          options={DRIVER_RETURN_REASONS}
          value={reason}
          onChange={setReason}
          icon={(r) => REASON_ICON[r]}
          label={(r) => t(`dispatch.returnReason.${r}`)}
        />
      </div>
      {isTime ? (
        <>
          <TimeWindowField
            value={draft}
            onChange={setDraft}
            label={t(
              leg === "pickup"
                ? "dispatch.reschedule.pickupLabel"
                : "dispatch.reschedule.deliveryLabel",
            )}
            optional={false}
          />
          {leavesToday ? (
            <InfoCallout tone="info" title={t("dispatch.reschedule.leavesTodayTitle")}>
              {t("dispatch.reschedule.leavesTodayHint")}
            </InfoCallout>
          ) : null}
        </>
      ) : null}
      <div className="space-y-1.5">
        <p className="text-sm font-medium">{t("dispatch.return.note")}</p>
        <Textarea
          rows={2}
          value={note}
          maxLength={300}
          placeholder={t("dispatch.return.notePlaceholder")}
          onChange={(e) => setNote(e.target.value)}
        />
        {noteMissing ? (
          <p className="text-xs text-muted-foreground">{t("dispatch.return.noteRequired")}</p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
