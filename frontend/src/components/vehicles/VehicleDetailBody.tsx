import { useState } from "react";
import {
  BatteryLow,
  BatteryMedium,
  CalendarCheck,
  Car,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  Hash,
  Loader2,
  PlugZap,
  Radio,
  RectangleHorizontal,
  Smartphone,
  Wifi,
  WifiOff,
  type LucideIcon,
  MapPin,
} from "lucide-react";
import {
  deviceNeedsAttention,
  minutesSince,
  sinoTrackCommands,
  useVehicleTrackerSetup,
  vehiclePosition,
  type Vehicle,
  type VehicleDayHistory,
} from "@/modules/driver-tracking";
import { InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import { appToast } from "@/lib/app-toast";
import { cn } from "@/lib/utils";
import { useFormatDate, useTranslation } from "@/i18n";
import { VehicleAttentionCard } from "./VehicleAttentionCard";
import { VehicleDaySection } from "./VehicleDaySection";
import { VehicleDriverRow } from "./VehicleDriverSection";
import { VehicleEngineSection } from "./VehicleEngineSection";
import { VehicleSection } from "./VehicleSection";
import { VEHICLE_BG } from "./vehicle-marker";
import {
  agoText,
  splitPlaceName,
  usePlaceNames,
  vehicleStatus,
} from "@/modules/driver-tracking";
import { PlateNumber } from "./PlateNumber";
import { VehicleFaultCard } from "./VehicleFaultCard";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Mashina sahifasining o'ng ustuni (`VehicleDetailPage`) — ikki qism:
 * HOZIR (holat, muammo bo'lsa «nima qilish kerak», kim haydayapti, dvigatel)
 * va KUN TARIXI (kun tanlovi bilan). Ilgari kun tanlovi ustun o'rtasida
 * turar va qaysi blok kunga, qaysi biri hozirga tegishli ekani bilinmasdi.
 * Qurilma oxirida, faqat muammo bo'lsa ochiq. Tracker bor, signal yo'q —
 * ulash qadamlari; trackersiz — tinch izoh (diqqat EMAS).
 */
export function VehicleDetailBody({
  vehicle,
  now,
  history,
  historyLoading,
  day,
  today,
  onDayChange,
  canEdit,
  canAssign,
  canControlEngine,
  onAttachTracker,
  onEngineCommand,
  onPickTime,
}: {
  vehicle: Vehicle;
  now: number;
  /** Tanlangan kunning yo'li, hisobi va hodisalari. */
  history: VehicleDayHistory | undefined;
  historyLoading: boolean;
  /** Tanlangan kun (`YYYY-MM-DD`, Toshkent). */
  day: string;
  today: string;
  onDayChange: (day: string) => void;
  canEdit: boolean;
  /** Haydovchini almashtirish — mashinani ko'radigan hamma (operator ham). */
  canAssign: boolean;
  /** Dvigatelni bloklash / yoqish huquqi (`vehicle_engine_control`). */
  canControlEngine: boolean;
  onAttachTracker: () => void;
  onEngineCommand: (action: "stop" | "resume") => void;
  /** Xronologiya qatori bosilganda — o'ynatish o'sha paytga o'tadi. */
  onPickTime?: (at: string) => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute, formatDateTime } = useFormatDate();
  const status = vehicleStatus(t, vehicle, now);
  const last = vehicle.last;
  const tracker = vehicle.tracker;
  const connected = Boolean(tracker && last);
  const position = vehiclePosition(vehicle);
  // Qishloq / mahalla nomi — SinoTrack kabi «qayerda» so'z bilan.
  const placeName = usePlaceNames([position])(position);
  const place = splitPlaceName(placeName);
  // Qurilma — kamdan-kam kerak texnik ma'lumot: faqat muammo bo'lsa ochiq.
  const [deviceOpen, setDeviceOpen] = useState(() =>
    deviceNeedsAttention(vehicle, now),
  );

  return (
    <div className="space-y-5">
      {/* HOZIR — kun tanlovidan mustaqil: holat, muammo, kim haydayapti, dvigatel. */}
      <div className="space-y-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {t("vehicles.nowTitle")}
        </p>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-xl text-white",
              VEHICLE_BG[status.state],
            )}
          >
            <Car className="size-5" />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "text-lg font-semibold leading-snug",
                status.attention && "text-amber-600",
              )}
            >
              {status.state === "moving" ? status.text : status.short}
            </p>
            {position?.viaPhone ? (
              // Tracker jim — joy haydovchi telefonidan (zaxira), shuni ochiq aytamiz.
              <p className="text-xs text-muted-foreground">
                {t("vehicles.viaPhone", {
                  ago: agoText(t, minutesSince(position.recordedAt, now)),
                })}
              </p>
            ) : last ? (
              <p className="text-xs text-muted-foreground">
                {t("vehicles.lastSignal", {
                  time: timeFmt.format(new Date(last.recordedAt)),
                  ago: agoText(t, minutesSince(last.recordedAt, now)),
                })}
              </p>
            ) : null}
          </div>
        </div>

        {/* Qayerda — alohida qator: ko'cha, ostida mahalla va shahar. Holat
            yonida turganda uzun nom ikonka ostiga o'ralib ketardi. */}
        {place ? (
          <div className="flex items-center gap-3 rounded-xl border border-border/70 px-3 py-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <MapPin className="size-4" />
            </span>
            <span className="min-w-0">
              <span
                className="block truncate text-sm font-medium"
                title={placeName ?? undefined}
              >
                {place.primary}
              </span>
              {place.secondary ? (
                <span className="block truncate text-xs text-muted-foreground">
                  {place.secondary}
                </span>
              ) : null}
            </span>
          </div>
        ) : null}

        {/* Muammo bo'lsa — nima bo'ldi va nima qilish kerak (faktdan). */}
        {(vehicle.faults ?? []).map((f) => (
          <VehicleFaultCard key={f.id} fault={f} canEdit={canEdit} />
        ))}
        <VehicleAttentionCard vehicle={vehicle} now={now} />

        {/* Tracker bor, signal yo'q — ulash qadamlari; trackersiz — oddiy
            holat, tinch izoh (diqqat EMAS). */}
        {tracker && !last ? (
          <SetupSteps simPhone={tracker.simPhone} />
        ) : !tracker ? (
          <InfoCallout
            tone="info"
            icon={Radio}
            title={t("vehicles.noTracker.title")}
          >
            <span className="block">{t("vehicles.noTracker.text")}</span>
            {canEdit ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={onAttachTracker}
              >
                {t("vehicles.noTracker.add")}
              </Button>
            ) : null}
          </InfoCallout>
        ) : null}

        <VehicleDriverRow vehicle={vehicle} canAssign={canAssign} />

        {tracker ? (
          <VehicleEngineSection
            vehicle={vehicle}
            canControl={canControlEngine}
            onCommand={onEngineCommand}
          />
        ) : null}
      </div>

      {/* KUN TARIXI — kun tanlovi faqat shu bo'lim va xaritaga ta'sir qiladi. */}
      {connected && last ? (
        <VehicleDaySection
          day={day}
          today={today}
          onDayChange={onDayChange}
          history={history}
          loading={historyLoading}
          onPickTime={onPickTime}
        />
      ) : null}

      <VehicleSection
        icon={Cpu}
        title={t("vehicles.device")}
        action={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => setDeviceOpen((v) => !v)}
            aria-expanded={deviceOpen}
            aria-label={t("vehicles.device")}
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                deviceOpen && "rotate-180",
              )}
            />
          </Button>
        }
      >
        {deviceOpen ? (
          <dl className="space-y-2 text-sm">
            <DeviceRow icon={Hash} label={t("vehicles.trackerId")}>
              <span className={tracker ? "font-mono" : "text-muted-foreground"}>
                {tracker?.uniqueId ?? t("vehicles.noTracker.short")}
              </span>
            </DeviceRow>
            {tracker?.simPhone ? (
              <DeviceRow icon={Smartphone} label={t("vehicles.simPhone")}>
                <span className="font-mono">{tracker.simPhone}</span>
              </DeviceRow>
            ) : null}
            {tracker && (tracker.lastMessageAt || tracker.offlineSince) ? (
              <DeviceRow
                icon={tracker.offlineSince ? WifiOff : Wifi}
                label={t("vehicles.health.link")}
                warn={Boolean(tracker.offlineSince)}
              >
                {tracker.offlineSince
                  ? t("vehicles.health.offlineSince", {
                      time: formatDateTime(tracker.offlineSince),
                    })
                  : t("vehicles.health.online", {
                      time: formatDateTime(tracker.lastMessageAt!),
                    })}
              </DeviceRow>
            ) : null}
            {tracker?.batteryLevel != null ? (
              <DeviceRow
                icon={tracker.batteryLevel < 20 ? BatteryLow : BatteryMedium}
                label={t("vehicles.health.battery")}
                warn={tracker.batteryLevel < 20}
              >
                {Math.round(tracker.batteryLevel)}%
              </DeviceRow>
            ) : null}
            {tracker?.powerCutAt ? (
              // Quvvat uzilishi — kimdir trackerni o'chirgan bo'lishi mumkin; yashirilmaydi.
              <DeviceRow
                icon={PlugZap}
                label={t("vehicles.health.powerCut")}
                warn
              >
                {formatDateTime(tracker.powerCutAt)}
              </DeviceRow>
            ) : null}
            {tracker ? (
              <DeviceRow icon={CalendarCheck} label={t("vehicles.installedAt")}>
                {formatDateAbsolute(tracker.installedAt)}
              </DeviceRow>
            ) : null}
            <DeviceRow icon={RectangleHorizontal} label={t("vehicles.plate")}>
              {vehicle.plateNumber ? (
                <PlateNumber value={vehicle.plateNumber} />
              ) : (
                "—"
              )}
            </DeviceRow>
          </dl>
        ) : null}
      </VehicleSection>
    </div>
  );
}

