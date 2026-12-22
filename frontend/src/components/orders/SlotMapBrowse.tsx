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
 * JOY XARITASI — faqat KO‘RISH / FILTRLASH (maket `2026-12-22-buyumlar-joylar`).
 *
 * Katakda kod va son so‘z bilan: «A», «3 ta». Tanlangani qora, bo‘shi chiziqli,
 * tezkor joyda sariq nuqta. Avvalgi yashil to‘ldirish va burchakdagi son rad
 * etildi (egasi, 2026-12-23): har katak yashil bo‘lib, tanlangani ko‘rinmasdi.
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
          "relative flex h-16 shrink-0 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-lg border transition-colors",
          // Tashqaridagisi erkin matn bo'lishi mumkin (50 belgi) — kesiladi.
          outsideSlot ? "min-w-16 max-w-40 px-2.5" : cellWidth,
          "disabled:opacity-50",
          isSelected
            ? "border-foreground bg-foreground text-background dark:border-white/20 dark:bg-white/15 dark:text-foreground"
            : filled
              ? "border-border bg-muted/50 text-foreground hover:bg-muted"
              : "border-dashed border-border bg-transparent text-muted-foreground hover:bg-muted/40",
        )}
      >
        {express ? (
          <span aria-hidden className="absolute right-1.5 top-1.5 size-2 rounded-full bg-amber-500" />
        ) : null}
        <span className={cn("max-w-full truncate font-semibold", slot.code.length > 4 ? "text-sm" : "text-base")}>
          {slot.code}
        </span>
        <span className={cn("text-xs leading-none", isSelected ? "opacity-85" : "text-muted-foreground")}>
          {filled ? t("workshopPlaces.slot", { count: slot.itemCount }) : t("workshopPlaces.free")}
        </span>
      </button>
    );
  };

  if (!configured) {
    if (outside.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">{t("workshopPlaces.freeText")}</p>
      );
    }
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {t("workshopPlaces.freeText")}
        </p>
        <div className="flex flex-wrap gap-2">
          {outside.map((slot) => renderSlot(slot, true))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {linear ? (
        <div className="flex flex-wrap gap-2">
          {slotList(map).map((slot) => renderSlot(slot))}
        </div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex min-w-full flex-col gap-2">
            {slotRows(map).map((slots, rowIndex) => (
              <div key={rowIndex} className="flex items-center gap-2">
                <span className="flex w-7 shrink-0 items-center justify-center text-sm font-semibold text-muted-foreground">
                  {slotRowLabel(rowIndex)}
                </span>
                {slots.map((slot) => renderSlot(slot))}
              </div>
            ))}
          </div>
        </div>
      )}

      {hasExpress ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full bg-amber-500"
          />
          {t("rackPicker.expressLegend")}
        </p>
      ) : null}

      {outside.length > 0 ? (
        <div className="space-y-2 border-t border-divider pt-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("workshopPlaces.outside")}
          </p>
          <div className="flex flex-wrap gap-2">
            {outside.map((slot) => renderSlot(slot, true))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
