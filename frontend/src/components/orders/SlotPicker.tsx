import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  isExpressSlot,
  isKnownSlot,
  isLinearLayout,
  isSlotLayoutConfigured,
  slotList,
  slotRowLabel,
  slotRows,
  useDryingLocations,
  useIntakeLocations,
  usePackagingRacks,
  useWarehouseLocations,
  type SlotMap,
  type SlotOccupancy,
} from "@/modules/orders";

interface SlotPickerProps {
  map?: SlotMap;
  isLoading?: boolean;
  value: string;
  onChange: (value: string) => void;
  /**
   * Taklif qilinadigan joy — buyurtmaning OXIRGI qo'yilgan joyi, buyumning
   * oldingi joyi yoki tezkor buyurtma uchun ajratilgan joy.
   * **Majburlanmaydi**: joy to'lib qolgan bo'lsa boshqasi tanlanadi.
   */
  suggestion?: string | null;
  /** Taklif tagidagi izoh (nega aynan shu joy taklif qilinmoqda). */
  suggestionHint?: string;
  /**
   * Shu buyurtmaning BOSHQA buyumlari turgan joylar. Katta buyurtma bitta
   * joyga sig'maydi, shuning uchun HAMMASI belgilanadi — faqat taklifni
   * ko'rsatish buyurtmaning yarmini yashirib qo'yardi.
   */
  orderSlots?: SlotOccupancy[];
  disabled?: boolean;
}

/**
 * JOY TANLASH — qadoqlash javoni va quritish joyi uchun bitta komponent.
 *
 * Korxona sxemani sozlagan bo'lsa tayyor joylar ko'rsatiladi: matritsa
 * (3×4) qator-qator to'r bo'lib, chiziqli javon (A, B, C…) esa oddiy
 * ro'yxat bo'lib chiziladi — u yerda qator tushunchasi yo'q, qator harfi
 * bilan gutter chizish yolg'on tuzilma yasagan bo'lardi. Sozlanmagan
 * bo'lsa — avvalgidek erkin matn.
 *
 * Har joyda hozir nechta buyum turgani ko'rinadi: joy BAND bo'lib
 * qolmaydi (bitta joyga bir nechta gilam sig'adi), lekin to'lib
 * qolganini odam o'zi ko'rishi kerak.
 */
