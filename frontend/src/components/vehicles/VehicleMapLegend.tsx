import { Car, ChevronDown, House, ListTree } from "lucide-react";
import {
  MAP_LEGEND_MARKS,
  MAP_LEGEND_ROUTE,
  MAP_LEGEND_VEHICLE,
  ROUTE_BAND_COLOR,
  type MapLegendKey,
} from "@/modules/driver-tracking";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { saveLegendOpen } from "./map-legend-store";

/** Belgining kichik nusxasi — xaritadagi bilan AYNAN bir xil shakl va rang. */
function Swatch({ k }: { k: MapLegendKey }) {
  if (
    k === "moving" ||
    k === "parked" ||
    k === "attention" ||
    k === "connecting"
  ) {
    return (
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full border-2 border-white text-white shadow-sm",
          k === "moving" && "bg-primary",
          k === "parked" && "bg-slate-500",
          k === "attention" && "bg-amber-500",
          k === "connecting" && "bg-sky-500",
        )}
      >
        <Car className="size-3" />
      </span>
    );
  }
  if (k === "route" || k === "routeSlow" || k === "routeFast") {
    const band = k === "route" ? "normal" : k === "routeSlow" ? "slow" : "fast";
    return (
      <span
        className="h-[7px] w-5 rounded-full border-2 border-white shadow-sm"
        style={{ backgroundColor: ROUTE_BAND_COLOR[band] }}
      />
    );
  }
  if (k === "start" || k === "end") {
    return (
      <span
        className={cn(
          "flex size-[18px] items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white shadow-sm",
          k === "start" ? "bg-emerald-500" : "bg-slate-800",
        )}
      >
        {k === "start" ? "A" : "B"}
      </span>
    );
  }
  if (k === "stop" || k === "stopEngine") {
    return (
      <span
        className={cn(
          "flex size-[18px] items-center justify-center rounded-full border-2 bg-white text-[9px] font-bold",
          k === "stop"
            ? "border-slate-500 text-slate-600"
            : "border-amber-500 text-amber-600",
        )}
      >
        P
      </span>
    );
  }
  if (k === "event") {
    return (
      <span className="flex size-[18px] items-center justify-center rounded-full border-2 border-white bg-amber-500 text-[10px] font-bold text-white shadow-sm">
        !
      </span>
    );
  }
  if (k === "zone") {
    return (
      <span className="size-[18px] rounded-full border-2 border-dashed border-indigo-500 bg-indigo-500/10" />
    );
  }
  return (
    <span className="flex size-5 items-center justify-center rounded-md border border-white bg-rose-600 text-white shadow-sm">
      <House className="size-3" />
    </span>
  );
}

/**
 * Xarita belgilari izohi — DOIM to'liq ro'yxat (ma'lumotnoma, xaritaga qarab
 * o'zgarmaydi): odam belgining ma'nosini u birinchi marta chiqqanda emas,
 * oldindan bilsin. Mashinaning to'rt holati bitta qatorda — panel xaritani
 * yopib qo'ymasin. Yig'ib qo'yish mumkin, tanlov shu brauzerda eslab qolinadi.
 */
export function VehicleMapLegend({
  open,
  onOpenChange,
  raised,
  dispatch,
  orderLegend = "ops",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pastda o'ynatish paneli bor — izoh uning ustiga ko'tariladi. */
  raised?: boolean;
  /** Logistika xaritasi — haydovchi va buyurtma belgilari ham. */
  dispatch?: boolean;
  /** `driver` — olish/berish; `ops` — tayinlangan/navbatda. */
  orderLegend?: "ops" | "driver";
}) {
  const { t } = useTranslation();
  const toggle = () => {
    saveLegendOpen(!open);
    onOpenChange(!open);
  };

  return (
    <div
      className={cn(
        "absolute left-3 z-[500]",
        raised ? "bottom-24" : "bottom-9",
        "max-w-[calc(100%-5rem)] rounded-xl border border-border/60 bg-card/95 shadow-md backdrop-blur",
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold"
      >
        <ListTree className="size-3.5 text-muted-foreground" />
        {t("vehicles.mapLegend.title")}
        <ChevronDown
          className={cn(
            "ml-auto size-3.5 text-muted-foreground transition-transform",
            !open && "-rotate-90",
          )}
        />
      </button>
      {open ? (
        <ul className="space-y-1.5 border-t border-border/60 px-3 py-2">
          <li className="space-y-1 pb-0.5 text-xs">
            <span className="text-muted-foreground">
              {t("vehicles.mapLegend.vehicle")}
            </span>
            <span className="grid grid-cols-2 gap-x-3 gap-y-1">
              {MAP_LEGEND_VEHICLE.map((k) => (
                <span key={k} className="flex items-center gap-2">
                  <Swatch k={k} />
                  {t(`vehicles.mapLegend.${k}`)}
                </span>
              ))}
            </span>
          </li>
          <li className="space-y-1 pb-0.5 text-xs">
            <span className="text-muted-foreground">
              {t("vehicles.mapLegend.routeTitle")}
            </span>
            <span className="grid grid-cols-1 gap-y-1">
              {MAP_LEGEND_ROUTE.map((k) => (
                <span key={k} className="flex items-center gap-2">
                  <span className="flex w-5 shrink-0 justify-center">
                    <Swatch k={k} />
                  </span>
                  {t(`vehicles.mapLegend.${k}`)}
                </span>
              ))}
            </span>
          </li>
          {dispatch ? (
            <>
              {orderLegend === "ops" ? (
                <li className="flex items-center gap-2.5 text-xs">
                  <span className="flex w-5 shrink-0 justify-center">
                    <span className="flex size-[18px] items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[8px] font-bold text-white shadow-sm">
                      KK
                    </span>
                  </span>
                  {t("driverTracking.legendPerson")}
                </li>
              ) : null}
              {(
                orderLegend === "driver"
                  ? ([
                      ["#0ea5e9", "tasks.driver.mapLegendPickup"],
                      ["#14d34b", "tasks.driver.mapLegendDelivery"],
                    ] as const)
                  : ([
                      ["#0284c7", "driverTracking.legendAssigned"],
                      ["#f59e0b", "driverTracking.legendPool"],
                    ] as const)
              ).map(([color, key]) => (
                <li key={key} className="flex items-center gap-2.5 text-xs">
                  <span className="flex w-5 shrink-0 justify-center">
                    <span
                      className="rounded-[4px] border border-white px-1 text-[8px] font-bold leading-[14px] text-white shadow-sm"
                      style={{ backgroundColor: color }}
                    >
                      #
                    </span>
                  </span>
                  {t(key)}
                </li>
              ))}
            </>
          ) : null}
          {MAP_LEGEND_MARKS.map((k) => (
            <li key={k} className="flex items-center gap-2.5 text-xs">
              <span className="flex w-5 shrink-0 justify-center">
                <Swatch k={k} />
              </span>
              {t(`vehicles.mapLegend.${k}`)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
