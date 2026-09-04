import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
} from "react-hook-form";
import type { LucideIcon } from "lucide-react";
import { BadgePercent, Handshake } from "lucide-react";
import type { CreateOrderFormData } from "@/modules/orders";
import type { UpdateOrderAdminFormData } from "@/modules/orders/schemas/admin-order.schema";
import type { OrderFormService } from "@/modules/orders/types/order.types";
import {
  NestedFieldAddButton,
  NestedFieldItem,
  NestedFieldItems,
} from "@/components/common/NestedFieldList";
import { MoneyInput } from "@/components/ui/money-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { formatMoney, cn } from "@/lib/utils";

type PricingForm = CreateOrderFormData | UpdateOrderAdminFormData;

function PricingToggle({
  name,
  title,
  hint,
  icon: Icon,
}: {
  name: "servicePriceEnabled" | "discountEnabled";
  title: string;
  hint: string;
  icon: LucideIcon;
}) {
  const { control } = useFormContext<PricingForm>();
  const checked = useWatch({ control, name });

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
  const serviceId = useWatch({
    control,
    name: `servicePriceOverrides.${index}.serviceId`,
  });
  const catalog = services.find((s) => s.id === serviceId);

  return (
    <NestedFieldItem
      index={index}
      onRemove={onRemove}
      canRemove={canRemove}
      removeLabel={t("createOrder.item.remove")}
    >
      <div className="min-w-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label className="text-xs font-medium text-foreground">
              {t("common.fields.service")}
            </Label>
            <SearchableSelect
              value={serviceId || ""}
              onValueChange={(value) =>
                setValue(`servicePriceOverrides.${index}.serviceId`, value)
              }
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
              {t("createOrder.discount.customPrice")}
            </Label>
            <Controller
              control={control}
              name={`servicePriceOverrides.${index}.unitPrice`}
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
        {catalog && (
          <p className="rounded-md bg-muted/45 px-2.5 py-1.5 text-xs text-muted-foreground">
            {t("createOrder.discount.catalogPrice", {
              price: formatMoney(catalog.pricePerUnit),
            })}
          </p>
        )}
      </div>
    </NestedFieldItem>
  );
}

/** Kelishilgan xizmat narxi — katalogdan mustaqil (pastga / yuqoriga). */
export function OrderAgreedPriceSection({
  services,
  className,
}: {
  services: OrderFormService[];
  className?: string;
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
      />

      {enabled ? (
        <div className="space-y-3 border-t border-border/70 pt-4">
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
            onClick={() => append({ serviceId: "", unitPrice: "" })}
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
}: {
  className?: string;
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
      />

      {enabled ? (
        <div className="grid gap-4 border-t border-border/70 pt-4 sm:grid-cols-2">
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
