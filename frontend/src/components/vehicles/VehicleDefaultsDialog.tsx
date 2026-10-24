import { useState } from "react";
import { Loader2, MoonStar } from "lucide-react";
import {
  useDriversLive,
  useUpdateVehicleDefaults,
  type Vehicle,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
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
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";

const NOBODY = "__none__";

/**
 * Doimiy haydovchi va «kechasi haydovchida qoladi» — mashinaning odatiy
 * egasi (kim HOZIR haydayotgani emas). Doimiy haydovchi o'z mashinasini
 * ertalab so'rovsiz oladi; boshqalar — so'rov bilan. «Kechasi qoladi» —
 * haydovchi mashinani uyiga olib ketadi va ertalab o'sha yerdan boshlaydi.
 */
export function VehicleDefaultsDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: live } = useDriversLive(true);
  const save = useUpdateVehicleDefaults();
  const [driverId, setDriverId] = useState(vehicle.defaultDriver?.id ?? NOBODY);
  const [overnight, setOvernight] = useState(Boolean(vehicle.keepsOvernight));
  const dirty =
    driverId !== (vehicle.defaultDriver?.id ?? NOBODY) ||
    overnight !== Boolean(vehicle.keepsOvernight);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("vehicles.defaults.dialogTitle", { vehicle: vehicle.name })}
          </DialogTitle>
          <DialogDescription>{t("vehicles.defaults.hint")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("vehicles.defaults.driverLabel")}</Label>
            <Select value={driverId} onValueChange={setDriverId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOBODY}>
                  {t("vehicles.defaults.none")}
                </SelectItem>
                {(live?.drivers ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t("vehicles.defaults.oneVehicleHint")}
            </p>
          </div>
          <label className="flex items-start gap-3 rounded-xl border border-border/60 p-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <MoonStar className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {t("vehicles.defaults.overnight")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t("vehicles.defaults.overnightHint")}
              </span>
            </span>
            <Switch
              checked={overnight}
              onCheckedChange={setOvernight}
              aria-label={t("vehicles.defaults.overnight")}
              className="mt-1"
            />
          </label>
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
          <Button
            type="button"
            disabled={!dirty || save.isPending}
            onClick={() =>
              save.mutate(
                {
                  id: vehicle.id,
                  defaultDriverId: driverId === NOBODY ? null : driverId,
                  keepsOvernight: overnight,
                },
                { onSuccess: onClose },
              )
            }
          >
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            {t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
