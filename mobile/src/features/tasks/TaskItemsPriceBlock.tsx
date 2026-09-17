import {
  Banknote,
  CheckCircle2,
  Handshake,
  Percent,
  Smartphone,
  TicketPercent,
  Wallet,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ServicePriceOverride } from "@/lib/order-pricing";
import {
  computeItemLineTotal,
  hasCustomUnitPrice,
  isOrderPricingIncomplete,
  isPricePending,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
} from "@/lib/order-pricing";
import {
  computeOrderDiscountBreakdown,
  resolveOrderDiscountInputs,
} from "@/lib/order-discount";
import {
  isTerminalItemStatus,
  liveItems,
} from "@/modules/orders/utils/terminal-item";
import type { TerminalItemFields } from "@/modules/orders/types/order.types";
import { Badge, Text } from "~/components/ui";
import { cn } from "~/lib/utils";
import { DefectGallery } from "~/features/orders/DefectGallery";
import {
  TerminalItemBadge,
  TerminalItemNote,
} from "~/features/orders/TerminalItemNote";
import { formatMoney, formatSqMeterLabel } from "~/lib/format";
import { formatShortId } from "~/lib/short-id";
import { useTranslation } from "~/i18n";
import { useThemeColors } from "~/theme/ThemeProvider";

export type TaskPricedItem = TerminalItemFields & {
  id: string;
  shortId: string;
  /**
   * Buyum holati — chiqib ketganini (yo'qolgan/bekor qilingan) belgilash
   * uchun. Ilgari bu blok holatga umuman qaramas va sexga kelmagan
   * gilam tirik buyum bilan bir xil ko'rinardi.
   */
  itemStatus?: string | null;
  serviceId?: string;
  serviceName?: string | null;
  unitType?: string | null;
  servicePricePerUnit?: string | null;
  service?: {
    id: string;
    name: string;
    unitType: string;
    pricePerUnit: string;
  } | null;
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
  width?: string | null;
  length?: string | null;
  defectPhotos?: string[] | null;
  defectNote?: string | null;
};

function pricedService(item: TaskPricedItem) {
  const unitType = item.service?.unitType ?? item.unitType;
  const pricePerUnit = item.service?.pricePerUnit ?? item.servicePricePerUnit;
  if (!unitType || pricePerUnit == null || pricePerUnit === "")
    return undefined;
  return { pricePerUnit, unitType };
}

function itemMeasure(
  item: TaskPricedItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const unitType = item.service?.unitType ?? item.unitType;
  if (unitType === "piece") {
    return t("tasks.fields.pieceCount", { count: item.quantity ?? 1 });
  }
  if (unitType === "kg") {
    return item.area ? `${item.area} kg` : t("tasks.fields.measurePending");
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || t("tasks.fields.measurePending")
  );
}

function unitPriceSuffix(
  unitType: string | null | undefined,
  t: (key: string) => string,
) {
  if (unitType === "sq_meter") return ` ${t("orderDetail.pricing.perSqm")}`;
  if (unitType === "piece") return ` ${t("orderDetail.pricing.perPiece")}`;
  if (unitType === "kg") return ` ${t("orderDetail.pricing.perKg")}`;
  return "";
}

/**
 * Buyumlar: o‘lchov, birlik narx, qator jami va chegirma — joyida yuvuvchi
 * kartasi bilan bir xil hisob.
 */
