import { useState } from "react";
import { KeyRound, Loader2, MessageSquare, OctagonX } from "lucide-react";
import {
  engineGprsCheck,
  engineSmsCommand,
  useVehicleEngineCommand,
  useVehicleTrackerSetup,
  vehicleStatus,
  type Vehicle,
  type VehicleEngineAction,
  type VehicleEngineChannel,
} from "@/modules/driver-tracking";
import {
  InfoCallout,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { CommandLine } from "./VehicleDetailBody";

/** Backend `ENGINE_REASON_MIN` bilan bir xil. */
const REASON_MIN = 3;

/**
 * Dvigatelni bloklash / yoqish oynasi. Ikki yo'l:
 * - «Server orqali» — buyruq Traccar orqali trackerga; faqat tracker
 *   ULANGAN va (bloklashda) mashina TURGAN bo'lsa. Sekin yurayotgan
 *   mashina — alohida belgi bilan;
 * - «SMS bilan» — doim mavjud zaxira: buyruq ko'rsatiladi, xodim SIM
 *   raqamiga yuboradi va «SMS yubordim» bilan jurnalga yozadi.
 * Server yo'li yopiq bo'lsa (oflayn, eski joy, tez yuryapti) sababi aytiladi
 * va oyna SMS yo'lida ochiladi. Yakuniy qaror baribir serverda.
 */
export function VehicleEngineDialog({
  vehicle,
  action,
  onClose,
}: {
  vehicle: Vehicle;
  action: VehicleEngineAction;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const { data: setup } = useVehicleTrackerSetup(true);
  const gprsReady = Boolean(setup?.engineGprs);
  const { check, speedKmh } = engineGprsCheck(vehicle, action, gprsReady, now);
  const gprsOpen = check === "ok" || check === "moving";
  const [channel, setChannel] = useState<VehicleEngineChannel>(
    gprsOpen ? "gprs" : "sms",
  );
  const [reason, setReason] = useState("");
  const [confirmMoving, setConfirmMoving] = useState(false);
  const command = useVehicleEngineCommand();
  const stop = action === "stop";
  const status = vehicleStatus(t, vehicle, now);
  const phone = vehicle.tracker?.simPhone ?? null;
  const sms = engineSmsCommand(action);
  const useGprs = channel === "gprs" && gprsOpen;

  const reasonOk = !stop || reason.trim().length >= REASON_MIN;
  const movingOk = !useGprs || check !== "moving" || confirmMoving;
  const canSubmit = reasonOk && movingOk && !command.isPending;

  const submit = () =>
    command.mutate(
      {
        id: vehicle.id,
        input: {
          action,
          channel: useGprs ? "gprs" : "sms",
          reason: reason.trim() || null,
          confirmMoving: useGprs && check === "moving" && confirmMoving,
        },
      },
      { onSuccess: onClose },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t(
              stop
                ? "vehicles.engine.dialog.stopTitle"
                : "vehicles.engine.dialog.resumeTitle",
              { name: vehicle.name },
            )}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {stop ? (
            <InfoCallout tone="warning" icon={OctagonX}>
              {t("vehicles.engine.dialog.stopWarning")}
            </InfoCallout>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("vehicles.engine.dialog.resumeText")}
            </p>
          )}

          <p className="text-sm">
            <span className="text-muted-foreground">
              {t("vehicles.engine.dialog.now")}:{" "}
            </span>
            <span
              className={cn(
                "font-medium",
                status.attention && "text-amber-600",
              )}
            >
              {status.text}
            </span>
          </p>

          {gprsOpen ? (
            <div className={`${segmentTabsShell} sm:w-full`}>
              <Tabs
                value={channel}
                onValueChange={(v) => setChannel(v as VehicleEngineChannel)}
              >
                <TabsList className={cn(segmentTabsList, "flex-row")}>
                  <TabsTrigger value="gprs" className={segmentTabsTrigger}>
                    {t("vehicles.engine.dialog.gprsTab")}
                  </TabsTrigger>
                  <TabsTrigger value="sms" className={segmentTabsTrigger}>
                    {t("vehicles.engine.dialog.smsTab")}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          ) : (
            <InfoCallout tone="info">
              {check === "tooFast"
                ? t("vehicles.engine.dialog.tooFast", { speed: speedKmh })
                : t(`vehicles.engine.dialog.${check}`)}
            </InfoCallout>
          )}

          {useGprs && check === "moving" ? (
            <label className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
              <Checkbox
                checked={confirmMoving}
                onCheckedChange={(v) => setConfirmMoving(v === true)}
                className="mt-0.5"
              />
              <span>
                {t("vehicles.engine.dialog.movingConfirm", {
                  speed: speedKmh,
                })}
              </span>
            </label>
          ) : null}

          {!useGprs ? (
            <div className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-4 text-sm">
              <p>
                {phone
                  ? t("vehicles.engine.dialog.smsTo", { phone })
                  : t("vehicles.engine.dialog.smsToNoPhone")}
              </p>
              <CommandLine value={sms} />
              <p className="text-xs text-muted-foreground">
                {t("vehicles.engine.dialog.smsPassword")}
              </p>
              {phone ? (
                // Telefonda SMS ilovasi buyruq bilan ochiladi.
                <a
                  href={`sms:${phone}?body=${encodeURIComponent(sms)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <MessageSquare className="size-3.5" />
                  {t("vehicles.engine.dialog.smsOpen")}
                </a>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t("vehicles.engine.dialog.smsAfter")}
              </p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="engine-reason">
              {stop
                ? t("vehicles.engine.dialog.reason")
                : t("vehicles.engine.dialog.note")}
            </Label>
            <Textarea
              id="engine-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder={
                stop ? t("vehicles.engine.dialog.reasonPlaceholder") : undefined
              }
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={command.isPending}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            variant={stop && useGprs ? "destructive" : "default"}
            disabled={!canSubmit}
            onClick={submit}
          >
            {command.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : useGprs ? (
              stop ? (
                <OctagonX className="size-4" />
              ) : (
                <KeyRound className="size-4" />
              )
            ) : (
              <MessageSquare className="size-4" />
            )}
            {!useGprs
              ? t("vehicles.engine.dialog.smsDone")
              : stop
                ? t("vehicles.engine.dialog.confirmStop")
                : t("vehicles.engine.dialog.confirmResume")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
