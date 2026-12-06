import { useEffect, useState } from "react";
import {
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

import {
  SmsBalanceHistoryCard,
  SmsBalanceTile,
} from "@/components/subscription/SmsBalanceBillingCard";
import { useSmsBillingVisible } from "@/components/subscription/useSmsBillingVisible";
import { useSmsPaidReturn } from "@/modules/sms-balance";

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

/**
 * «Sozlamalar → To'lovlar» (kalit `subscription`; 2026-12-06 gacha «Obuna») —
 * rahbar Cleanet'ga to'laydigan hamma narsa: tepada obuna va SMS balansi
 * yonma-yon, keyin obunani to'lash, SMS harakatlari, obuna to'lovlari va aloqa.
 * Maket: `docs/mockups/2026-12-06-tolovlar.html`.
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
  const smsPaid = useSmsPaidReturn();
  const smsVisible = useSmsBillingVisible() !== null;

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

      {/* Holat — obuna va SMS balansi yonma-yon (har biri bitta raqam). */}
      <div className={cn("grid gap-4", smsVisible && "md:grid-cols-2")}>
        <Card className="h-full">
          <CardContent className="flex h-full flex-col gap-1 p-5">
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                {t("subscription.tab")}
              </p>
              <StatusBadge status={data.status} labels={subscriptionStatus} />
            </div>
            <p className="text-2xl font-bold tracking-tight">
              {data.expiresAt
                ? t("subscription.settings.until", { date: formatDate(data.expiresAt) })
                : t("subscription.unlimited")}
            </p>
            <p className="text-xs text-muted-foreground">
              {[
                daysHint,
                monthlyFee > 0
                  ? t("subscription.settings.feeLine", { fee: formatMoney(monthlyFee) })
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </CardContent>
        </Card>
        {smsVisible ? <SmsBalanceTile /> : null}
      </div>

      {data.message ? <InfoCallout tone="warning">{data.message}</InfoCallout> : null}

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

      {/* SMS harakatlari — shu oy sarfi bilan; faqat shu sahifada. */}
      <SmsBalanceHistoryCard paid={smsPaid} />

      {/* Obuna to'lovlari */}
      <Card>
        <SectionHeader
          icon={Receipt}
          title={t("subscription.settings.invoicesTitle")}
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

    </div>
  );
}
