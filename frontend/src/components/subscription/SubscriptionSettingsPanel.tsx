import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Phone,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  ErrorAlert,
  InfoCallout,
  LoadingState,
  SectionHeader,
} from "@/components/common";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useClickPaymentReturn,
  useClickSubscriptionCheckout,
  useMySubscriptionInvoices,
  useSubscriptionStatus,
} from "@/modules/subscription";
import { useFormatDate, useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";
import { formatMoney } from "@/lib/number-format";
import { telHref, telegramHref } from "@/lib/platform-contacts";
import { cn } from "@/lib/utils";
import {
  ClickLogo,
  PaymeLogo,
} from "@/components/subscription/payment-method-logos";
import {
  SubscriptionPayMethodPicker,
  type SubscriptionPayMethodId,
} from "@/components/subscription/SubscriptionPayMethodPicker";

import { SmsBalanceBillingCard } from "@/components/subscription/SmsBalanceBillingCard";

const MONTH_OPTIONS = [1, 3, 6, 12] as const;

/**
 * Click to'lov sahifasidan qaytganini URL dan o'qiydi va parametrni
 * DARHOL tozalaydi — sahifa yangilanganda «to'lov tasdiqlanmoqda» qayta
 * chiqib, allaqachon tugagan ishni takrorlagandek ko'rsatardi.
 */
function useClickReturnFlag(): boolean {
  const [returned] = useState(
    () => new URLSearchParams(window.location.search).get("paid") === "1",
  );

  useEffect(() => {
    if (!returned) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("paid");
    window.history.replaceState(null, "", url.toString());
  }, [returned]);

  return returned;
}

function MetaItem({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-base font-semibold tracking-tight text-foreground">
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * «Sozlamalar → Obuna» — korxona rahbari uchun.
 * Holat, Click to‘lov va to‘lovlar tarixi.
 */
export function SubscriptionSettingsPanel() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { subscriptionStatus } = useLabels();
  const { data, isLoading, isError } = useSubscriptionStatus();
  const { data: invoices } = useMySubscriptionInvoices();
  const checkout = useClickSubscriptionCheckout();
  const [months, setMonths] = useState<(typeof MONTH_OPTIONS)[number]>(1);
  const [payMethod, setPayMethod] = useState<SubscriptionPayMethodId>("click");
  const clickReturn = useClickPaymentReturn(useClickReturnFlag());

  if (isLoading) return <LoadingState kind="data" />;

  if (isError || !data) {
    return <ErrorAlert message={t("subscription.settings.loadFailed")} />;
  }

  const monthlyFee = data.monthlyFee ? Number(data.monthlyFee) : 0;
  const totalAmount = monthlyFee > 0 ? monthlyFee * months : 0;

  const daysHint =
    data.daysLeft === null
      ? null
      : data.daysLeft < 0
        ? t("subscription.expiredAgo", { days: Math.abs(data.daysLeft) })
        : t("subscription.daysLeft", { days: data.daysLeft });

  const contacts = [
    data.contacts.supportPhone
      ? {
          key: "support",
          href: telHref(data.contacts.supportPhone),
          icon: Phone,
          label: data.contacts.supportPhone,
        }
      : null,
    data.contacts.salesPhone
      ? {
          key: "sales",
          href: telHref(data.contacts.salesPhone),
          icon: Phone,
          label: data.contacts.salesPhone,
        }
      : null,
    data.contacts.contactTelegram
      ? {
          key: "tg",
          href: telegramHref(data.contacts.contactTelegram),
          icon: MessageCircle,
          label: data.contacts.contactTelegram,
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    href: string;
    icon: typeof Phone;
    label: string;
  }>;

  const handlePay = () => {
    checkout.mutate(
      { months },
      {
        onSuccess: (res) => {
          window.location.href = res.paymentUrl;
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      {/* Click'dan qaytish — to'lov tasdig'i webhook bilan keladi, darhol emas */}
      {clickReturn === "pending" ? (
        <InfoCallout
          tone="primary"
          icon={Loader2}
          title={t("subscription.settings.clickPendingTitle")}
        >
          {t("subscription.settings.clickPendingHint")}
        </InfoCallout>
      ) : null}
      {clickReturn === "confirmed" ? (
        <InfoCallout
          tone="primary"
          icon={CheckCircle2}
          title={t("subscription.settings.clickConfirmedTitle")}
        >
          {t("subscription.settings.clickConfirmedHint")}
        </InfoCallout>
      ) : null}
      {clickReturn === "timeout" ? (
        <InfoCallout
          tone="warning"
          title={t("subscription.settings.clickTimeoutTitle")}
        >
          {t("subscription.settings.clickTimeoutHint")}
        </InfoCallout>
      ) : null}

      {/* Holat */}
      <Card>
        <SectionHeader
          icon={CalendarClock}
          title={t("subscription.tab")}
          description={t("subscription.settings.statusDescription")}
          action={
            <StatusBadge status={data.status} labels={subscriptionStatus} />
          }
        />
        <CardContent className="space-y-6">
          <div className="grid gap-8 sm:grid-cols-3">
            <MetaItem
              label={t("subscription.fields.expiresAt")}
              value={
                data.expiresAt
                  ? formatDate(data.expiresAt)
                  : t("subscription.unlimited")
              }
              hint={daysHint}
            />
            <MetaItem
              label={t("subscription.fields.startedAt")}
              value={data.startedAt ? formatDate(data.startedAt) : "—"}
            />
            <MetaItem
              label={t("subscription.fields.monthlyFee")}
              value={monthlyFee > 0 ? formatMoney(monthlyFee) : "—"}
            />
          </div>

          {data.message ? (
            <>
              <Separator />
              <InfoCallout tone="warning">{data.message}</InfoCallout>
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* To‘lov — usullar logolari bilan */}
      {data.clickCheckoutAvailable && (
        <Card>
          <SectionHeader
            icon={Wallet}
            title={t("subscription.settings.payTitle")}
            description={t("subscription.settings.payHint")}
          />
          <CardContent className="space-y-8">
            <SubscriptionPayMethodPicker
              groupLabel={t("subscription.settings.payMethodTitle")}
              value={payMethod}
              onChange={setPayMethod}
              methods={[
                {
                  id: "click",
                  label: t("subscription.settings.payMethodClick"),
                  logo: <ClickLogo />,
                  available: true,
                },
                {
                  id: "payme",
                  label: t("subscription.settings.payMethodPayme"),
                  logo: <PaymeLogo />,
                  available: false,
                  soonLabel: t("subscription.settings.payMethodSoon"),
                },
              ]}
            />

            <div className="space-y-3">
              <p className="text-sm font-medium text-foreground">
                {t("subscription.settings.payMonths")}
              </p>
              <div
                role="radiogroup"
                aria-label={t("subscription.settings.payMonths")}
                className="flex flex-wrap gap-2"
              >
                {MONTH_OPTIONS.map((m) => {
                  const active = months === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setMonths(m)}
                      className={cn(
                        "min-w-20 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                      )}
                    >
                      {t("subscription.settings.payMonthsOption", { count: m })}
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t("subscription.settings.payAmount")}
                </p>
                <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {formatMoney(totalAmount)}
                </p>
                {months > 1 && monthlyFee > 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {formatMoney(monthlyFee)} × {months}
                  </p>
                ) : null}
              </div>

              <Button
                type="button"
                size="lg"
                className="w-full sm:w-auto sm:min-w-52"
                onClick={handlePay}
                disabled={
                  checkout.isPending ||
                  totalAmount <= 0 ||
                  payMethod !== "click"
                }
              >
                {checkout.isPending
                  ? t("subscription.settings.payRedirecting")
                  : t("subscription.settings.payWithClick")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Aloqa */}
      {contacts.length > 0 && (
        <Card>
          <SectionHeader
            icon={Phone}
            title={t("subscription.settings.contactTitle")}
            description={t("subscription.settings.contactHint")}
          />
          <CardContent className="divide-y divide-border/60 p-0">
            {contacts.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.key}
                  href={item.href}
                  className="flex items-center gap-3 px-6 py-4 transition-colors hover:bg-muted/40"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-4" strokeWidth={1.75} />
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    {item.label}
                  </span>
                </a>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Tarix */}
      <Card>
        <SectionHeader
          icon={Receipt}
          title={t("subscription.detail.invoices")}
          description={t("subscription.settings.invoicesDescription")}
        />
        {!invoices || invoices.length === 0 ? (
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {t("subscription.detail.noInvoices")}
            </p>
          </CardContent>
        ) : (
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-6">
                    {t("subscription.fields.period")}
                  </TableHead>
                  <TableHead>{t("subscription.fields.amount")}</TableHead>
                  <TableHead>{t("common.fields.paymentMethod")}</TableHead>
                  <TableHead className="px-6">
                    {t("subscription.fields.paidAt")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="whitespace-nowrap px-6 text-sm">
                      {formatDate(invoice.periodStart)} —{" "}
                      {formatDate(invoice.periodEnd)}
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">
                      {formatMoney(invoice.amount)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="muted">
                        {t(`subscription.methods.${invoice.method}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-6 text-sm text-muted-foreground">
                      {invoice.paidAt ? formatDateTime(invoice.paidAt) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>

      {/* SMS balansi — Cleanet'ga oldindan to'lov; obuna bloklaridan keyin. */}
      <SmsBalanceBillingCard />
    </div>
  );
}
