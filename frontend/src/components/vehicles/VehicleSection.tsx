import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Mashina sahifasi o'ng ustunidagi bo'lim: ikonkali sarlavha va ixtiyoriy
 * amal o'ngda. Hamma bo'lim (xronologiya, haydovchi, dvigatel, qurilma)
 * shu BITTA shaklda — ko'z bo'limlarni ikonkadan ajratadi.
 * `bare` — ajratuvchi chiziqsiz (bo'lim ichidagi kichik sarlavha).
 */
export function VehicleSection({
  icon: Icon,
  title,
  action,
  bare,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  action?: React.ReactNode;
  bare?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "space-y-3",
        !bare && "border-t border-border/60 pt-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-3.5" />
          </span>
          {title}
        </p>
        {action}
      </div>
      {children}
    </section>
  );
}
