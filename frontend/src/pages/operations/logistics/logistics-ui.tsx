import type { DeskTone } from "@/modules/operations";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/common";
import { useTranslation } from "@/i18n";
import { PHASE_TONE } from "./logistics-hooks";

/**
 * Qatordagi YAGONA rangli belgi — holat nuqtasi. Qolgan hamma narsa
 * kulrang matn: rang-barang qator «qorishib ketgan» deb rad etilgan.
 */
const DOT: Record<DeskTone, string> = {
  bad: "bg-red-500",
  warn: "bg-amber-500",
  road: "bg-sky-500",
  busy: "bg-foreground/40",
  idle: "bg-emerald-500",
  off: "bg-muted-foreground/30",
};

export function ToneDot({ tone, className }: { tone: DeskTone; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", DOT[tone], className)} />;
}

export function DriverAvatar({
  name,
  avatarUrl,
  muted,
  size = "md",
}: {
  name: string;
  avatarUrl?: string | null;
  muted?: boolean;
  size?: "md" | "lg";
}) {
  return (
    <UserAvatar
      avatarUrl={avatarUrl}
      fullName={name}
      className={cn("shrink-0", size === "lg" ? "size-12" : "size-9", muted && "opacity-60")}
      fallbackClassName={cn(
        "text-xs font-semibold",
        muted ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
      )}
    />
  );
}

/**
 * Ish turi — HOLAT, shuning uchun belgi (kulrang matn emas). Ikki xil
 * yumshoq rang ro'yxatni bir qarashda ajratadi; qizil (kechikdi) va sariq
 * (ogohlantirish) bilan to'qnashmaydi.
 */

export function PhaseBadge({ phase }: { phase: "pickup" | "delivery" }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        PHASE_TONE[phase],
      )}
    >
      {phase === "pickup"
        ? t("operations.logistics.phasePickup")
        : t("operations.logistics.phaseDelivery")}
    </span>
  );
}
