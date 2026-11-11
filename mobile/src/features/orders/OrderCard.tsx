import { useRouter } from "expo-router";
import {
  Banknote,
  CalendarCheck,
  CalendarClock,
  HelpCircle,
  Inbox,
  Package,
  PackagePlus,
  RefreshCw,
  Timer,
  Truck,
  Zap,
} from "lucide-react-native";
import { View } from "react-native";
import {
  resolveOrderPaymentDisplay,
  resolveOrderPaymentCaption,
  type Order,
  type OrderPaymentCaption,
} from "@/modules/orders";
import { resolveDeadlineDisplayLines } from "@/modules/orders/utils/order-deadline-display";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import { OrderHighlightStrip } from "./OrderHighlightStrip";
import { useFormatDate, useOrderStatusLabel, useTranslation } from "~/i18n";
import { formatMoney } from "~/lib/format";
import { resolveIntakeIntent, type IntakeIntent } from "~/lib/intake-intent";
import { cn } from "~/lib/utils";
import { Badge, Card, Text, statusTone } from "~/components/ui";
import { useThemeColors } from "~/theme/ThemeProvider";

/**
 * Buyurtma kartasi — mobil ro'yxatning asosiy birligi.
 * Jadval ustunlari o'rniga ierarxiya: raqam va mijoz tepada, pul o'ngda,
 * holat va ogohlantirishlar pastda. Ekranga 4-5 tasi sig'adi.
 */
/** Qabul niyati ikonkalari — web `OrderAttentionCell` bilan bir xil. */
const INTENT_ICON: Record<IntakeIntent, typeof PackagePlus> = {
  pickup: PackagePlus,
  rework: RefreshCw,
  storage: Inbox,
  reschedule: Truck,
  customer: PackagePlus,
  unknown: HelpCircle,
};

function paymentCaptionText(
  caption: OrderPaymentCaption,
  t: (key: string) => string,
  money: (value: number) => string,
): { text: string; tone: "destructive" | "success" | "muted" } {
  if (caption.kind === "due") {
    return {
      text: `${t("common.fields.remaining")}: ${money(caption.remaining)}`,
      tone: "destructive",
    };
  }
  if (caption.kind === "paid") {
    return { text: t("orders.payment.settled"), tone: "success" };
  }
  if (caption.kind === "waived") {
    return { text: t("common.fields.waived"), tone: "muted" };
  }
  return { text: t("orders.payment.unpriced"), tone: "muted" };
}

