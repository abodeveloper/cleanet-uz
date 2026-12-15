import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  isExpressSlot,
  isLinearLayout,
  isSlotLayoutConfigured,
  slotKey,
  slotList,
  slotRowLabel,
  slotRows,
  type SlotMap,
  type SlotOccupancy,
} from "@/modules/orders";

interface SlotMapBrowseProps {
  map?: SlotMap;
  isLoading?: boolean;
  /** Tanlangan joy — filtrlash uchun. Bo‘sh = hammasi. */
  value: string;
  onChange: (value: string) => void;
}

/**
 * JOY XARITASI — faqat KO‘RISH / FILTRLASH.
 *
 * Ranglar bitta oilada (primary): bo‘sh — chiziqli, band — yumshoq
 * to‘ldirish + son, tanlangan — primary. Tezkor joy — faqat sariq nuqta.
 */
export function SlotMapBrowse({
  map,
  isLoading,
  value,
  onChange,
}: SlotMapBrowseProps) {
  const { t } = useTranslation();
  const selected = slotKey(value);
  const configured = isSlotLayoutConfigured(map);
  const linear = isLinearLayout(map);
  const hasExpress = (map?.express ?? []).length > 0;
  const outside = map?.outside ?? [];
  // Uzun nom sig'sin; to'rda kataklar bir xil enda (`SlotPicker` bilan bir qoida).
  const cellWidth = linear
    ? "min-w-16 px-2.5"
    : slotList(map).some((slot) => slot.code.length > 4)
      ? "w-28"
      : "w-16";

  const renderSlot = (slot: SlotOccupancy, outsideSlot = false) => {
    const isSelected = slotKey(slot.code) === selected;
    const express = !outsideSlot && isExpressSlot(map, slot.code);
    const filled = slot.itemCount > 0;
    return (
      <button
        key={slot.code}
        type="button"
        disabled={isLoading}
        onClick={() => onChange(isSelected ? "" : slot.code)}
        aria-pressed={isSelected}
        title={
          filled
            ? t("rackPicker.itemsHere", { count: slot.itemCount })
            : t("rackPicker.free")
        }
        className={cn(
          "relative flex h-16 shrink-0 flex-col items-center justify-center whitespace-nowrap rounded-2xl border text-xs transition-all duration-200",
          // Tashqaridagisi erkin matn bo'lishi mumkin (50 belgi) — kesiladi.
          outsideSlot ? "min-w-16 max-w-40 px-2.5" : cellWidth,
          "disabled:opacity-50 motion-safe:active:scale-95",
          isSelected
            ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 ring-2 ring-primary/25 ring-offset-2 ring-offset-background"
            : outsideSlot
              ? "border-border bg-muted/60 text-foreground hover:bg-muted"
              : filled
                ? "border-primary/25 bg-primary/10 text-foreground hover:bg-primary/15 dark:border-primary/35 dark:bg-primary/15"
                : "border-dashed border-border/70 bg-muted/20 text-muted-foreground hover:border-border hover:bg-muted/40",
        )}
      >
        {express ? (
          <span
            aria-hidden
            className="absolute left-1.5 top-1.5 size-2 rounded-full bg-amber-500 shadow-sm shadow-amber-500/40"
          />
        ) : null}
        {filled && !isSelected ? (
          <span
            aria-hidden
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground shadow-sm"
          >
            {slot.itemCount}
          </span>
        ) : null}
        <span className={cn("max-w-full truncate font-bold tracking-tight", slot.code.length > 4 ? "text-sm" : "text-base")}>
          {slot.code}
        </span>
        <span
          className={cn(
            "mt-0.5 text-[10px] font-medium leading-none",
            isSelected ? "text-primary-foreground/85" : "opacity-70",
          )}
        >
          {filled
            ? isSelected
              ? t("rackPicker.itemCountShort", { count: slot.itemCount })
              : t("tasks.workshopLocations.slotOccupied")
            : t("rackPicker.free")}
        </span>
      </button>
    );
  };

  if (!configured) {
    if (outside.length === 0) {
      return (
        <p className="rounded-2xl border border-dashed border-border/70 bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
          {t("tasks.workshopLocations.mapUnconfigured")}
        </p>
      );
    }
    return (
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          {t("tasks.workshopLocations.mapFreeText")}
        </p>
        <div className="flex flex-wrap gap-2.5">
          {outside.map((slot) => renderSlot(slot, true))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {linear ? (
        <div className="flex flex-wrap gap-2.5">
          {slotList(map).map((slot) => renderSlot(slot))}
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex min-w-full flex-col gap-2.5">
            {slotRows(map).map((slots, rowIndex) => (
              <div key={rowIndex} className="flex items-center gap-2.5">
                <span className="flex w-7 shrink-0 items-center justify-center text-xs font-bold text-muted-foreground/80">
                  {slotRowLabel(rowIndex)}
                </span>
                {slots.map((slot) => renderSlot(slot))}
              </div>
            ))}
          </div>
        </div>
      )}

      {hasExpress ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <span
            aria-hidden
            className="inline-block size-2 rounded-full bg-amber-500 shadow-sm shadow-amber-500/40"
          />
          {t("rackPicker.expressLegend")}
        </p>
      ) : null}

      {outside.length > 0 ? (
        <div className="space-y-2 border-t border-border/50 pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("tasks.workshopLocations.outsideTitle")}
          </p>
          <div className="flex flex-wrap gap-2.5">
            {outside.map((slot) => renderSlot(slot, true))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
