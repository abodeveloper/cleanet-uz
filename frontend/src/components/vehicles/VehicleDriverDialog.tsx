import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  useAssignVehicleDriver,
  useDriversLive,
  type Vehicle,
} from "@/modules/driver-tracking";
import { InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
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
import { useTranslation } from "@/i18n";

const NOBODY = "__none__";

/**
 * Haydovchini almashtirish — jadval menyusi ham, mashina sahifasi ham shu
 * BITTA oynani ochadi. Jurnalga yoziladi: oldingi haydovchining navbati shu
 * daqiqada yopiladi (`assignDriver`), o'chirilmaydi.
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
  const { data: live } = useDriversLive(true);
  const assign = useAssignVehicleDriver();
  const unchanged = choice === (vehicle.driver?.id ?? NOBODY);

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
        <DialogBody className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("vehicles.driverNow")}</Label>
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
          <InfoCallout tone="info">{t("vehicles.assignHint")}</InfoCallout>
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
            disabled={unchanged || assign.isPending}
            onClick={() =>
              assign.mutate(
                { id: vehicle.id, driverId: choice === NOBODY ? null : choice },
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
