import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  isExpressSlot,
  isKnownSlot,
  isLinearLayout,
  isSlotLayoutConfigured,
  slotKey,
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

  // Kalit bilan solishtiriladi: joy nomi («Hovli») registrga qaramaydi.
  const selected = slotKey(value);
  const suggested = suggestion?.trim() || "";
  const suggestedKey = slotKey(suggested);
  const orderCodes = new Set((orderSlots ?? []).map((slot) => slotKey(slot.code)));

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
          selected === suggestedKey
            ? "rackPicker.orderSlotsSelected"
            : "rackPicker.orderSlots",
          { slots: slotSummary, code: suggested },
        )
      : t(
          selected === suggestedKey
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
        {suggested && selected !== suggestedKey ? (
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
  // O'rin nomi 12 belgigacha («Parda uchun»): qatorda tugma nomiga qarab
  // kengayadi, to'rda hammasi bir xil — ustunlar siljimasin.
  const cellWidth = linear
    ? "min-w-14 px-2"
    : slotList(map).some((slot) => slot.code.length > 4)
      ? "w-24"
      : "w-14";

  const renderSlot = (slot: SlotOccupancy) => {
    const isSelected = slotKey(slot.code) === selected;
    const hasOrderItems = orderCodes.has(slotKey(slot.code));
    const isSuggested = !isSelected && slotKey(slot.code) === suggestedKey;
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
          .join(", ")}
        className={cn(
          "relative flex h-14 shrink-0 flex-col items-center justify-center whitespace-nowrap rounded-lg border text-xs transition-colors",
          cellWidth,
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
          {t("rackPicker.outsideGrid", { code: value.trim() })}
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

/** Hudud ichidagi joy: `areaId` — qaysi joy (`default` — «Umumiy»), `code` — A, B… */
export type AreaSlotValue = { areaId: string; code: string };

/**
 * Bo'lim bir nechta joyni ishlatsa (quritish, javon) — har joyning o'rinlari
 * ostma-ost, har birida bo'sh o'rinlar soni. Bittasida tanlansa boshqasidagi
 * tanlov tushadi. Bitta joy bo'lsa — oddiy tanlagich, sarlavhasiz.
 * Maket: `docs/mockups/2026-12-09-joylar-v2.png`, 3-ekran.
 */
export function AreaSlotPicker({
  kind,
  areas,
  value,
  onChange,
  suggestion,
  suggestionHint,
  orderSlots,
}: {
  kind: "intake" | "drying" | "rack";
  areas: Array<{ id: string; name: string }>;
  value: AreaSlotValue;
  onChange: (next: AreaSlotValue) => void;
  suggestion?: AreaSlotValue | null;
  suggestionHint?: string;
  orderSlots?: Array<SlotOccupancy & { areaId?: string }>;
}) {
  const inArea = (areaId: string) =>
    (orderSlots ?? []).filter((s) => (s.areaId ?? "default") === areaId);
  if (areas.length <= 1) {
    const areaId = areas[0]?.id ?? "default";
    const Picker =
      kind === "rack"
        ? RackPicker
        : kind === "intake"
          ? IntakeLocationPicker
          : DryingLocationPicker;
    return (
      <Picker
        areaId={areaId}
        value={value.code}
        onChange={(code) => onChange({ areaId, code })}
        suggestion={suggestion?.code}
        suggestionHint={suggestionHint}
        orderSlots={inArea(areaId)}
      />
    );
  }
  return (
    <div className="space-y-4">
      {areas.map((area) => (
        <AreaSlotGroup
          key={area.id}
          kind={kind}
          area={area}
          value={value.areaId === area.id ? value.code : ""}
          onChange={(code) => onChange({ areaId: area.id, code })}
          suggestion={suggestion?.areaId === area.id ? suggestion.code : null}
          suggestionHint={suggestion?.areaId === area.id ? suggestionHint : undefined}
          orderSlots={inArea(area.id)}
        />
      ))}
    </div>
  );
}

function AreaSlotGroup({
  kind,
  area,
  ...props
}: WrapperProps & { kind: "intake" | "drying" | "rack"; area: { id: string; name: string } }) {
  const { t } = useTranslation();
  const racks = usePackagingRacks(kind === "rack", area.id);
  const drying = useDryingLocations(kind === "drying", area.id);
  const intake = useIntakeLocations(kind === "intake", area.id);
  const { data, isLoading } =
    kind === "rack" ? racks : kind === "intake" ? intake : drying;
  const free = data?.slots.filter((slot) => slot.itemCount === 0).length;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        {area.name}
        {free !== undefined && data && isSlotLayoutConfigured(data) ? (
          <span className="ml-2 font-normal text-muted-foreground">
            {t("rackPicker.freeCount", { count: free })}
          </span>
        ) : null}
      </p>
      <SlotPicker {...props} map={data} isLoading={isLoading} />
    </div>
  );
}
