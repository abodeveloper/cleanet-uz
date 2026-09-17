import {
  CalendarClock,
  Check,
  PhoneCall,
  Receipt,
  Wallet,
} from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  useClickSubscriptionCheckout,
  useMySubscriptionInvoices,
  useSubscriptionStatus,
} from "@/modules/subscription";
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  Divider,
  EmptyState,
  FilterChips,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from "~/components/ui";
import {
  ClickBrandBadge,
  PaymeBrandBadge,
} from "~/components/subscription/PaymentBrandBadges";
import { useFormatDate, useLabels, useTranslation } from "~/i18n";
import { formatMoney } from "~/lib/format";
import { useThemeColors } from "~/theme/ThemeProvider";
import { cn } from "~/lib/utils";

const MONTH_OPTIONS = ["1", "3", "6", "12"] as const;
type PayMethodId = "click" | "payme";

function openContact(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return;
  if (trimmed.startsWith("+") || /^\d+$/.test(trimmed.replace(/\s/g, ""))) {
    void Linking.openURL(`tel:${trimmed.replace(/\s/g, "")}`);
    return;
  }
  const handle = trimmed.replace(/^@/, "");
  if (/^[a-zA-Z0-9_]{3,}$/.test(handle)) {
    void Linking.openURL(`https://t.me/${handle}`);
    return;
  }
  void Linking.openURL(trimmed);
}

/**
 * Korxonaning o'z obunasi: muddat, holat va to'lov tarixi.
 * Click yoqilgan bo'lsa — onlayn to'lash.
 */
