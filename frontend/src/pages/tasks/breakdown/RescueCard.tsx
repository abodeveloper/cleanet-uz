import { useState } from "react";
import { Loader2, MapPin, Navigation, PackageCheck, Phone, Truck } from "lucide-react";
import { useLabelGate } from "@/components/item-labels/useLabelGate";
import { PlateNumber } from "@/components/vehicles/PlateNumber";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useTranslation } from "@/i18n";
import { buildRouteLink } from "@/lib/geocode";
import { useNavigationApp } from "@/modules/companies";
import { useStartRescue, useTakeCargo, type IncomingCargo } from "@/modules/dispatch";
import { PhaseBadge } from "../../operations/logistics/logistics-ui";
import { CargoText, Head } from "./BrokenVehicleView";

const B = "dispatch.breakdown";

/**
 * Hamkasbining buzilgan mashinasidan gilam olish: avval yo'l, keyin ro'yxat.
 * «Oldim» deyilgandan keyingina gilam shu haydovchining hisobida.
 */
export function RescueCard({ cargo: c }: { cargo: IncomingCargo }) {
  const { t } = useTranslation();
  const start = useStartRescue();
  const items = c.orders.reduce((n, o) => n + o.items, 0);
  if (c.started) return <TakeList cargo={c} />;
  const name = c.fromName.split(/\s+/)[0];
  return (
    <Card className="space-y-3.5 p-4">
      <Head
        icon={Truck}
        tone="amber"
        title={t(`${B}.rescueTitle`, { name: c.fromName })}
        hint={t(`${B}.rescueHint`, { orders: c.orders.length, count: items })}
      />
      <Where cargo={c} />
      <div className="space-y-2">
        <Button type="button" className="w-full" disabled={start.isPending} onClick={() => start.mutate(c.faultId)}>
          {start.isPending ? <Loader2 className="animate-spin" /> : <Navigation />}
          {t(`${B}.onMyWay`)}
        </Button>
        <Contacts cargo={c} name={name} />
      </div>
    </Card>
  );
}

function Where({ cargo: c }: { cargo: IncomingCargo }) {
  const { t } = useTranslation();
  if (!c.vehicleName && !c.leg) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
      <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {c.leg ? <span>{t(`${B}.kmAway`, { km: c.leg.km.toLocaleString("ru-RU") })}</span> : null}
      {c.vehicleName ? <span>{c.vehicleName}</span> : null}
      <PlateNumber value={c.plateNumber} />
    </p>
  );
}

function Contacts({ cargo: c, name }: { cargo: IncomingCargo; name: string }) {
  const { t } = useTranslation();
  const app = useNavigationApp();
  if (!c.point && !c.fromPhone) return null;
  return (
    <div className="flex gap-2">
      {c.point ? (
        <Button asChild variant="outline" className="flex-1">
          <a
            href={buildRouteLink(c.point.lat, c.point.lng, app)}
            target="_blank"
            rel="noreferrer"
          >
            <MapPin />
            {t(`${B}.map`)}
          </a>
        </Button>
      ) : null}
      {c.fromPhone ? (
        <Button asChild variant="outline" className="flex-1">
          <a href={`tel:${c.fromPhone}`} aria-label={t(`${B}.callName`, { name })}>
            <Phone />
            {t(`${B}.call`)}
          </a>
        </Button>
      ) : null}
    </div>
  );
}

function TakeList({ cargo: c }: { cargo: IncomingCargo }) {
  const { t } = useTranslation();
  const take = useTakeCargo();
  const gate = useLabelGate();
  const [skipped, setSkipped] = useState<string[]>([]);
  const chosen = c.orders.filter((o) => !skipped.includes(o.orderId));
  const items = chosen.reduce((n, o) => n + o.items, 0);

  const submit = () => {
    const send = () => take.mutate({ faultId: c.faultId, orderIds: chosen.map((o) => o.orderId) });
    // Yorliqli korxonada har buyurtma ketma-ket skanerlanadi, oxirida bitta «Oldim».
    const next = (i: number): void => {
      const o = chosen[i];
      if (!o) return send();
      if (!o.scan) return next(i + 1);
      void gate.guard({ orderId: o.orderId, step: "handoff" }, () => next(i + 1));
    };
    next(0);
  };

  return (
    <Card className="overflow-hidden">
      <div className="space-y-3.5 p-4">
        <Head
          icon={Truck}
          tone="amber"
          title={t(`${B}.takeTitle`, { name: c.fromName })}
          hint={t(`${B}.takeHint`)}
        />
        <Where cargo={c} />
        <Contacts cargo={c} name={c.fromName.split(/\s+/)[0]} />
      </div>
      <ul className="divide-y divide-divider border-y border-divider">
        {c.orders.map((o) => (
          <li key={`${o.leg}:${o.orderId}`}>
            <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
              <Checkbox
                checked={!skipped.includes(o.orderId)}
                onCheckedChange={(on) =>
                  setSkipped((v) => (on ? v.filter((id) => id !== o.orderId) : [...v, o.orderId]))
                }
              />
              <CargoText order={o} />
              <PhaseBadge phase={o.leg} />
            </label>
          </li>
        ))}
      </ul>
      <div className="p-4">
        <Button type="button" className="w-full" disabled={!chosen.length || take.isPending} onClick={submit}>
          {take.isPending ? <Loader2 className="animate-spin" /> : <PackageCheck />}
          {t(chosen.length ? `${B}.take` : `${B}.takeNone`, { count: items })}
        </Button>
      </div>
      {gate.gate}
    </Card>
  );
}