export function SlotPicker({
  map,
  isLoading,
  value,
  onChange,
  suggestion,
  suggestionHint,
  orderSlots,
  disabled,
}: SlotPickerProps) {
  const { t } = useTranslation();

  const selected = value.trim().toUpperCase();
  const suggested = suggestion?.trim().toUpperCase() || "";
  const orderCodes = new Set((orderSlots ?? []).map((slot) => slot.code));

  /*
    Taklif OLDINDAN TANLAB qo'yiladi, shuning uchun sababi HAR DOIM
    yozilishi kerak: ilgari izoh faqat «tanlangan ≠ taklif» bo'lganda
    chiqardi, ya'ni aynan oldindan tanlangan holatda ko'rinmay qolardi
    va odam «A1 ni kim tanladi?» degan savol bilan qolardi.

    Buyurtma bir NECHTA joyda tursa hammasi sanab o'tiladi: «A1 da 2 ta,
    A2 da 3 ta» — odam buyurtmaning qayerlarda ekanini ko'rib, joy
    qolgan-qolmaganiga qarab o'zi tanlaydi.
  */
  const slotSummary = (orderSlots ?? [])
    .map(
      (slot) =>
        `${slot.code} (${t("rackPicker.itemCountShort", {
          count: slot.itemCount,
        })})`,
    )
    .join(", ");
  const suggestionText =
    suggestionHint ??
    (orderSlots && orderSlots.length > 1
      ? t(
          selected === suggested
            ? "rackPicker.orderSlotsSelected"
            : "rackPicker.orderSlots",
          { slots: slotSummary, code: suggested },
        )
      : t(
          selected === suggested
            ? "rackPicker.suggestedSelected"
            : "rackPicker.suggested",
          { code: suggested },
        ));

  // Sxema sozlanmagan (yoki hali yuklanmagan) — eski xatti-harakat.
  if (!isSlotLayoutConfigured(map)) {
    return (
      <div className="space-y-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t("itemWorkflow.rackPlaceholder")}
          maxLength={50}
          disabled={disabled || isLoading}
          className="h-10 w-full sm:max-w-xs"
        />
        {suggested && selected !== suggested ? (
          <button
            type="button"
            onClick={() => onChange(suggested)}
            className="text-xs text-primary underline-offset-2 hover:underline"
            disabled={disabled}
          >
            {t("rackPicker.useSuggested", { code: suggested })}
          </button>
        ) : suggested ? (
          <p className="text-xs text-muted-foreground">{suggestionText}</p>
        ) : null}
      </div>
    );
  }

  // Tanlangan joy sxemada yo'q — javon kichraytirilgan, rejim almashgan
  // yoki eski erkin matn. Buyum JISMONAN o'sha yerda, shuning uchun
  // jimgina tashlab yuborilmaydi.
  const outsideLayout = selected.length > 0 && !isKnownSlot(map, selected);
  const linear = isLinearLayout(map);
  const hasExpress = (map?.express ?? []).length > 0;

  const renderSlot = (slot: SlotOccupancy) => {
    const isSelected = slot.code === selected;
    const hasOrderItems = orderCodes.has(slot.code);
    const isSuggested = !isSelected && slot.code === suggested;
    const express = isExpressSlot(map, slot.code);
    return (
      <button
        key={slot.code}
        type="button"
        disabled={disabled}
        onClick={() => onChange(isSelected ? "" : slot.code)}
        aria-pressed={isSelected}
        title={[
          slot.itemCount > 0
            ? t("rackPicker.itemsHere", { count: slot.itemCount })
            : t("rackPicker.free"),
          express ? t("rackPicker.expressSlot") : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        className={cn(
          "relative flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg border text-xs transition-colors",
          "disabled:opacity-50",
          isSelected
            ? "bg-primary text-primary-foreground"
            : express
              ? "bg-amber-500/10 hover:bg-amber-500/20"
              : "bg-muted/20 hover:bg-muted/50",
          /*
            TEZKOR BELGISI TANLANGANDA HAM QOLADI. Ilgari tanlov uslubi
            (yashil to'ldirish + primary chegara) sariq chegarani bosib
            ketardi va tanlangan tezkor joy oddiy joydan farq qilmasdi —
            odam «bu tezkor joy edimi?» deb qayta tekshirishga majbur
            bo'lardi. Shuning uchun chegara TEZKORLIKKA tegishli va u
            har uch holatda ham sariq.
          */
          express
            ? "border-amber-500"
            : isSelected || isSuggested || hasOrderItems
              ? "border-primary"
              : "border-border/60",
          isSuggested && "ring-1 ring-primary/40",
        )}
      >
        {/*
          Yashil to'ldirishda sariq chegara yolg'iz qolmasin: kichik
          burchak belgisi tanlangan holatda ham «bu tezkor joy» deb
          turadi.
        */}
        {express ? (
          <span
            aria-hidden
            className="absolute left-1 top-1 size-1.5 rounded-full bg-amber-500"
          />
        ) : null}
        {/* Shu buyurtmaning buyumi turgan joy — belgili nuqta. */}
        {hasOrderItems ? (
          <span
            aria-hidden
            className={cn(
              "absolute right-1 top-1 size-1.5 rounded-full",
              isSelected ? "bg-primary-foreground" : "bg-primary",
            )}
          />
        ) : null}
        <span className="font-semibold">{slot.code}</span>
        <span
          className={cn(
            "mt-0.5 text-[10px] leading-none",
            isSelected ? "text-primary-foreground/80" : "text-muted-foreground",
          )}
        >
          {slot.itemCount > 0
            ? t("rackPicker.itemCountShort", { count: slot.itemCount })
            : t("rackPicker.free")}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-2">
      {linear ? (
        // Chiziqli javon — oddiy ro'yxat, qator harfisiz. Joylar ko'p
        // bo'lsa yangi qatorga o'tadi (gorizontal cheksiz scroll emas).
        <div className="flex flex-wrap gap-1.5">
          {slotList(map).map(renderSlot)}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="inline-flex min-w-full flex-col gap-1.5">
            {slotRows(map).map((slots, rowIndex) => (
              <div key={rowIndex} className="flex items-stretch gap-1.5">
                <span className="flex w-6 shrink-0 items-center justify-center text-xs font-semibold text-muted-foreground">
                  {slotRowLabel(rowIndex)}
                </span>
                {slots.map(renderSlot)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sariq joylar nima ekanini aytmasak, ular shunchaki «boshqa rangda». */}
      {hasExpress ? (
        <p className="text-xs text-muted-foreground">
          <span
            aria-hidden
            className="mr-1.5 inline-block size-2 rounded-full bg-amber-500 align-middle"
          />
          {t("rackPicker.expressLegend")}
        </p>
      ) : null}

      {suggested ? (
        <p className="text-xs text-muted-foreground">{suggestionText}</p>
      ) : null}

      {outsideLayout ? (
        <p className="text-xs text-amber-600 dark:text-amber-500">
          {t("rackPicker.outsideGrid", { code: selected })}
        </p>
      ) : null}
    </div>
  );
}

type WrapperProps = Omit<SlotPickerProps, "map" | "isLoading">;
/** `areaId` — buyum bo‘limining joy hududi; yo‘q — «Umumiy». */
type AreaWrapperProps = WrapperProps & { areaId?: string | null };

/** Qadoqlash javoni — sxemani o'zi yuklaydi. */
export function RackPicker({ areaId, ...props }: AreaWrapperProps) {
  const { data, isLoading } = usePackagingRacks(true, areaId);
  return <SlotPicker {...props} map={data} isLoading={isLoading} />;
}

/** Quritish joyi — sxemani o'zi yuklaydi (tezkor belgilari bilan). */
export function DryingLocationPicker({ areaId, ...props }: AreaWrapperProps) {
  const { data, isLoading } = useDryingLocations(true, areaId);
  return <SlotPicker {...props} map={data} isLoading={isLoading} />;
}

/** Sexdagi qabul joyi — sxemani o'zi yuklaydi (tezkor belgilari bilan). */
export function IntakeLocationPicker({ areaId, ...props }: AreaWrapperProps) {
  const { data, isLoading } = useIntakeLocations(true, areaId);
  return <SlotPicker {...props} map={data} isLoading={isLoading} />;
}

/** Ombor joyi — sxemani o'zi yuklaydi (tezkor belgisi yo'q). */
export function WarehouseLocationPicker(props: WrapperProps) {
  const { data, isLoading } = useWarehouseLocations();
  return <SlotPicker {...props} map={data} isLoading={isLoading} />;
}
