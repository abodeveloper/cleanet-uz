import { useState } from "react";
import { Loader2, Radio, Unplug } from "lucide-react";
import { useSaveVehicle, type Vehicle } from "@/modules/driver-tracking";
import { ConfirmDialog, InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFormatDate, useTranslation } from "@/i18n";

/**
 * Tracker — mashinaning maydoni EMAS, o'rnatish yozuvi, shuning uchun
 * o'z oynasi bor (tahrirlashdan ALOHIDA): biriktirish, almashtirish va
 * yechish. Almashtirilsa yoki yechilsa eski o'rnatish yopiladi, yo'l
 * tarixi qoladi (server: `setTrackerInTx`). Mashina nomi va raqami bu
 * yerda tegilmaydi — o'sha qiymatlar bilan yuboriladi.
 */
export function VehicleTrackerDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const save = useSaveVehicle();
  const current = vehicle.tracker;
  const [trackerId, setTrackerId] = useState(current?.uniqueId ?? "");
  const [simPhone, setSimPhone] = useState(current?.simPhone ?? "");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const id = trackerId.trim();
  const unchanged =
    id === (current?.uniqueId ?? "") &&
    simPhone.trim() === (current?.simPhone ?? "");

  const submit = (nextId: string | null, nextSim: string | null) =>
    save.mutate(
      {
        id: vehicle.id,
        input: {
          name: vehicle.name,
          plateNumber: vehicle.plateNumber,
          trackerId: nextId,
          simPhone: nextId ? nextSim : null,
        },
      },
      { onSuccess: onClose },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (id && !unchanged) submit(id, simPhone.trim() || null);
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {current
                ? t("vehicles.menu.changeTracker")
                : t("vehicles.menu.attachTracker")}{" "}
              — {vehicle.name}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {current ? (
              <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3.5 py-3">
                <Radio className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted-foreground">
                    {t("vehicles.trackerDialog.current")}
                  </span>
                  <span className="block font-mono text-sm font-semibold">
                    {current.uniqueId}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t("vehicles.installedAt")}:{" "}
                    {formatDateAbsolute(current.installedAt)}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmRemove(true)}
                >
                  <Unplug className="size-4" />
                  {t("vehicles.trackerDialog.remove")}
                </Button>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>
                {current
                  ? t("vehicles.trackerDialog.newId")
                  : t("vehicles.trackerId")}
              </Label>
              <Input
                value={trackerId}
                onChange={(e) => setTrackerId(e.target.value)}
                placeholder={t("vehicles.trackerIdPlaceholder")}
                maxLength={40}
                inputMode="numeric"
                className="font-mono"
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                {t("vehicles.trackerIdHint")}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>{t("vehicles.simPhone")}</Label>
              <Input
                value={simPhone}
                onChange={(e) => setSimPhone(e.target.value)}
                placeholder="+998 90 123 45 67"
                maxLength={30}
                inputMode="tel"
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">
                {t("vehicles.simPhoneHint")}
              </p>
            </div>

            <InfoCallout tone="info">
              {current
                ? t("vehicles.trackerDialog.replaceHint")
                : t("vehicles.trackerDialog.attachHint")}
            </InfoCallout>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={save.isPending}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={!id || unchanged || save.isPending}>
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </form>

        <ConfirmDialog
          open={confirmRemove}
          onOpenChange={setConfirmRemove}
          title={t("vehicles.trackerDialog.removeTitle", {
            name: vehicle.name,
          })}
          description={t("vehicles.trackerDialog.removeDescription")}
          isLoading={save.isPending}
          confirmLabel={t("vehicles.trackerDialog.remove")}
          onConfirm={() => submit(null, null)}
        />
      </DialogContent>
    </Dialog>
  );
}
