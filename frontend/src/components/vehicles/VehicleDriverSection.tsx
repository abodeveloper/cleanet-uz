import { joinLabels } from "@/modules/text/join-text";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  MoonStar,
  Phone,
  Settings2,
  Star,
  UserPlus,
  UserRound,
} from "lucide-react";
import {
  shiftTrace,
  useVehicleRequests,
  type ShiftTraceLine,
  type Vehicle,
  type VehicleDayHistory,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { VehicleDefaultsDialog } from "./VehicleDefaultsDialog";
import { VehicleDriverDialog } from "./VehicleDriverDialog";
import { IncomingRequest } from "./MyVehicleStrip";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));
const km = (v: number) => `${String(v).replace(".", ",")} km`;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
      {initials(name)}
    </span>
  );
}

/**
 * HOZIR kim haydayapti — kun tanlovidan mustaqil («Hozir» blokida).
 * Tugma o'z ishini AYTADI: haydovchi yo'q — «Haydovchi belgilash», bor —
 * «Haydovchini almashtirish». Yolg'iz «Almashtirish» sarlavha menyusidagi
 * «Trackerni almashtirish» bilan yonma-yon nima almashishini aytmasdi.
 * Haydovchisiz holatda NEGA muhimligi yoziladi: km shu odamga yoziladi.
 */
export function VehicleDriverRow({
  vehicle,
  canAssign,
}: {
  vehicle: Vehicle;
  canAssign: boolean;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [defaults, setDefaults] = useState(false);
  const driver = vehicle.driver;
  // So'rovlar — faqat qaror bera oladiganlarga (rahbar tasdiqlaydi).
  const requests = useVehicleRequests(canAssign ? vehicle.id : null);
  const sourceText = driver?.source
    ? [
        t(`vehicles.assign.source.${driver.source}`),
        driver.source === "manager" ? driver.reason : null,
      ]
        .filter(Boolean)
        .join(": ")
    : null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3">
        {driver ? (
          <Avatar name={driver.fullName} />
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground">
            <UserRound className="size-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block truncate text-sm font-medium",
              !driver && "text-muted-foreground",
            )}
          >
            {driver ? driver.fullName : t("vehicles.driverNone")}
          </span>
          <span className="block text-xs text-muted-foreground">
            {driver
              ? joinLabels([
                  t("vehicles.driverSince", { time: hm(driver.since) }),
                  sourceText,
                ])
              : t("vehicles.driverNoneHint")}
          </span>
        </span>
        {driver ? (
          <Button type="button" variant="outline" size="icon" asChild>
            <a
              href={`tel:${driver.phone}`}
              aria-label={t("common.actions.call")}
            >
              <Phone className="size-4" />
            </a>
          </Button>
        ) : null}
      </div>
      {canAssign ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => setPicking(true)}
        >
          {driver ? (
            <ArrowLeftRight className="size-3.5" />
          ) : (
            <UserPlus className="size-3.5" />
          )}
          {t(
            driver
              ? "vehicles.driverAction.change"
              : "vehicles.driverAction.assign",
          )}
        </Button>
      ) : null}
      {/* Doimiy haydovchi — odatiy egasi; kim HOZIR haydayotgani yuqorida. */}
      <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
        <Star className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground">
            {t("vehicles.defaults.title")}:{" "}
          </span>
          <span className="font-medium">
            {vehicle.defaultDriver?.fullName ?? t("vehicles.defaults.none")}
          </span>
          {vehicle.keepsOvernight ? (
            <span className="ml-2 inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-1.5 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
              <MoonStar className="size-3" />
              {t("vehicles.defaults.overnightBadge")}
            </span>
          ) : null}
        </span>
        {canAssign ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2"
            onClick={() => setDefaults(true)}
          >
            <Settings2 className="size-3.5" />
            {t("vehicles.defaults.edit")}
          </Button>
        ) : null}
      </div>

      {requests.data && requests.data.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-primary/30">
          <p className="bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
            {t("vehicles.handover.pendingTitle")}
          </p>
          <div className="divide-y divide-border/60">
            {requests.data.map((r) => (
              <IncomingRequest key={r.id} request={r} asManager />
            ))}
          </div>
        </div>
      ) : null}

      {picking ? (
        <VehicleDriverDialog
          vehicle={vehicle}
          onClose={() => setPicking(false)}
        />
      ) : null}
      {defaults ? (
        <VehicleDefaultsDialog
          vehicle={vehicle}
          onClose={() => setDefaults(false)}
        />
      ) : null}
    </div>
  );
}

/**
 * Tanlangan kuni kim qachondan qachongacha haydagan va qancha yurgan
 * (jurnaldan). Hech kim belgilanmagan paytdagi yo'l ALOHIDA «Haydovchisiz»
 * qatori — nazorat signali (ruxsatsiz yurish bo'lishi mumkin), yashirilmaydi
 * va izohi bilan turadi: yolg'iz «belgilanmagan paytda» yozuvi tushunarsiz edi.
 */
export function VehicleShiftList({
  history,
}: {
  history: VehicleDayHistory | undefined;
}) {
  const { t } = useTranslation();
  const shifts = history?.drivers ?? [];
  const unassignedKm = history?.unassignedKm ?? 0;
  if (shifts.length === 0 && unassignedKm <= 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">
        {t("vehicles.todayDrivers")}
      </p>
      <ul className="divide-y divide-border/50 rounded-xl border border-border/60">
        {shifts.map((s) => (
          <li
            key={`${s.driverId}-${s.from}`}
            className="flex items-center gap-3 px-3 py-2.5"
          >
            <Avatar name={s.driverName} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {s.driverName}
              </span>
              <span className="block text-xs tabular-nums text-muted-foreground">
                {hm(s.from)} – {s.to ? hm(s.to) : t("vehicles.now")}
              </span>
              <ShiftTrace lines={shiftTrace(t, s)} />
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">
              {km(s.distanceKm)}
            </span>
          </li>
        ))}
        {unassignedKm > 0 ? (
          <li className="flex items-center gap-3 bg-amber-500/5 px-3 py-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
              <AlertTriangle className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-amber-700 dark:text-amber-500">
                {t("vehicles.shift.unassigned")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t("vehicles.shift.unassignedHint")}
              </span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-500">
              {km(unassignedKm)}
            </span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * Navbat izi — qanday olingan va qayerda topshirilgan. Shubhalisi sariq
 * nuqta bilan, qolgani so'nik: qator o'qilganda ko'z avval shubhaga tushsin.
 */
function ShiftTrace({ lines }: { lines: ShiftTraceLine[] }) {
  if (lines.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {lines.map((l) => (
        <span
          key={l.text}
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium",
            l.tone === "warn"
              ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
              : "bg-muted text-muted-foreground",
          )}
        >
          {l.tone === "warn" ? (
            <span className="size-1.5 rounded-full bg-amber-500" />
          ) : null}
          {l.text}
        </span>
      ))}
    </span>
  );
}
