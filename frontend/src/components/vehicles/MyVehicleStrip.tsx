import { useState } from "react";
import { ArrowLeftRight, Car, Loader2, LogOut } from "lucide-react";
import { useMyVehicle, useReleaseMyVehicle } from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/i18n";
import { VehiclePickDialog } from "./VehiclePickDialog";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Haydovchining «Mashinam» qatori (vazifalar sahifasi tepasida): bugun qaysi
 * mashinada, qachondan beri, «Almashtirish» va «Topshirish». Korxonada
 * mashina bo'lmasa chizilmaydi.
 */
export function MyVehicleStrip() {
  const { t } = useTranslation();
  const { data } = useMyVehicle(true);
  const release = useReleaseMyVehicle();
  const [picking, setPicking] = useState(false);
  if (!data || data.vehicles.length === 0) return null;
  const current = data.current;

  return (
    <>
      <Card className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Car className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          {current ? (
            <>
              <span className="block text-sm font-semibold">
                {t("vehicles.mine.current", { name: current.name })}
                {current.plateNumber ? (
                  <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                    {current.plateNumber}
                  </span>
                ) : null}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t("vehicles.driverSince", {
                  time: timeFmt.format(new Date(current.since)),
                })}
              </span>
            </>
          ) : (
            <span className="block text-sm text-muted-foreground">
              {t("vehicles.mine.none")}
            </span>
          )}
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPicking(true)}
          >
            <ArrowLeftRight className="size-3.5" />
            {current ? t("vehicles.changeDriver") : t("vehicles.mine.pick")}
          </Button>
          {current ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => release.mutate()}
              disabled={release.isPending}
            >
              {release.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <LogOut className="size-3.5" />
              )}
              {t("vehicles.mine.release")}
            </Button>
          ) : null}
        </div>
      </Card>
      <VehiclePickDialog
        open={picking}
        onOpenChange={setPicking}
        state={data}
        dismissLabel={t("common.actions.cancel")}
      />
    </>
  );
}
