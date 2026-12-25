import { useState, type ReactNode } from "react";
import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
} from "react-hook-form";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  BadgePercent,
  Handshake,
} from "lucide-react";
import type { CreateOrderFormData } from "@/modules/orders";
import type { UpdateOrderAdminFormData } from "@/modules/orders/schemas/admin-order.schema";
import type { OrderFormService } from "@/modules/orders/types/order.types";
import {
  NestedFieldAddButton,
  NestedFieldItem,
  NestedFieldItems,
} from "@/components/common/NestedFieldList";
import { SettingRow } from "@/components/orders/form/SettingRow";
import { MoneyInput } from "@/components/ui/money-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { formatMoney, cn } from "@/lib/utils";
import { formatNumber } from "@/lib/number-format";
import { Input } from "@/components/ui/input";
import {
  percentFromPrice,
  priceFromPercent,
  ruleRowThreshold,
} from "@/modules/orders/lib/discount-form";

type PricingForm = CreateOrderFormData | UpdateOrderAdminFormData;

function PricingToggle({
  name,
  title,
  hint,
  icon: Icon,
  plain = false,
}: {
  name: "servicePriceEnabled" | "discountEnabled";
  title: string;
  hint: string;
  icon: LucideIcon;
  /** Boshqa sozlamalar qatorlari orasida: ramkasiz va ikonkasiz. */
  plain?: boolean;
}) {
  const { control } = useFormContext<PricingForm>();
  const checked = useWatch({ control, name });

  if (plain) {
    return (
      <SettingRow inline title={title} hint={hint}>
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={title} />
          )}
        />
      </SettingRow>
    );
  }

  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors",
        checked ? "border-primary/35 bg-primary/5" : "border-border",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors",
            checked
              ? "bg-primary/15 text-primary"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 pt-0.5">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
        </div>
      </div>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Switch
            checked={field.value}
            onCheckedChange={field.onChange}
            aria-label={title}
            className="mt-1 shrink-0"
          />
        )}
      />
    </div>
  );
}