/** Qurilma qatori: ikonka · nom … qiymat (ogohlantirish bo'lsa sariq). */
function DeviceRow({
  icon: Icon,
  label,
  warn,
  children,
}: {
  icon: LucideIcon;
  label: string;
  warn?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <Icon
        className={cn(
          "size-4 shrink-0",
          warn ? "text-amber-600" : "text-muted-foreground",
        )}
      />
      <dt className="flex-1 text-muted-foreground">{label}</dt>
      <dd className={cn("text-right", warn && "text-amber-600")}>{children}</dd>
    </div>
  );
}

/** Trackerni ulash — signal kelguncha. Panel 10 s da yangilanadi, signal kelsa o'zi yo'qoladi. */
/**
 * Trackerni ulash — tracker ID kiritilgan, signal hali yo'q. Panel 10 s da
 * yangilanadi, signal kelsa karta o'zi yo'qoladi.
 */
function SetupSteps({ simPhone }: { simPhone: string | null }) {
  const { t } = useTranslation();
  const { data: setup } = useVehicleTrackerSetup(true);
  if (setup && (!setup.configured || !setup.host)) {
    return (
      <InfoCallout tone="warning">{t("vehicles.serverNotReady")}</InfoCallout>
    );
  }
  const cmd = setup?.host ? sinoTrackCommands(setup.host, setup.port) : null;
  return (
    <div className="space-y-4 rounded-xl border border-border/70 bg-muted/30 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Radio className="size-4 text-primary" />
        {t("vehicles.setup.title")}
      </p>
      <ol className="space-y-3.5 text-sm">
        <Step n={1} done>
          {t("vehicles.setup.idDone")}
        </Step>
        <Step n={2}>{t("vehicles.setup.sim")}</Step>
        <Step n={3}>
          <span className="block">
            {simPhone
              ? t("vehicles.setup.smsTo", { phone: simPhone })
              : t("vehicles.setup.sms")}
          </span>
          {cmd ? <CommandLine value={cmd.server} /> : null}
          {cmd ? (
            <span className="block text-xs text-muted-foreground">
              {t("vehicles.setup.noSignal")}{" "}
              <code className="font-mono">{cmd.apn}</code>
            </span>
          ) : null}
        </Step>
        <Step n={4}>
          <span className="inline-flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
            {t("vehicles.setup.wait")}
          </span>
        </Step>
      </ol>
      {setup?.host ? (
        <p className="text-xs text-muted-foreground">
          {t("vehicles.setup.otherModel", {
            host: setup.host,
            port: setup.port,
          })}
        </p>
      ) : null}
    </div>
  );
}

function Step({
  n,
  done,
  children,
}: {
  n: number;
  done?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
          done
            ? "bg-primary text-primary-foreground"
            : "bg-foreground/10 text-foreground",
        )}
      >
        {done ? <Check className="size-3.5" /> : n}
      </span>
      <span className="min-w-0 flex-1 space-y-2 pt-0.5">{children}</span>
    </li>
  );
}

/** SMS buyrug'i — to'liq ko'rinadi, bosilsa nusxalanadi (dvigatel oynasi ham ishlatadi). */
export function CommandLine({ value }: { value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t("vehicles.copyFailed"));
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="block w-full rounded-lg border border-border/70 bg-card px-3 py-2 text-left transition-colors hover:bg-muted/50"
    >
      {/* Buyruq TO'LIQ ko'rinsin — kesilgan IP bilan SMS yuborib bo'lmaydi. */}
      <code className="block break-all font-mono text-sm font-semibold">
        {value}
      </code>
      <span className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
        {copied ? (
          <Check className="size-3.5" />
        ) : (
          <Copy className="size-3.5" />
        )}
        {copied ? t("vehicles.copied") : t("common.actions.copy")}
      </span>
    </button>
  );
}