export function OrderCard({ order }: { order: Order }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const { formatDateTime } = useFormatDate();
  const statusLabel = useOrderStatusLabel();

  const payment = resolveOrderPaymentDisplay(order);
  const isExpress = order.orderType === "express";
  const cardTone = resolveOrderHighlightTone({
    orderType: order.orderType,
    isUrgent: order.isUrgent,
    status: order.status,
  });
  const progress = order.itemProgress;

  /*
   * «E'tibor» — web jadvalidagi alohida ustun. Mobilda kartaning pastki
   * qatoriga tushadi: nima uchun ushlab turibdi va qaysi usulda qancha pul
   * kassa tasdig'ini kutyapti.
   */
  const intent =
    order.status === "pending_intake"
      ? (resolveIntakeIntent(order.intakeReason, order.intakeDisposition) ??
        "unknown")
      : null;
  const IntentIcon = intent ? INTENT_ICON[intent] : null;

  const pending = {
    cash: Number(order.pendingCashAmount ?? 0),
    click: Number(order.pendingClickAmount ?? 0),
  };
  const pendingRows = (["cash", "click"] as const).filter(
    (method) => pending[method] > 0,
  );
  const caption = paymentCaptionText(
    resolveOrderPaymentCaption(payment),
    t,
    formatMoney,
  );

  return (
    <Card onPress={() => router.push(`/orders/${order.id}`)} tone={cardTone}>
      <OrderHighlightStrip
        orderType={order.orderType}
        isUrgent={order.isUrgent}
        status={order.status}
        urgentReason={order.urgentReason}
      />
      <View className="flex-row items-start gap-3">
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text variant="subheading">#{order.orderNumber}</Text>
            {isExpress && cardTone !== "destructive" ? (
              <Zap size={14} color={colors.warning} />
            ) : null}
            {order.fulfillmentMode === "on_site" ? (
              <Badge label={t("fulfillmentMode.short.on_site")} tone="info" />
            ) : null}
          </View>
          <Text variant="body" numberOfLines={1}>
            {order.customer?.fullName ?? "—"}
          </Text>
          {(() => {
            const lines = resolveDeadlineDisplayLines(order);
            if (!lines.length) {
              return (
                <Text variant="caption" tone="muted">
                  {formatDateTime(order.createdAt)}
                </Text>
              );
            }
            const hasDelivery = lines.some(
              (l) =>
                l.kind === "delivery" || l.kind === "delivered" || l.kind === "ready",
            );
            return (
              <View className="mt-0.5 gap-1.5">
                {lines.map((line) => {
                  const label =
                    line.kind === "visit"
                      ? t("tasks.fields.visitAt")
                      : line.kind === "delivery"
                        ? t("orderDeadline.listDelivery")
                        : line.kind === "delivered"
                          ? t("orderDeadline.listDelivered")
                          : line.kind === "ready"
                            ? t("orderDeadline.listReady")
                            : t("orderDeadline.listPromise");
                  const secondary = line.kind === "promise" && hasDelivery;
                  const Icon =
                    line.kind === "delivery" ||
                    line.kind === "delivered" ||
                    line.kind === "ready"
                      ? CalendarCheck
                      : line.kind === "visit"
                        ? CalendarClock
                        : Timer;
                  const iconColor = secondary
                    ? colors.mutedForeground
                    : line.kind === "promise"
                      ? colors.destructive
                      : line.kind === "delivered"
                        ? colors.success
                        : colors.info;
                  return (
                    <View
                      key={line.kind}
                      className={cn(
                        "flex-row items-center gap-1.5",
                        secondary && "opacity-80",
                      )}
                    >
                      <View
                        className={cn(
                          "h-5 w-5 items-center justify-center rounded-md",
                          secondary ? "bg-muted" : "bg-info/10",
                          line.kind === "promise" &&
                            !secondary &&
                            "bg-destructive/10",
                          line.kind === "delivered" && "bg-success/10",
                        )}
                      >
                        <Icon size={12} color={iconColor} />
                      </View>
                      <Text
                        variant="caption"
                        tone={secondary ? "muted" : undefined}
                        numberOfLines={1}
                        className="min-w-0 flex-1"
                      >
                        {label} · {formatDateTime(line.at)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            );
          })()}
        </View>

        <View className="items-end gap-1">
          <Text variant="subheading">{formatMoney(payment.total)}</Text>
          <Text variant="caption" tone={caption.tone}>
            {caption.text}
          </Text>
        </View>
      </View>

      <View className="mt-3 flex-row flex-wrap items-center gap-2">
        <Badge
          label={statusLabel(order.status, order.fulfillmentMode)}
          tone={statusTone(order.status)}
        />
        {progress && progress.total > 0 ? (
          <Badge
            label={`${progress.packaged}/${progress.total}`}
            icon={Package}
          />
        ) : null}
        {intent && IntentIcon ? (
          <Badge
            label={t(`tasks.intake.intent.${intent}`)}
            tone="warning"
            icon={IntentIcon}
          />
        ) : null}
      </View>

      {pendingRows.length > 0 ? (
        <View className="mt-2 gap-1 rounded-lg bg-warning/10 px-3 py-2">
          <View className="flex-row items-center gap-1.5">
            <Banknote size={13} color={colors.warning} />
            <Text variant="caption" tone="warning">
              {t("orders.pendingConfirmation")}
            </Text>
          </View>
          {pendingRows.map((method) => (
            <View key={method} className="flex-row justify-between">
              <Text variant="caption" tone="muted">
                {t(`payment.${method}`)}
              </Text>
              <Text variant="caption">{formatMoney(pending[method])}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
