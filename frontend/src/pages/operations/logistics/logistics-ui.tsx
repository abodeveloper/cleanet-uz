import type { DeskTone } from "@/modules/operations";
import { cn } from "@/lib/utils";
import { initials } from "./logistics-hooks";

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

export function DriverAvatar({ name, muted }: { name: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        muted ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
      )}
    >
      {initials(name)}
    </span>
  );
}

