import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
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

/**
 * Muammo kartasi — «Berilmagan» va haydovchi panelidagi buyurtma kartalari
 * bilan BIR uslub: chapda turi belgisi (qizil — jiddiy, sariq — ogohlantirish),
 * sarlavha va izoh, pastda chiziq ostida amallar.
 */
export function AttentionTile({
  icon: Icon,
  tone,
  title,
  detail,
  children,
}: {
  icon: LucideIcon;
  tone: "bad" | "warn";
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <li className="rounded-xl border border-border bg-card p-3 transition-shadow hover:shadow-sm">
      <div className="flex gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            tone === "bad"
              ? "bg-red-500/10 text-red-600 dark:text-red-400"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-300",
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
        {children}
      </div>
    </li>
  );
}
