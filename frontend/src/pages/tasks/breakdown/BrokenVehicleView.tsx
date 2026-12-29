import { useState } from "react";
import {
  Car,
  Check,
  Clock3,
  Package,
  PackageCheck,
  Phone,
  Truck,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VehiclePickDialog } from "@/components/vehicles/VehiclePickDialog";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { formatTimeOf } from "@/modules/attendance";
import { useFixedByDriver, type CargoOrder, type MyFault } from "@/modules/dispatch";
import { useMyVehicle } from "@/modules/driver-tracking";
import { PhaseBadge } from "../../operations/logistics/logistics-ui";
import { DriverDutyRow } from "../DriverDutyRow";

const B = "dispatch.breakdown";

/**
 * Mashinasi buzilgan haydovchining butun ekrani: nima bo'lyapti, kim kelyapti,
 * nima hali uning hisobida. Reys ko'rsatilmaydi — u baribir yura olmaydi.
 */
export function BrokenVehicleView({ fault: f }: { fault: MyFault }) {
  const { t } = useTranslation();
  const vehicle = useMyVehicle(true).data;
  const fixed = useFixedByDriver();
  const [picking, setPicking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const waiting = f.kind === "unsafe" && !f.decision;
  const alone = f.cargo.filter((c) => !c.rescued);
  const done = !f.cargo.length && !f.ahead;
  const hasFleet = (vehicle?.vehicles.length ?? 0) > 0;

  return (
    <div className="space-y-4">
      {f.rescuers.map((r) => (
        <Card key={r.driverId} className="space-y-3.5 p-4">
          <Head
            icon={UserCheck}
            tone="green"
            title={t(r.started ? `${B}.coming` : `${B}.willCome`, { name: r.name })}
            hint={
              r.leg
                ? t(r.started ? `${B}.comingAt` : `${B}.kmAway`, {
                    km: r.leg.km.toLocaleString("ru-RU"),
                    time: formatTimeOf(new Date(Date.now() + r.leg.minutes * 60_000).toISOString()),
                  })
                : t(`${B}.waitHere`)
            }
          />
          {r.phone ? (
            <Button asChild className="w-full">
              <a href={`tel:${r.phone}`}>
                <Phone />
                {t(`${B}.callName`, { name: r.name.split(/\s+/)[0] })}
              </a>
            </Button>
          ) : null}
        </Card>
      ))}

      <Card className="space-y-3.5 p-4">
        <Head
          icon={waiting ? Clock3 : Truck}
          tone={waiting ? "amber" : "red"}
          title={t(waiting ? `${B}.waitingAnswer` : `${B}.broken`)}
          hint={t(waiting ? `${B}.waitingAnswerHint` : `${B}.toldAt`, { time: formatTimeOf(f.reportedAt) })}
        />
        {f.note ? <p className="text-sm">«{f.note}»</p> : null}
        <div className="space-y-2">
          {f.officePhone && !f.rescuers.length && !done ? (
            <Button asChild className="w-full">
              <a href={`tel:${f.officePhone}`}>
                <Phone />
                {t(`${B}.callOffice`)}
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            variant={done ? "default" : "outline"}
            className="w-full"
            onClick={() => setConfirm(true)}
          >
            <Check />
            {t(`${B}.fixed`)}
          </Button>
          <Button type="button" variant="outline" className="w-full" onClick={() => setPicking(true)}>
            <Car />
            {t(`${B}.otherCar`)}
          </Button>
        </div>
      </Card>

      {f.taken ? (
        <Card className="p-4">
          <Head
            icon={PackageCheck}
            tone="green"
            title={t(`${B}.takenBy`, { name: f.taken.name, count: f.taken.count })}
            hint={f.taken.at ? t(`${B}.takenAt`, { time: formatTimeOf(f.taken.at) }) : ""}
          />
        </Card>
      ) : null}

      {f.cargo.length ? (
        <Card className="overflow-hidden">
          <div className="p-4">
            <Head
              icon={Package}
              tone="none"
              title={t(`${B}.inYourVan`, { count: f.cargo.length })}
              hint={t(alone.length ? `${B}.inYourVanHint` : `${B}.untilTaken`)}
            />
          </div>
          <ul className="divide-y divide-divider border-t border-divider">
            {f.cargo.map((c) => (
              <CargoLine key={`${c.leg}:${c.orderId}`} order={c} />
            ))}
          </ul>
        </Card>
      ) : null}
      {f.ahead ? (
        <Card className="p-4">
          <p className="text-[15px] font-semibold">{t(`${B}.ahead`, { count: f.ahead })}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t(f.deskClosed ? `${B}.aheadMoved` : `${B}.aheadHint`)}
          </p>
        </Card>
      ) : null}
      {done || f.deskClosed ? (
        <Card className="overflow-hidden p-0">
          <DriverDutyRow />
        </Card>
      ) : null}

      {vehicle ? (
        <VehiclePickDialog
          open={picking}
          onOpenChange={setPicking}
          state={vehicle}
          dismissLabel={t("common.actions.cancel")}
          title={t(hasFleet ? `${B}.pickTitle` : `${B}.otherCar`)}
          notice={
            f.cargo.length
              ? t(`${B}.pickNotice`, { orders: f.cargo.map((c) => `№ ${c.orderNumber}`).join(", ") })
              : null
          }
        />
      ) : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t(`${B}.fixedTitle`)}
        description={t(f.rescuers.length ? `${B}.fixedRescue` : `${B}.fixedText`)}
        confirmVariant="default"
        confirmLabel={t(`${B}.fixed`)}
        isLoading={fixed.isPending}
        onConfirm={() => fixed.mutate(f.id, { onSuccess: () => setConfirm(false) })}
      />
    </div>
  );
}

const TONE = {
  green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  red: "bg-red-500/10 text-red-700 dark:text-red-300",
  amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  none: "bg-muted text-muted-foreground dark:bg-white/10",
};

export function Head({
  icon: Icon,
  tone,
  title,
  hint,
}: {
  icon: LucideIcon;
  tone: keyof typeof TONE;
  title: string;
  hint: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", TONE[tone])}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] font-semibold leading-snug">{title}</p>
        {hint ? <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

function CargoLine({ order: o }: { order: CargoOrder }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <CargoText order={o} />
      <PhaseBadge phase={o.leg} />
    </li>
  );
}

export function CargoText({ order: o }: { order: CargoOrder }) {
  const { t } = useTranslation();
  return (
    <span className="min-w-0 flex-1">
      <span className="block break-words text-sm font-semibold leading-snug">
        № {o.orderNumber}, {o.customerName}
      </span>
      <span className="block text-sm text-muted-foreground">{t(`${B}.items`, { count: o.items })}</span>
    </span>
  );
}