export function TaskItemsPriceBlock({
  items,
  servicePriceOverrides,
  discountType,
  discountPercent,
  discountValue,
  totalAmount,
  paidAmount,
  waivedAmount,
  paidCashAmount,
  paidClickAmount,
  renderItemActions,
}: {
  items: TaskPricedItem[];
  servicePriceOverrides?: ServicePriceOverride[] | null;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  totalAmount?: string | number | null;
  paidAmount?: string | number | null;
  waivedAmount?: string | number | null;
  /** Chaqiruv joylari eski prop uzatishi mumkin — endi ko‘rsatilmaydi. */
  advanceTotal?: string | number | null;
  paidCashAmount?: string | number | null;
  paidClickAmount?: string | number | null;
  renderItemActions?: (item: TaskPricedItem) => ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const overrides = servicePriceOverrides;

  if (items.length === 0) return null;

  // Jami TIRIK buyumlar bo'yicha: bekor qilingan/yo'qolgan buyum
  // hisobga kirmaydi (backend `recalculateOrderTotal` ham shunday).
  const counted = liveItems(items);
  const pricingIncomplete = isOrderPricingIncomplete(
    counted.map((item) => ({
      area: item.area,
      quantity: item.quantity,
      unitType: item.service?.unitType ?? item.unitType,
      servicePricePerUnit:
        item.service?.pricePerUnit ?? item.servicePricePerUnit,
    })),
  );

  const subtotal = counted.reduce((sum, item) => {
    const line = computeItemLineTotal(
      {
        serviceId: item.service?.id ?? item.serviceId,
        unitPrice: item.unitPrice,
        area: item.area,
        quantity: item.quantity,
      },
      pricedService(item),
      overrides,
    );
    return sum + (line ?? 0);
  }, 0);
  const { percent, amount } = resolveOrderDiscountInputs({
    discountType,
    discountPercent,
    discountValue,
  });
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
  );
  const showBreakdown = !pricingIncomplete && (percent > 0 || amount > 0);
  const displayTotal =
    totalAmount != null && totalAmount !== "" ? Number(totalAmount) : subtotal;
  const paid = Number(paidAmount ?? 0);
  const waived = Number(waivedAmount ?? 0);
  const paidCash = Number(paidCashAmount ?? 0);
  const paidClick = Number(paidClickAmount ?? 0);
  const remaining =
    !pricingIncomplete && Number.isFinite(displayTotal)
      ? Math.max(0, displayTotal - paid - waived)
      : null;
  const showPaidTotal = paid > 0.009;
  const showPaidCash = paidCash > 0.009;
  const showPaidClick = paidClick > 0.009;
  const showDue =
    remaining != null && (showPaidTotal || waived > 0.009 || remaining > 0.009);

  return (
    <View className="gap-3 rounded-xl bg-muted p-3">
      <Text variant="label" tone="muted" className="uppercase">
        {t("tasks.fields.items")} ({counted.length})
      </Text>
      {items.map((item) => {
        const service = pricedService(item);
        const pending = service
          ? isPricePending(
              { area: item.area, quantity: item.quantity },
              service,
            )
          : false;
        const effective = resolveEffectiveUnitPrice(
          {
            serviceId: item.service?.id ?? item.serviceId,
            unitPrice: item.unitPrice,
          },
          service,
          overrides,
        );
        const catalog = service ? resolveCatalogUnitPrice(service) : null;
        const custom = service
          ? hasCustomUnitPrice(
              {
                serviceId: item.service?.id ?? item.serviceId,
                unitPrice: item.unitPrice,
              },
              service,
              overrides,
            )
          : false;
        const agreed = Boolean(
          overrides?.some(
            (row) =>
              row.serviceId === (item.service?.id ?? item.serviceId) &&
              row.unitPrice,
          ),
        );
        const lineTotal = computeItemLineTotal(
          {
            serviceId: item.service?.id ?? item.serviceId,
            unitPrice: item.unitPrice,
            area: item.area,
            quantity: item.quantity,
          },
          service,
          overrides,
        );
        const suffix = unitPriceSuffix(
          item.service?.unitType ?? item.unitType,
          t,
        );

        // Chiqib ketgan buyum qatordan YO'QOLMAYDI, lekin tirikdan
        // ajralib turadi: ilgari u oddiy qatordek ko'rinar va odam
        // sexga umuman kelmagan gilamni olib ketmoqchi bo'lardi.
        const removed = isTerminalItemStatus(item.itemStatus);

        return (
          <View key={item.id} className="gap-1.5">
            <View className="flex-row items-start gap-2">
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  variant="bodyStrong"
                  numberOfLines={2}
                  className={cn(removed && "line-through opacity-60")}
                >
                  {formatShortId(item.shortId)} ·{" "}
                  {item.service?.name ?? item.serviceName ?? "—"}
                </Text>
                {removed ? (
                  <View className="gap-1 py-0.5">
                    <TerminalItemBadge item={item} />
                    <TerminalItemNote item={item} />
                  </View>
                ) : null}
                <Text variant="caption" tone="muted">
                  {itemMeasure(item, t)}
                </Text>
                {pending ? (
                  <Text variant="caption" tone="muted">
                    {t("orderDetail.pricing.pendingMeasure")}
                  </Text>
                ) : null}
                {effective != null && (!pending || custom) ? (
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text variant="bodyStrong">
                      {formatMoney(effective)}
                      {suffix}
                    </Text>
                    {custom && catalog != null ? (
                      <Badge
                        label={
                          agreed
                            ? t("orderDetail.pricing.agreedPrice")
                            : t("orderDetail.pricing.washedPrice")
                        }
                        tone="neutral"
                        icon={agreed ? Handshake : undefined}
                      />
                    ) : null}
                  </View>
                ) : pending && catalog != null && !custom ? (
                  <Text variant="caption" tone="muted">
                    {t("orderDetail.pricing.catalogHint", {
                      price: formatMoney(catalog),
                      unit: suffix,
                    })}
                  </Text>
                ) : null}
                {custom && catalog != null ? (
                  <Text variant="caption" tone="muted" className="line-through">
                    {t("orderDetail.pricing.catalogPrice", {
                      price: formatMoney(catalog),
                    })}
                    {suffix}
                  </Text>
                ) : null}
              </View>
              <View className="items-end gap-1">
                {/* Summa chiziladi va «hisobga kirmaydi» deb yoziladi —
                    aks holda qatorlar yig'indisi pastdagi yakuniy
                    summaga to'g'ri kelmagani tushunarsiz bo'lardi. */}
                <Text
                  variant="bodyStrong"
                  className={cn(removed && "line-through opacity-60")}
                >
                  {pending || lineTotal == null ? "—" : formatMoney(lineTotal)}
                </Text>
                {removed ? (
                  <Text variant="caption" tone="muted">
                    {t("orderDetail.itemRemoval.state.notCounted")}
                  </Text>
                ) : null}
                {(item.defectPhotos?.length ?? 0) > 0 || item.defectNote ? (
                  <DefectGallery
                    photos={item.defectPhotos}
                    note={item.defectNote}
                  />
                ) : null}
                {renderItemActions?.(item)}
              </View>
            </View>
          </View>
        );
      })}

      <View className="gap-1 border-t border-border/50 pt-2">
        {showBreakdown ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="caption" tone="muted">
              {t("orderDetail.fields.subtotal")}
            </Text>
            <Text variant="caption" tone="muted">
              {formatMoney(subtotal)}
            </Text>
          </View>
        ) : null}
        {percent > 0 ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <Percent size={14} color={colors.success} />
              <Text variant="caption" tone="success">
                {t("orderDetail.discount.percent", { value: String(percent) })}
              </Text>
            </View>
            <Text variant="caption" tone="success">
              {percentDeduction > 0.009
                ? `−${formatMoney(percentDeduction)}`
                : "—"}
            </Text>
          </View>
        ) : null}
        {amount > 0 ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <TicketPercent size={14} color={colors.success} />
              <Text variant="caption" tone="success">
                {t("orderDetail.discount.amount", {
                  amount: formatMoney(amount),
                })}
              </Text>
            </View>
            <Text variant="caption" tone="success">
              −{formatMoney(amountDeduction > 0.009 ? amountDeduction : amount)}
            </Text>
          </View>
        ) : null}
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <Wallet size={14} color={colors.mutedForeground} />
            <Text variant="bodyStrong">
              {t("orderDetail.fields.totalAmount")}
            </Text>
          </View>
          <Text
            variant="bodyStrong"
            tone={pricingIncomplete ? "muted" : "default"}
          >
            {pricingIncomplete
              ? t("orderDetail.pricing.totalPending")
              : Number.isFinite(displayTotal)
                ? formatMoney(displayTotal)
                : "—"}
          </Text>
        </View>
        {showPaidTotal ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <CheckCircle2 size={14} color={colors.info} />
              <Text variant="caption" tone="primary">
                {t("tasks.driver.paidTotalLabel")}
              </Text>
            </View>
            <Text variant="caption" tone="primary">
              −{formatMoney(paid)}
            </Text>
          </View>
        ) : null}
        {showPaidCash ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <Banknote size={14} color={colors.info} />
              <Text variant="caption" tone="primary">
                {t("tasks.driver.paidCashLabel")}
              </Text>
            </View>
            <Text variant="caption" tone="primary">
              −{formatMoney(paidCash)}
            </Text>
          </View>
        ) : null}
        {showPaidClick ? (
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
              <Smartphone size={14} color={colors.info} />
              <Text variant="caption" tone="primary">
                {t("tasks.driver.paidClickLabel")}
              </Text>
            </View>
            <Text variant="caption" tone="primary">
              −{formatMoney(paidClick)}
            </Text>
          </View>
        ) : null}
        {waived > 0.009 ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="caption" tone="muted">
              {t("common.fields.waived")}
            </Text>
            <Text variant="caption" tone="muted">
              −{formatMoney(waived)}
            </Text>
          </View>
        ) : null}
        {showDue && remaining != null ? (
          <View className="flex-row items-center justify-between gap-2">
            <Text
              variant="bodyStrong"
              className="text-amber-800 dark:text-amber-300"
            >
              {t("tasks.driver.amountDue")}
            </Text>
            <Text
              variant="bodyStrong"
              className="text-amber-800 dark:text-amber-300"
            >
              {formatMoney(remaining)}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
