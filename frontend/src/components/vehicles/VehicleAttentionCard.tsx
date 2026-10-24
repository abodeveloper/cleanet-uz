import { useState } from "react";
import {
  BatteryLow,
  Check,
  Copy,
  Navigation,
  PlugZap,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import {
  vehicleAttention,
  type Vehicle,
  type VehicleAttention,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { appToast } from "@/lib/app-toast";
import { useFormatDate, useTranslation } from "@/i18n";

const ICON: Record<VehicleAttention["kind"], LucideIcon> = {
  powerCut: PlugZap,
  lostMoving: Navigation,
  lowBattery: BatteryLow,
  noSignal: WifiOff,
};

/**
 * «Nima qilish kerak» — muammo bo'lsa: nima bo'lgani (faktdan,
 * `vehicleAttention`) va 1–2 amal. Muammo yo'q — hech narsa chizilmaydi.
 * Bu AMAL bloki (ichida tugmalar), izoh emas — shuning uchun `InfoCallout`
 * emas.
 */
export function VehicleAttentionCard({
  vehicle,
  now,
}: {
  vehicle: Vehicle;
  now: number;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [copied, setCopied] = useState(false);
  const a = vehicleAttention(vehicle, now);
  if (!a) return null;
  const Icon = ICON[a.kind];
  const sim = vehicle.tracker?.simPhone ?? null;
  const text =
    a.kind === "powerCut"
      ? t("vehicles.attention.powerCut.text", { time: formatDateTime(a.at) })
      : a.kind === "lowBattery"
        ? t("vehicles.attention.lowBattery.text", { level: a.level })
        : t(`vehicles.attention.${a.kind}.text`);
  const copySim = async () => {
    try {
      await navigator.clipboard.writeText(sim!);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      appToast.error(t("vehicles.copyFailed"));
    }
  };
  // SIM faqat aloqa sababi bo'lishi mumkin bo'lganda kerak.
  const showSim =
    Boolean(sim) && (a.kind === "noSignal" || a.kind === "lowBattery");

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700/80 dark:text-amber-500/80">
            {t("vehicles.attention.title")}
          </p>
          <p className="text-sm font-semibold text-amber-800 dark:text-amber-400">
            {t(`vehicles.attention.${a.kind}.title`)}
          </p>
          <p className="text-xs text-muted-foreground">{text}</p>
        </div>
      </div>
      {/* Haydovchiga qo'ng'iroq — pastdagi haydovchi qatorida (takrorlanmaydi). */}
      {showSim ? (
        <Button type="button" size="sm" variant="outline" onClick={copySim}>
          {copied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {copied ? t("vehicles.copied") : t("vehicles.attention.copySim")}
        </Button>
      ) : null}
    </div>
  );
}