export default function SubscriptionSettingsScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const colors = useThemeColors();
  const { formatDate, formatDateTime } = useFormatDate();

  const status = useSubscriptionStatus();
  const invoices = useMySubscriptionInvoices();
  const checkout = useClickSubscriptionCheckout();
  const [months, setMonths] = useState<(typeof MONTH_OPTIONS)[number]>("1");
  const [payMethod, setPayMethod] = useState<PayMethodId>("click");

  const data = status.data;
  const monthsNum = Number(months) || 1;
  const monthlyFee = data?.monthlyFee ? Number(data.monthlyFee) : 0;
  const totalAmount = monthlyFee > 0 ? monthlyFee * monthsNum : 0;

  const contactItems = [
    {
      key: "support",
      value: data?.contacts?.supportPhone,
      label: t("settings.platform.supportPhone"),
    },
    {
      key: "sales",
      value: data?.contacts?.salesPhone,
      label: t("settings.platform.salesPhone"),
    },
    {
      key: "telegram",
      value: data?.contacts?.contactTelegram,
      label: t("settings.platform.contactTelegram"),
    },
  ].filter((item) => Boolean(item.value?.trim()));

  return (
    <>
      <ScreenHeader
        title={t("subscription.tab")}
        subtitle={t("subscription.settings.contactHint")}
      />

      <Screen
        onRefresh={() => void status.refetch()}
        refreshing={status.isRefetching}
      >
        {status.isLoading ? (
          <SkeletonList count={3} />
        ) : !data ? (
          <EmptyState title={t("subscription.settings.loadFailed")} />
        ) : (
          <>
            <Card>
              <CardHeader
                title={t("common.fields.status")}
                icon={CalendarClock}
              />
              <View className="flex-row">
                <Badge
                  label={
                    labels.subscriptionStatuses.find(
                      (option) => option.value === data.status,
                    )?.label ?? data.status
                  }
                  tone={data.status === "active" ? "success" : "warning"}
                />
              </View>
              <StatRow
                label={t("subscription.fields.expiresAt")}
                value={
                  data.expiresAt
                    ? formatDate(data.expiresAt)
                    : t("subscription.unlimited")
                }
              />
              {data.daysLeft !== null ? (
                <StatRow
                  label={t("subscription.fields.period")}
                  value={
                    data.daysLeft < 0
                      ? t("subscription.expiredAgo", {
                          days: Math.abs(data.daysLeft),
                        })
                      : t("subscription.daysLeft", { days: data.daysLeft })
                  }
                  tone={data.daysLeft < 0 ? "destructive" : "default"}
                />
              ) : null}
              <StatRow
                label={t("subscription.fields.startedAt")}
                value={data.startedAt ? formatDate(data.startedAt) : "—"}
              />
            </Card>

            {data.message ? (
              <Callout tone="warning" title={data.message} />
            ) : null}

            {data.clickCheckoutAvailable ? (
              <Card className="gap-3">
                <CardHeader
                  title={t("subscription.settings.payTitle")}
                  subtitle={t("subscription.settings.payHint")}
                  icon={Wallet}
                  iconTone="primary"
                />

                <Text variant="caption" tone="muted">
                  {t("subscription.settings.payMethodTitle")}
                </Text>
                <View className="gap-2">
                  {(
                    [
                      {
                        id: "click" as const,
                        available: true,
                        badge: <ClickBrandBadge />,
                        label: t("subscription.settings.payMethodClick"),
                      },
                      {
                        id: "payme" as const,
                        available: false,
                        badge: <PaymeBrandBadge />,
                        label: t("subscription.settings.payMethodPayme"),
                      },
                    ] as const
                  ).map((method) => {
                    const selected = payMethod === method.id;
                    return (
                      <Pressable
                        key={method.id}
                        accessibilityRole="radio"
                        accessibilityLabel={method.label}
                        accessibilityState={{
                          selected,
                          disabled: !method.available,
                        }}
                        disabled={!method.available}
                        onPress={() => {
                          if (method.available) setPayMethod(method.id);
                        }}
                        className={cn(
                          "min-h-16 flex-row items-center gap-3 rounded-2xl border-2 px-3 py-3",
                          !method.available && "opacity-70",
                          method.available && selected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-card",
                        )}
                      >
                        {method.badge}
                        <View className="min-w-0 flex-1">
                          {!method.available ? (
                            <Text variant="caption" tone="muted">
                              {t("subscription.settings.payMethodSoon")}
                            </Text>
                          ) : null}
                        </View>
                        {method.available && selected ? (
                          <View className="size-6 items-center justify-center rounded-full bg-primary">
                            <Check
                              size={14}
                              color={colors.primaryForeground}
                              strokeWidth={2.5}
                            />
                          </View>
                        ) : (
                          <View className="size-6 rounded-full border-2 border-border" />
                        )}
                      </Pressable>
                    );
                  })}
                </View>

                {monthlyFee > 0 ? (
                  <StatRow
                    label={t("subscription.fields.monthlyFee")}
                    value={formatMoney(monthlyFee)}
                  />
                ) : null}
                <Text variant="caption" tone="muted">
                  {t("subscription.settings.payMonths")}
                </Text>
                <FilterChips<(typeof MONTH_OPTIONS)[number]>
                  value={months}
                  onChange={setMonths}
                  options={MONTH_OPTIONS.map((value) => ({
                    value,
                    label: t("subscription.settings.payMonthsOption", {
                      count: Number(value),
                    }),
                  }))}
                />
                <View className="rounded-2xl border border-border/50 bg-muted/40 px-4 py-3">
                  <Text variant="caption" tone="muted">
                    {t("subscription.settings.payAmount")}
                  </Text>
                  <Text variant="title" className="mt-0.5 tabular-nums">
                    {formatMoney(totalAmount)}
                  </Text>
                  {monthsNum > 1 && monthlyFee > 0 ? (
                    <Text variant="caption" tone="muted" className="mt-1">
                      {formatMoney(monthlyFee)} × {monthsNum}
                    </Text>
                  ) : null}
                </View>
                <Button
                  label={
                    checkout.isPending
                      ? t("subscription.settings.payRedirecting")
                      : t("subscription.settings.payWithClick")
                  }
                  icon={Wallet}
                  size="lg"
                  fullWidth
                  haptic="success"
                  loading={checkout.isPending}
                  disabled={totalAmount <= 0 || payMethod !== "click"}
                  onPress={() => {
                    checkout.mutate(
                      { months: monthsNum },
                      {
                        onSuccess: (res) => {
                          void Linking.openURL(res.paymentUrl);
                        },
                      },
                    );
                  }}
                />
              </Card>
            ) : null}

            {contactItems.length > 0 ? (
              <Card>
                <CardHeader
                  title={t("subscription.settings.contactTitle")}
                  subtitle={t("subscription.settings.contactHint")}
                  icon={PhoneCall}
                />
                {contactItems.map((item) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="link"
                    onPress={() => openContact(item.value!)}
                    className="py-1.5 active:opacity-70"
                  >
                    <Text variant="caption" tone="muted">
                      {item.label}
                    </Text>
                    <Text
                      variant="bodyStrong"
                      style={{ color: colors.primary }}
                    >
                      {item.value}
                    </Text>
                  </Pressable>
                ))}
              </Card>
            ) : null}

            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader
                  title={t("subscription.detail.invoices")}
                  icon={Receipt}
                />
              </View>
              {(invoices.data ?? []).length === 0 ? (
                <View className="p-4">
                  <Text variant="body" tone="muted">
                    {t("subscription.detail.noInvoices")}
                  </Text>
                </View>
              ) : (
                (invoices.data ?? []).map((invoice, index) => (
                  <View key={invoice.id}>
                    {index > 0 ? <Divider /> : null}
                    <View className="gap-1 px-4 py-3">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text variant="bodyStrong" className="flex-1">
                          {formatDate(invoice.periodStart)} —{" "}
                          {formatDate(invoice.periodEnd)}
                        </Text>
                        <Text variant="bodyStrong">
                          {formatMoney(invoice.amount)}
                        </Text>
                      </View>
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Badge
                          label={t(`subscription.methods.${invoice.method}`)}
                        />
                        <Text variant="caption" tone="muted">
                          {invoice.paidAt
                            ? formatDateTime(invoice.paidAt)
                            : "—"}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
