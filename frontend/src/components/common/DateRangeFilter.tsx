import { useState } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import {
  formatDateRangeBounds,
  formatShortYmd,
  resolveDateRangeBounds,
} from "@/lib/resolve-date-range";
import { useInListToolbar } from "./list-toolbar-context";

export interface DateRangeValue {
  period: string;
  dateFrom: string;
  dateTo: string;
}

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  /** Bo'sh holatda tugmada "Barchasi" chiqadi; label faqat tooltip uchun (masalan: "Yaratilgan sana"). */
  label?: string;
  /** 'muted' — ListToolbar (Card) ichida; 'solid' — sahifa foni ustida (oq/card). */
  variant?: "muted" | "solid";
}

const PRESETS = [
  "today",
  "yesterday",
  "last7",
  "last30",
  "thisWeek",
  "lastWeek",
  "thisMonth",
  "lastMonth",
  "thisYear",
] as const;

export function DateRangeFilter({
  value,
  onChange,
  label: fieldLabel,
  variant = "muted",
}: DateRangeFilterProps) {
  const { t } = useTranslation();
  const inListToolbar = useInListToolbar();
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(value.period === "custom");
  const [from, setFrom] = useState(value.dateFrom);
  const [to, setTo] = useState(value.dateTo);

  const bounds = resolveDateRangeBounds(value);
  const rangeText = bounds ? formatDateRangeBounds(bounds) : null;

  const label = (() => {
    if (!value.period) return t("common.dateFilter.all");
    if (value.period === "custom" && rangeText) return rangeText;
    return t(`common.dateFilter.${value.period}`);
  })();

  const selectPreset = (period: string) => {
    onChange({ period, dateFrom: "", dateTo: "" });
    setCustomOpen(false);
    setOpen(false);
  };

  const clear = () => {
    onChange({ period: "", dateFrom: "", dateTo: "" });
    setFrom("");
    setTo("");
    setCustomOpen(false);
    setOpen(false);
  };

  const applyCustom = () => {
    if (!from || !to || from > to) return;
    onChange({ period: "custom", dateFrom: from, dateTo: to });
    setOpen(false);
  };

  const isActive = Boolean(value.period);
  const isSolid = variant === "solid";
  const matchSelect = inListToolbar && !isSolid;
  const showRangeHint = isActive && value.period !== "custom" && !!rangeText;
  const toolbarStackedLabel =
    matchSelect &&
    isActive &&
    bounds &&
    (value.period === "custom" || rangeText);

  const triggerLabel = (() => {
    if (toolbarStackedLabel && bounds) {
      if (value.period === "custom") {
        return (
          <span className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5 leading-none">
            <span className="max-w-full truncate text-[10px] tabular-nums text-foreground">
              {formatShortYmd(bounds.from)}
            </span>
            <span className="max-w-full truncate text-[10px] tabular-nums text-muted-foreground">
              {formatShortYmd(bounds.to)}
            </span>
          </span>
        );
      }
      return (
        <span className="flex min-w-0 flex-1 flex-col items-start justify-center gap-0.5 leading-none">
          <span className="max-w-full truncate text-[10px] font-medium text-foreground/90">
            {label}
          </span>
          <span className="max-w-full truncate text-[10px] tabular-nums text-muted-foreground">
            {rangeText}
          </span>
        </span>
      );
    }

    if (showRangeHint) {
      return (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={cn(
              "min-w-0 truncate rounded-md px-1.5 py-0.5 text-xs font-medium",
              isSolid
                ? "bg-muted/80 text-foreground"
                : "bg-background/60 text-foreground",
            )}
          >
            {label}
          </span>
          <span className="h-3.5 w-px shrink-0 bg-border" aria-hidden />
          <span className="shrink-0 tabular-nums text-sm font-medium tracking-tight text-foreground">
            {rangeText}
          </span>
        </span>
      );
    }

    return (
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-left text-sm",
          isSolid && "font-medium",
        )}
      >
        {label}
      </span>
    );
  })();

  return (
    <div
      className={cn(
        "w-full min-w-0",
        matchSelect ? "min-w-[140px] sm:w-[180px]" : "sm:w-auto",
      )}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={isSolid ? "outline" : "ghost"}
            className={cn(
              "w-full gap-2 font-normal transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring/40",
              matchSelect
                ? cn(
                    "min-h-11 justify-between rounded-md border border-transparent bg-muted/80 px-3 py-1.5 text-sm shadow-none",
                    "hover:bg-muted/80 hover:text-foreground",
                    "focus:bg-muted/80 focus:text-foreground focus-visible:bg-muted/80",
                    "data-[state=open]:bg-muted/80",
                    "dark:border-white/12 dark:bg-muted dark:hover:bg-muted dark:focus:bg-muted dark:focus-visible:bg-muted",
                    toolbarStackedLabel ? "h-auto" : "h-11",
                  )
                : cn(
                    "h-10 justify-start",
                    isSolid
                      ? "px-2.5 sm:w-auto"
                      : cn(
                          "rounded-md border border-transparent bg-muted/80 px-3 text-sm hover:bg-muted focus:bg-card",
                          "dark:border-white/12 dark:bg-muted",
                          "sm:w-auto",
                        ),
                  ),
              !isActive && !matchSelect && "text-muted-foreground",
              matchSelect && isActive && "text-foreground",
            )}
            title={
              showRangeHint
                ? `${label}: ${rangeText}`
                : (rangeText ?? fieldLabel ?? label)
            }
          >
            {isSolid ? (
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <CalendarDays className="size-3.5" strokeWidth={2} />
              </span>
            ) : (
              <CalendarDays
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={2}
              />
            )}
            {triggerLabel}
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground/80 transition-transform duration-200",
                matchSelect && "size-4 opacity-50",
                open && "rotate-180",
              )}
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={6}
          className="w-[min(calc(100vw-2rem),15rem)] p-1 sm:w-52"
        >
          <button
            type="button"
            onClick={clear}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm hover:bg-accent"
          >
            {t("common.dateFilter.all")}
            {!isActive && <Check className="size-3.5 text-primary" />}
          </button>
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => selectPreset(preset)}
              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm hover:bg-accent"
            >
              {t(`common.dateFilter.${preset}`)}
              {value.period === preset && (
                <Check className="size-3.5 text-primary" />
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCustomOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm hover:bg-accent"
          >
            {t("common.dateFilter.custom")}
            {value.period === "custom" && (
              <Check className="size-3.5 text-primary" />
            )}
          </button>

          {customOpen && (
            <div className="mt-1 space-y-2 border-t border-border/70 px-2.5 pt-2">
              <label className="block text-xs text-muted-foreground">
                {t("common.dateFilter.from")}
                <Input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => setFrom(e.target.value)}
                  className="mt-1 h-9"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                {t("common.dateFilter.to")}
                <Input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(e) => setTo(e.target.value)}
                  className="mt-1 h-9"
                />
              </label>
              <Button
                type="button"
                size="sm"
                className="w-full"
                disabled={!from || !to || from > to}
                onClick={applyCustom}
              >
                {t("common.dateFilter.apply")}
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
