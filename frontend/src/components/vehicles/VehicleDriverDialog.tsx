import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  useAssignVehicleDriver,
  useDriversLive,
  type Vehicle,
} from "@/modules/driver-tracking";
import { InfoCallout } from "@/components/common";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n";

const NOBODY = "__none__";
const REASON_MIN = 3;

/**
 * Rahbar / menejer haydovchini almashtiradi — jadval menyusi ham, mashina
 * sahifasi ham shu BITTA oynani ochadi. SABAB majburiy (jurnalga va ikkala
 * haydovchiga boradi); hozirgi haydovchida yo'ldagi buyurtma bo'lsa
 * ogohlantirish va alohida rozilik — gilam mashinada qolib ketmasin.
 * Server ikkalasini ham qayta tekshiradi.
 */
export function VehicleDriverDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState(vehicle.driver?.id ?? NOBODY);
  const [reason, setReason] = useState("");
  const [roadOk, setRoadOk] = useState(false);
  const { data: live } = useDriversLive(true);
  const assign = useAssignVehicleDriver();
  const unchanged = choice === (vehicle.driver?.id ?? NOBODY);
  const currentDriver = vehicle.driver
    ? live?.drivers.find((d) => d.id === vehicle.driver!.id)
    : null;
  const roadOrders = unchanged ? 0 : (currentDriver?.orders.length ?? 0);
  const reasonOk = reason.trim().length >= REASON_MIN;
  const canSave = !unchanged && reasonOk && (roadOrders === 0 || roadOk);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t(
              vehicle.driver
                ? "vehicles.driverAction.change"
                : "vehicles.driverAction.assign",
            )}{" "}
            — {vehicle.name}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("vehicles.assign.driverLabel")}</Label>
            <Select value={choice} onValueChange={setChoice}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOBODY}>{t("vehicles.nobody")}</SelectItem>
                {(live?.drivers ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="assign-reason">
              {t("vehicles.assign.reasonLabel")}
            </Label>
            <Textarea
              id="assign-reason"
              rows={2}
              maxLength={200}
              value={reason}
              placeholder={t("vehicles.assign.reasonPlaceholder")}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("vehicles.assign.notifyHint")}
            </p>
          </div>

          {roadOrders > 0 ? (
            <div className="space-y-2">
              <InfoCallout tone="warning">
                {t("vehicles.handover.roadWarnManager", { count: roadOrders })}
              </InfoCallout>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={roadOk}
                  onCheckedChange={(v) => setRoadOk(v === true)}
                />
                {t("vehicles.assign.roadConfirm")}
              </label>
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={assign.isPending}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!canSave || assign.isPending}
            onClick={() =>
              assign.mutate(
                {
                  id: vehicle.id,
                  driverId: choice === NOBODY ? null : choice,
                  reason: reason.trim(),
                  confirmRoadOrders: roadOrders > 0 && roadOk,
                },
                { onSuccess: onClose },
              )
            }
          >
            {assign.isPending && <Loader2 className="size-4 animate-spin" />}
            {t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
