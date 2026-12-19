import { useState } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RangeCalendar } from "@/components/ui/range-calendar";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import {
  businessTodayYmd,
  formatDateRangeBounds,
  formatShortYmd,
  resolveDateRangeBounds,
} from "@/lib/resolve-date-range";
import { embeddedFilterClass, useListToolbarMode } from "./list-toolbar-context";
import { ClearMark } from "./ClearMark";
import { AppliedFilter, FilterChoice, FilterSection, FilterSheet } from "./FilterSheet";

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

/** Filtr oynasida birinchi ko'rinadiganlar; qolgani «Boshqa oraliq» ostida. */
const COMMON_PRESETS: readonly string[] = ["today", "yesterday", "last7", "thisMonth"];

export function DateRangeFilter(props: DateRangeFilterProps) {
  const mode = useListToolbarMode();
  if (mode === "sheet") return <DateRangeSheetSection {...props} />;
  if (mode === "applied") return <AppliedDateRange {...props} />;
  return <DateRangePopover {...props} />;
}

function AppliedDateRange({ value, onChange }: DateRangeFilterProps) {
  const { t } = useTranslation();
  if (!value.period) return null;
  const bounds = resolveDateRangeBounds(value);
  return (
    <AppliedFilter
      label={
        value.period === "custom" && bounds
          ? formatDateRangeBounds(bounds)
          : t(`common.dateFilter.${value.period}`)
      }
      onClear={() => onChange({ period: "", dateFrom: "", dateTo: "" })}
    />
  );
}

/** Telefondagi filtr oynasida: avval tez tanlovlar, kalendar so'ralganda. */
function DateRangeSheetSection({
  value,
  onChange,
  label,
  hideTitle,
}: DateRangeFilterProps & { hideTitle?: boolean }) {
  const { t } = useTranslation();
  const isRare = Boolean(value.period) && !COMMON_PRESETS.includes(value.period);
  const [expanded, setExpanded] = useState(isRare);
  const bounds = resolveDateRangeBounds(value);
  const [draft, setDraft] = useState(
    value.period === "custom" && bounds ? bounds : { from: "", to: "" },
  );
  // «Tozalash» tashqaridan kelsa kalendar ham bo'shasin.
  const shownDraft = value.period === "custom" ? draft : { from: "", to: "" };

  const select = (period: string) => {
    onChange({ period, dateFrom: "", dateTo: "" });
    if (!period || COMMON_PRESETS.includes(period)) setExpanded(false);
  };
  const presetChoice = (preset: string) => (
    <FilterChoice
      key={preset}
      active={value.period === preset}
      onClick={() => select(preset)}
    >
      {t(`common.dateFilter.${preset}`)}
    </FilterChoice>
  );

  return (
    <FilterSection title={label ?? t("common.dateFilter.label")} hideTitle={hideTitle}>
      <FilterChoice active={!value.period} onClick={() => select("")}>
        {t("common.dateFilter.all")}
      </FilterChoice>
      {COMMON_PRESETS.map(presetChoice)}
      <FilterChoice active={isRare} onClick={() => setExpanded((v) => !v)}>
        <span className="inline-flex items-center gap-1.5">
          {value.period === "custom" && bounds
            ? formatDateRangeBounds(bounds)
            : t("common.dateFilter.custom")}
          <ChevronDown
            className={cn("size-4 transition-transform", expanded && "rotate-180")}
          />
        </span>
      </FilterChoice>
      {expanded ? (
        <div className="w-full space-y-3 rounded-lg border border-border p-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.filter((p) => !COMMON_PRESETS.includes(p)).map(presetChoice)}
          </div>
          <RangeCalendar
            value={shownDraft}
            onChange={(next) => {
              setDraft(next);
              // Bitta kun ham oraliq: ikkinchi bosish uni kengaytiradi.
              onChange({
                period: next.from ? "custom" : "",
                dateFrom: next.from,
                dateTo: next.to || next.from,
              });
            }}
            today={businessTodayYmd()}
          />
        </div>
      ) : null}
    </FilterSection>
  );
}

