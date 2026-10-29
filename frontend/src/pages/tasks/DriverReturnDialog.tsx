import { useState } from "react";
import { Clock, CalendarClock, MapPinned, MoreHorizontal, PackageX } from "lucide-react";
import { ConfirmDialog } from "@/components/common";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";
import {
  DRIVER_RETURN_REASONS,
  useReturnRequest,
  type DispatchLeg,
  type DriverReturnReason,
} from "@/modules/dispatch";
import { useReleaseClaim, useReleaseDeliveryClaim } from "@/modules/orders";
import { ReasonTiles } from "./DriverTripBar";

const REASON_ICON: Record<DriverReturnReason, typeof Clock> = {
  van_full: PackageX,
  no_time: Clock,
  far: MapPinned,
  customer_time: CalendarClock,
  other: MoreHorizontal,
};

/**
 * Buyurtmani QAYTARISH — sabab bilan. Tizim bergan yoki o'zi olgan
 * buyurtma darhol navbatga qaytadi; dispetcher BIRIKTIRGANINI haydovchi
 * o'zi qaytara olmaydi — xuddi shu oyna dispetcherga SO'ROV yuboradi
 * (`pinned`), qarorni dispetcher qiladi. «Boshqa» — izoh majburiy.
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
  const releasePickup = useReleaseClaim();
  const releaseDelivery = useReleaseDeliveryClaim();
  const request = useReturnRequest();
  const release = leg === "delivery" ? releaseDelivery : releasePickup;
  const busy = release.isPending || request.isPending;
  const noteMissing = reason === "other" && !note.trim();
  const done = () => {
    onOpenChange(false);
    setNote("");
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(pinned ? "dispatch.return.pinnedTitle" : "dispatch.return.title")}
      description={t(pinned ? "dispatch.return.pinnedHint" : "dispatch.return.hint")}
      confirmVariant={pinned ? "default" : "destructive"}
      confirmLabel={t(pinned ? "dispatch.return.submitRequest" : "dispatch.return.submit")}
      isLoading={busy}
      confirmDisabled={noteMissing}
      onConfirm={() => {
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
