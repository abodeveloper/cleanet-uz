import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Building2, Eye, MapPin } from "lucide-react";
import type { SummaryTone } from "@/pages/finance/FinanceSummaryCard";
import { Badge } from "@/components/ui/badge";
import { formatPhoneOrDash, normalizePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import {
  FIELD_ICONS,
  FIELD_MODE_TONE,
  ROLE_ICONS,
  ROLE_TONES,
  profileToneClasses,
} from "./tone";

export function PhoneLink({ value }: { value: string | null | undefined }) {
  const formatted = formatPhoneOrDash(value);
  if (formatted === "—") {
    return <span className="text-muted-foreground">—</span>;
  }
  const tel = normalizePhone(value ?? "");

  return (
    <a
      href={tel ? `tel:${tel}` : undefined}
      className="font-medium transition-colors hover:text-primary"
    >
      {formatted}
    </a>
  );
}

export function ProfileField({
  icon: Icon,
  label,
  tone = "default",
  children,
}: {
  icon: LucideIcon;
  label: string;
  tone?: SummaryTone;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <div
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md",
          profileToneClasses[tone],
        )}
      >
        <Icon className="size-3" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm leading-snug">{children}</div>
      </div>
    </div>
  );
}

export function OverviewSection({
  icon: Icon,
  eyebrow,
  title,
  description,
  children,
  action,
  tone = "blue",
}: {
  icon: LucideIcon;
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
  /** Bo'lim sarlavhasidagi amal (masalan «Tahrirlash»). */
  action?: ReactNode;
  tone?: SummaryTone;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border/50 bg-card shadow-(--shadow-card)">
      <div className="border-b border-border/40 px-4 py-3.5 sm:px-5">
        <div className="flex items-start gap-2">
          <div
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-md",
              profileToneClasses[tone],
            )}
          >
            <Icon className="size-3" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground/80">
                {eyebrow}
              </p>
            ) : null}
            <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
            {description ? (
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="ml-auto shrink-0">{action}</div> : null}
        </div>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function OverviewStatTile({
  icon: Icon,
  label,
  value,
  sub,
  tone = "blue",
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  sub?: string;
  tone?: SummaryTone;
}) {
  return (
    <div className="rounded-xl border border-border/45 bg-card/80 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground">
            {label}
          </p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums tracking-tight">
            {value}
          </p>
          {sub ? (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/90">
              {sub}
            </p>
          ) : null}
        </div>
        <div
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md",
            profileToneClasses[tone],
          )}
        >
          <Icon className="size-3" strokeWidth={1.75} />
        </div>
      </div>
    </div>
  );
}

export function SettingTile({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  tone?: SummaryTone;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-border/35 bg-muted/10 px-3 py-2.5">
      <div
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md",
          profileToneClasses[tone],
        )}
      >
        <Icon className="size-3" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] leading-snug text-muted-foreground">
          {label}
        </p>
        <div className="mt-0.5 truncate text-sm font-medium">{value}</div>
      </div>
    </div>
  );
}

export function FieldModeTile({
  fieldCode,
  label,
  modeLabel,
  mode,
}: {
  fieldCode: string;
  label: string;
  modeLabel: string;
  mode: string;
}) {
  const Icon = FIELD_ICONS[fieldCode] ?? MapPin;
  const tone = FIELD_MODE_TONE[mode] ?? "default";

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-border/35 bg-background/60 px-3 py-2.5">
      <div
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-md",
          profileToneClasses[tone],
        )}
      >
        <Icon className="size-3" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug">{label}</p>
        <Badge
          variant="muted"
          className="mt-1 h-5 px-1.5 text-[10px] font-normal"
        >
          {modeLabel}
        </Badge>
      </div>
    </div>
  );
}

export function RoleChip({
  role,
  label,
  hint,
  count,
}: {
  role: string;
  label: string;
  hint?: string;
  count?: number;
}) {
  const Icon = ROLE_ICONS[role] ?? Building2;
  const tone = ROLE_TONES[role] ?? "violet";

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border/35 bg-muted/10 px-2.5 py-2">
      <div
        className={cn(
          "flex size-6 items-center justify-center rounded-md",
          profileToneClasses[tone],
        )}
      >
        <Icon className="size-3" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium leading-tight">{label}</p>
        {hint ? (
          <p className="text-[11px] text-muted-foreground">{hint}</p>
        ) : null}
        {count != null ? (
          <p className="text-[11px] tabular-nums text-muted-foreground">
            {count}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function IntegrationCard({
  icon: Icon,
  title,
  subtitle,
  enabled,
  statusLabel,
  statusTone = "off",
  detail,
  tone = "teal",
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  enabled: boolean;
  statusLabel: string;
  statusTone?: "ok" | "warn" | "off";
  detail?: string | null;
  tone?: SummaryTone;
}) {
  const dotClass =
    statusTone === "ok"
      ? "bg-emerald-500"
      : statusTone === "warn"
        ? "bg-amber-500"
        : "bg-muted-foreground/35";

  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-3",
        enabled
          ? "border-border/45 bg-muted/5"
          : "border-dashed border-border/35 bg-transparent",
      )}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md",
            profileToneClasses[tone],
          )}
        >
          <Icon className="size-3" strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-medium">{title}</p>
            <span className={cn("size-1.5 shrink-0 rounded-full", dotClass)} />
            <Badge
              variant="muted"
              className="h-5 px-1.5 text-[10px] font-normal"
            >
              {statusLabel}
            </Badge>
          </div>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
            {subtitle}
          </p>
          {detail ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground/90">
              {detail}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ReadOnlyBanner({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border/50 bg-muted/15 px-3.5 py-3">
      <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
        <Eye className="size-3" strokeWidth={1.75} />
      </div>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        {children}
      </p>
    </div>
  );
}

const ALERT_TONE: Record<
  "critical" | "warning" | "info",
  { shell: string; icon: string }
> = {
  critical: {
    shell:
      "border-red-200/80 bg-red-50/70 dark:border-red-900/40 dark:bg-red-950/20",
    icon: "bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400",
  },
  warning: {
    shell:
      "border-amber-200/80 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-950/20",
    icon: "bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400",
  },
  info: {
    shell:
      "border-sky-200/80 bg-sky-50/70 dark:border-sky-900/40 dark:bg-sky-950/20",
    icon: "bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400",
  },
};

export function OverviewAlertRow({
  severity,
  title,
  description,
  icon: Icon,
}: {
  severity: "critical" | "warning" | "info";
  title: string;
  description?: string;
  icon: LucideIcon;
}) {
  const tone = ALERT_TONE[severity];

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3",
        tone.shell,
      )}
    >
      <div
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md",
          tone.icon,
        )}
      >
        <Icon className="size-3.5" strokeWidth={1.75} />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium leading-snug">{title}</p>
        {description ? (
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}