/** «so'm | %» — narx maydonining ICHIDA, o'ng chetda (alohida qator emas). */
function PriceModeSwitch({
  percentMode,
  onChange,
}: {
  percentMode: boolean;
  onChange: (percent: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="radiogroup"
      aria-label={t("createOrder.discount.customPrice")}
      className="absolute inset-y-1 right-1 flex gap-0.5 rounded-md bg-muted/70 p-0.5"
    >
      {([false, true] as const).map((mode) => (
        <button
          key={String(mode)}
          type="button"
          role="radio"
          aria-checked={percentMode === mode}
          title={
            mode
              ? t("createOrder.discount.priceInPercent")
              : t("createOrder.discount.priceInAmount")
          }
          onClick={() => onChange(mode)}
          className={cn(
            "min-w-9 rounded px-2 text-xs font-semibold transition-colors",
            percentMode === mode
              ? "bg-card text-primary shadow-sm ring-1 ring-border"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {mode ? "%" : t("createOrder.discount.currencyShort")}
        </button>
      ))}
    </div>
  );
}

function diffPercent(base: number, price: number): string | null {
  if (!base) return null;
  const diff = ((price - base) / base) * 100;
  if (Math.abs(diff) < 0.05) return null;
  return `${diff > 0 ? "+" : "−"}${formatNumber(Math.abs(Math.round(diff * 10) / 10))}%`;
}

/** Narx — chizilgan holda emas, oddiy «qiymat/birlik». */
function UnitPrice({ value, unit, strong }: { value: number; unit: string; strong?: boolean }) {
  return (
    <span className={cn("tabular-nums", strong ? "font-semibold text-foreground" : "text-foreground/80")}>
      {formatMoney(value)}
      <span className="text-xs font-normal text-muted-foreground">/{unit}</span>
    </span>
  );
}

/**
 * Natija — kelishuvni SO'Z bilan emas, NARXLAR bilan ko'rsatadi:
 * shartsiz bo'lsa «Har doim: 15 000 → 12 000», shartli bo'lsa ikki
 * pog'ona yonma-yon («50 m² gacha — 15 000» | «50 m² dan oshsa — 12 000»).
 * Ilgari bu yerda bir jumla turardi va u hajm kiritilmagan holatda
 * switch yoniq bo'lsa ham «Hajmdan qat'i nazar» deb, odamni chalg'itardi.
 */
function AgreedPriceResult({
  catalogPrice,
  unitPrice,
  unit,
  conditional,
  threshold,
}: {
  catalogPrice: string;
  unitPrice: string;
  unit: string;
  conditional: boolean;
  threshold: number;
}) {
  const { t } = useTranslation();
  const base = Number(catalogPrice) || 0;
  const price = unitPrice ? Number(unitPrice) : null;

  if (price == null) {
    return (
      <p className="px-1 text-xs text-muted-foreground">
        {t("createOrder.discount.catalogPrice", {
          price: `${formatMoney(base)}/${unit}`,
        })}
      </p>
    );
  }

  const diff = diffPercent(base, price);
  const badge = diff ? (
    <span
      className={cn(
        "rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums",
        price < base
          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
          : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
      )}
    >
      {diff}
    </span>
  ) : null;

  // Hajm kiritilmagan — natija YO'Q: izoh maydonning o'zida (ikki joyda
  // bir xil ogohlantirish telefonda ekranni to'ldirardi).
  if (conditional && !threshold) return null;

  if (conditional) {
    // Telefonda pog'onalar ustma-ust (nom chapda, narx o'ngda), kengroq
    // ekranda yonma-yon — tor ustunda narx va foiz bir-biriga sig'masdi.
    const tier = (label: string, body: ReactNode, active: boolean) => (
      <div
        className={cn(
          "flex min-w-0 items-center justify-between gap-3 px-3 py-2.5",
          "sm:flex-col sm:items-start sm:justify-start sm:gap-0.5",
          active && "bg-primary/[0.07]",
        )}
      >
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm">
          {body}
        </span>
      </div>
    );
    const min = formatNumber(threshold);
    return (
      <div>
        <div className="grid divide-y divide-border overflow-hidden rounded-lg ring-1 ring-inset ring-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {tier(
            t("createOrder.discount.tierBelow", { min, unit }),
            <UnitPrice value={base} unit={unit} />,
            false,
          )}
          {tier(
            t("createOrder.discount.tierFrom", { min, unit }),
            <>
              <UnitPrice value={price} unit={unit} strong />
              {badge}
            </>,
            true,
          )}
        </div>
      </div>
    );
  }

  return (
    // «Har doim» va narx guruhi — tor ekranda guruh BUTUNICHA keyingi
    // qatorga o'tadi (strelka satr oxirida osilib qolmasin).
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-primary/[0.06] px-3 py-2.5 text-sm ring-1 ring-inset ring-primary/15">
      <span className="text-xs font-medium text-muted-foreground">
        {t("createOrder.discount.ruleAlways")}
      </span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="text-xs text-muted-foreground line-through decoration-muted-foreground/60 tabular-nums">
          {formatMoney(base)}
        </span>
        <ArrowRight className="size-3 text-muted-foreground" aria-hidden />
        <UnitPrice value={price} unit={unit} strong />
        {badge}
      </span>
    </div>
  );
}

/**
 * Bitta kelishilgan narx qatori: xizmat va narx (so'mda yoki tizim
 * narxidan foizda — saqlanadigani so'm, kelishuv narxi muzlatiladi).
 * Hajm sharti IXTIYORIY va bitta gap ko'rinishida: odatiy kelishuv
 * hajmdan qat'i nazar, maydon doim ko'rinsa operator chegirmani faqat
 * hajmga bog'liq deb o'ylardi.
 */
function ServicePriceOverrideRow({
  index,
  services,
  onRemove,
  canRemove,
}: {
  index: number;
  services: OrderFormService[];
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const { control, setValue } = useFormContext<PricingForm>();
  const [serviceId, unitPrice, minQuantity, conditionalValue] = useWatch({
    control,
    name: [
      `servicePriceOverrides.${index}.serviceId`,
      `servicePriceOverrides.${index}.unitPrice`,
      `servicePriceOverrides.${index}.minQuantity`,
      `servicePriceOverrides.${index}.conditional`,
    ],
  });
  const [percentMode, setPercentMode] = useState(false);
  const [percent, setPercent] = useState("");
  // Switch — forma qiymati (validatsiya bo'sh shartni ushlaydi). Maydonsiz
  // eski qator uchun: son bor bo'lsa — yoqilgan.
  const conditional = conditionalValue ?? !!minQuantity;
  const catalog = services.find((s) => s.id === serviceId);
  const unit = catalog ? (serviceUnits[catalog.unitType] ?? catalog.unitType) : "";
  const threshold = ruleRowThreshold({ minQuantity });

  const applyPercent = (value: string, price = catalog?.pricePerUnit) => {
    setPercent(value);
    setValue(
      `servicePriceOverrides.${index}.unitPrice`,
      price ? priceFromPercent(price, value) : "",
      { shouldValidate: true },
    );
  };

  return (
    <NestedFieldItem
      index={index}
      onRemove={onRemove}
      canRemove={canRemove}
      removeLabel={t("createOrder.item.remove")}
    >
      <div className="min-w-0 space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-1.5">
            <Label className="text-xs font-medium text-foreground">
              {t("common.fields.service")}
            </Label>
            <SearchableSelect
              value={serviceId || ""}
              onValueChange={(value) => {
                setValue(`servicePriceOverrides.${index}.serviceId`, value);
                if (percentMode) {
                  applyPercent(
                    percent,
                    services.find((s) => s.id === value)?.pricePerUnit,
                  );
                }
              }}
              options={services.map((s) => ({
                value: s.id,
                label: `${s.name} (${serviceUnits[s.unitType]})`,
                keywords: s.name,
              }))}
              placeholder={t("common.options.unselected")}
              searchPlaceholder={t("common.search.placeholder")}
              emptyMessage={t("common.search.noResults")}
              className="min-w-0"
            />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label className="text-xs font-medium text-foreground">
              {percentMode
                ? t("createOrder.discount.percentOffLabel")
                : t("createOrder.discount.customPrice")}
            </Label>
            <div className="relative">
              {percentMode ? (
                <Input
                  inputMode="decimal"
                  value={percent}
                  onChange={(e) => applyPercent(e.target.value)}
                  disabled={!catalog}
                  placeholder="10"
                  className="pr-24"
                />
              ) : (
                <Controller
                  control={control}
                  name={`servicePriceOverrides.${index}.unitPrice`}
                  render={({ field }) => (
                    <MoneyInput
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      placeholder={
                        catalog ? formatNumber(Number(catalog.pricePerUnit)) : undefined
                      }
                      className="pr-24"
                    />
                  )}
                />
              )}
              <PriceModeSwitch
                percentMode={percentMode}
                onChange={(mode) => {
                  setPercentMode(mode);
                  // Kiritilgan narx yo'qolmasin — undan foiz chiqariladi.
                  if (mode) {
                    setPercent(percentFromPrice(catalog?.pricePerUnit, unitPrice));
                  }
                }}
              />
            </div>
          </div>
        </div>

        {/* Shart — ichma-ich quti emas: switch qatori va oddiy maydon.
            Avval gap ichidagi kichik maydon edi va telefonda uch qatorga
            bo'linib, maydon gap orasida yo'qolardi. */}
        <div className="space-y-3 border-t border-border/70 pt-3">
          <label className="flex w-fit cursor-pointer items-center gap-2.5 select-none">
            <Switch
              checked={conditional}
              onCheckedChange={(checked) => {
                setValue(`servicePriceOverrides.${index}.conditional`, checked);
                if (!checked) {
                  setValue(`servicePriceOverrides.${index}.minQuantity`, "", {
                    shouldValidate: true,
                  });
                }
              }}
              aria-label={t("createOrder.discount.conditionToggle")}
            />
            <span className="text-sm font-medium text-foreground">
              {t("createOrder.discount.conditionToggle")}
            </span>
          </label>
          {conditional ? (
            <Controller
              control={control}
              name={`servicePriceOverrides.${index}.minQuantity`}
              render={({ field, fieldState }) => (
                <div className="space-y-1.5 sm:max-w-sm">
                  <Label className="text-xs font-medium text-foreground">
                    {t("createOrder.discount.conditionPrefix")}
                  </Label>
                  <div className="relative">
                    <Input
                      inputMode="decimal"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      autoFocus={!field.value}
                      aria-invalid={!!fieldState.error || !field.value}
                      className={cn(
                        "pr-32 font-semibold tabular-nums",
                        !field.value &&
                          "ring-2 ring-amber-400/60 dark:ring-amber-500/50",
                      )}
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
                      {t("createOrder.discount.conditionSuffix", {
                        unit: unit || "—",
                      })}
                    </span>
                  </div>
                  <p
                    className={cn(
                      "text-xs",
                      fieldState.error ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {fieldState.error?.message ??
                      (field.value
                        ? t("createOrder.discount.wholeVolumeNote")
                        : t("createOrder.discount.thresholdMissing"))}
                  </p>
                </div>
              )}
            />
          ) : null}
        </div>

        {catalog ? (
          <AgreedPriceResult
            catalogPrice={catalog.pricePerUnit}
            unitPrice={unitPrice ?? ""}
            unit={unit}
            conditional={conditional}
            threshold={threshold}
          />
        ) : null}
      </div>
    </NestedFieldItem>
  );
}

/** Kelishilgan xizmat narxi — katalogdan mustaqil (pastga / yuqoriga). */
export function OrderAgreedPriceSection({
  services,
  className,
  plain,
}: {
  services: OrderFormService[];
  className?: string;
  plain?: boolean;
}) {
  const { t } = useTranslation();
  const { control } = useFormContext<PricingForm>();
  const enabled = useWatch({ control, name: "servicePriceEnabled" });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "servicePriceOverrides",
  });

  return (
    <div className={cn("space-y-4", className)}>
      <PricingToggle
        name="servicePriceEnabled"
        title={t("createOrder.discount.modeService")}
        hint={t("createOrder.discount.serviceHint")}
        icon={Handshake}
        plain={plain}
      />

      {enabled ? (
        <div className={cn("space-y-3", !plain && "border-t border-border/70 pt-4")}>
          <NestedFieldItems>
            {fields.map((field, index) => (
              <ServicePriceOverrideRow
                key={field.id}
                index={index}
                services={services}
                onRemove={() => remove(index)}
                canRemove={fields.length > 1}
              />
            ))}
          </NestedFieldItems>
          <NestedFieldAddButton
            onClick={() =>
              append({
              serviceId: "",
              unitPrice: "",
              minQuantity: "",
              conditional: false,
            })
            }
          >
            {t("createOrder.discount.addServicePrice")}
          </NestedFieldAddButton>
        </div>
      ) : null}
    </div>
  );
}

/** Buyurtma chegirmasi — foiz / summa (faqat pastga). */
export function OrderPercentDiscountSection({
  className,
  plain,
}: {
  className?: string;
  plain?: boolean;
}) {
  const { t } = useTranslation();
  const { control } = useFormContext<PricingForm>();
  const enabled = useWatch({ control, name: "discountEnabled" });

  return (
    <div className={cn("space-y-4", className)}>
      <PricingToggle
        name="discountEnabled"
        title={t("createOrder.discount.orderDiscountLabel")}
        hint={t("createOrder.discount.orderDiscountHint")}
        icon={BadgePercent}
        plain={plain}
      />

      {enabled ? (
        <div className={cn("grid gap-4 sm:grid-cols-2", !plain && "border-t border-border/70 pt-4")}>
          <div className="space-y-2">
            <Label>{t("createOrder.discount.percentLabel")}</Label>
            <Controller
              control={control}
              name="discountPercent"
              render={({ field }) => (
                <MoneyInput
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("createOrder.discount.amountLabel")}</Label>
            <Controller
              control={control}
              name="discountAmount"
              render={({ field }) => (
                <MoneyInput
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Admin dialog / bir joyda ikkalasi — mustaqil Switch'lar. */
export function OrderDiscountSection({
  services,
}: {
  services: OrderFormService[];
}) {
  return (
    <div className="space-y-5">
      <OrderAgreedPriceSection services={services} />
      <div className="border-t border-border/70" />
      <OrderPercentDiscountSection />
    </div>
  );
}