function DateRangePopover({
  value,
  onChange,
  label: fieldLabel,
  variant = "muted",
}: DateRangeFilterProps) {
  const { t } = useTranslation();
  const inListToolbar = useListToolbarMode();
  const [open, setOpen] = useState(false);
  // Qoralama: kalendarda tanlanmoqda, «Qo'llash» bosilmaguncha ro'yxat o'zgarmaydi.
  const [draft, setDraft] = useState({ from: "", to: "" });
  const wide = useMediaQuery("(min-width: 1024px)");
  const roomy = useMediaQuery("(min-width: 640px)");

  const bounds = resolveDateRangeBounds(value);
  const rangeText = bounds ? formatDateRangeBounds(bounds) : null;

  const label = (() => {
    if (!value.period) return t("common.dateFilter.all");
    if (value.period === "custom" && rangeText) return rangeText;
    return t(`common.dateFilter.${value.period}`);
  })();

  const selectPreset = (period: string) => {
    onChange({ period, dateFrom: "", dateTo: "" });
    setOpen(false);
  };

  const clear = () => {
    onChange({ period: "", dateFrom: "", dateTo: "" });
    setOpen(false);
  };

  // Bitta kun bosilib «Qo'llash» — o'sha kunning o'zi.
  const draftBounds = draft.from
    ? { from: draft.from, to: draft.to || draft.from }
    : null;

  const applyCustom = () => {
    if (!draftBounds) return;
    onChange({
      period: "custom",
      dateFrom: draftBounds.from,
      dateTo: draftBounds.to,
    });
    setOpen(false);
  };

  const handleOpenChange = (next: boolean) => {
    // Har ochilishda kalendar hozirgi filtrdan boshlanadi.
    if (next) setDraft(bounds ?? { from: "", to: "" });
    setOpen(next);
  };

  const isActive = Boolean(value.period);
  const isSolid = variant === "solid";
  const matchSelect = Boolean(inListToolbar) && !isSolid;
  const embedded = inListToolbar === "embedded" && !isSolid;
  const showRangeHint = isActive && value.period !== "custom" && !!rangeText;
  // Jadval kartasida bir qatorli nom yetadi — aniq sanalar `title` da.
  const toolbarStackedLabel =
    matchSelect &&
    !embedded &&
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

    if (showRangeHint && !embedded) {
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
        {/* Bo'sh holatda filtr NOMI: «Barchasi» nimaning barchasi ekanini aytmasdi. */}
        {embedded && !isActive ? (fieldLabel ?? label) : label}
      </span>
    );
  })();

  const trigger = (
      <Button
      // Telefonda oyna, kompyuterda `PopoverTrigger` ochadi.
      onClick={roomy ? undefined : () => setOpen(true)}
        type="button"
        variant={isSolid ? "outline" : "ghost"}
        className={cn(
          "w-full gap-2 font-normal transition-colors",
          "focus-visible:ring-2 focus-visible:ring-ring/40",
          matchSelect
            ? cn(
                "min-h-10 justify-between rounded-md border border-input bg-card px-3 py-1.5 text-sm shadow-none",
                "hover:bg-card hover:text-foreground",
                "focus:bg-card focus:text-foreground focus-visible:bg-card",
                "data-[state=open]:bg-card",
                "dark:border-white/12 dark:bg-muted dark:hover:bg-muted dark:focus:bg-muted dark:focus-visible:bg-muted",
                toolbarStackedLabel ? "h-auto" : "h-10",
              )
            : cn(
                "h-10 justify-start",
                isSolid
                  ? "px-2.5 sm:w-auto"
                  : cn(
                      "rounded-md border border-input bg-card px-3 text-sm hover:bg-card focus:bg-card",
                      "dark:border-white/12 dark:bg-muted",
                      "sm:w-auto",
                    ),
              ),
          !isActive && !matchSelect && "text-muted-foreground",
          matchSelect && isActive && "text-foreground",
          embedded && embeddedFilterClass(isActive),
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
  );

  return (
    <div
      className={cn(
        "relative w-full min-w-0",
        matchSelect && !embedded ? "min-w-[140px] sm:w-[180px]" : "sm:w-auto",
      )}
    >
      {roomy ? (
        <Popover open={open} onOpenChange={handleOpenChange}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          {/*
            Tayyor oraliqlar chapda, kalendar o'ngda — BITTA oynada (shadcn
            tartibi). Ilgari «Boshqa oraliq» ostida brauzerning ikkita sana
            maydoni chiqardi: oraliq ko'rinmasdi, sana esa brauzer tilida edi.
          */}
          <PopoverContent
            align={roomy ? "start" : "center"}
            sideOffset={6}
            collisionPadding={8}
            className="max-h-(--radix-popover-content-available-height) w-auto max-w-[calc(100vw-1rem)] overflow-y-auto border border-border p-0"
          >
            <div className="sm:flex">
              <div
                className={cn(
                  // Telefonda bitta suriladigan qator — kalendar va «Qo'llash» ekranga sig'sin.
                  "flex w-72 max-w-full gap-1 overflow-x-auto border-b border-border p-2",
                  "sm:w-40 sm:flex-col sm:gap-0.5 sm:overflow-visible sm:border-b-0 sm:border-r",
                )}
              >
                <PresetButton
                  active={!isActive}
                  label={t("common.dateFilter.all")}
                  onClick={clear}
                />
                {PRESETS.map((preset) => (
                  <PresetButton
                    key={preset}
                    active={value.period === preset}
                    label={t(`common.dateFilter.${preset}`)}
                    onClick={() => selectPreset(preset)}
                  />
                ))}
              </div>
              <div className="flex flex-col">
                <div className="p-3">
                  <RangeCalendar
                    value={draft}
                    onChange={setDraft}
                    today={businessTodayYmd()}
                    months={wide ? 2 : 1}
                  />
                </div>
                <div className="sticky bottom-0 mt-auto flex items-center justify-between gap-3 border-t border-border bg-popover px-3 py-2.5">
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {draftBounds
                      ? formatDateRangeBounds(draftBounds)
                      : t("common.dateFilter.custom")}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!draftBounds}
                    onClick={applyCustom}
                  >
                    {t("common.dateFilter.apply")}
                  </Button>
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      ) : (
        <>
          {trigger}
          <FilterSheet
            open={open}
            onOpenChange={setOpen}
            title={fieldLabel ?? t("common.dateFilter.label")}
          >
            <DateRangeSheetSection
              value={value}
              onChange={onChange}
              label={fieldLabel}
              hideTitle
            />
          </FilterSheet>
        </>
      )}
      {embedded && isActive ? (
        <ClearMark label={fieldLabel ?? label} onClear={clear} />
      ) : null}
    </div>
  );
}

function PresetButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex shrink-0 cursor-pointer items-center justify-between gap-2 whitespace-nowrap rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-foreground/5",
        active && "bg-foreground/10 font-medium",
      )}
    >
      {label}
      {active ? <Check className="size-3.5 shrink-0" /> : null}
    </button>
  );
}
