import { useState } from "react";
import {
  Banknote,
  CreditCard,
  Landmark,
  Smartphone,
  Wallet,
  type LucideIcon,
  ArrowDownUp,
} from "lucide-react";
import { PageHeader, LoadingState } from "@/components/common";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/common/DateRangeFilter";
import { SectionHeading } from "@/pages/dashboard/_components";
import { Card, CardContent } from "@/components/ui/card";
import { useCashFlowReport, type CashFlowAccount } from "@/modules/reports";
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useLabels } from "@/i18n/useLabels";

const CASH_FLOW_ACCOUNTS: Record<CashFlowAccount, { icon: LucideIcon; tone: string }> = {
  cash: { icon: Banknote, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/12 dark:text-emerald-400" },
  click: { icon: Smartphone, tone: "bg-sky-100 text-sky-700 dark:bg-sky-400/12 dark:text-sky-400" },
  rahmat: { icon: Smartphone, tone: "bg-sky-100 text-sky-700 dark:bg-sky-400/12 dark:text-sky-400" },
  bank: { icon: Landmark, tone: "bg-primary/10 text-primary" },
  card: { icon: CreditCard, tone: "bg-violet-100 text-violet-700 dark:bg-violet-400/12 dark:text-violet-400" },
};

/**
 * «Pul harakati» (`/reports/cash-flow`, faqat rahbar) — ДДС: pul qayerdan
 * keldi, nimaga ketdi va hisoblarda qancha qoldi.
 *
 * Ilgari bu «Foyda va zarar» sahifasining o'rtasida, diagrammalar orasida
 * ko'milib turardi. Ikki hisobot ikki xil savolga javob beradi: foyda —
 * «ishimiz daromadlimi?», pul harakati — «pul qayerga ketdi?». Bitta
 * uzun lentada ular bir-biriga aralashardi.
 */
export function ReportsCashFlowPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateRangeValue>({ period: "thisMonth", dateFrom: "", dateTo: "" });
  const { data: cashFlow, isLoading } = useCashFlowReport(range);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("nav.reportsCashFlow")}
        description={t("reports.finance.cashFlowCat.pageDescription")}
        icon={ArrowDownUp}
        action={<DateRangeFilter value={range} onChange={setRange} variant="solid" />}
      />
      {isLoading || !cashFlow ? (
        <LoadingState kind="data" />
      ) : (
        <>
          <CashFlowCategories inflows={cashFlow.inflows} outflows={cashFlow.outflows} />

          {(
            <div className="space-y-3">
              <SectionHeading>
                {t("reports.finance.cashFlowCat.byAccount")}
              </SectionHeading>
              <p className="text-sm text-muted-foreground">
                {t("reports.finance.cashFlowNote")}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {/* Naqd doim; Click/bank/karta — faqat pul tekkan bo'lsa.
                    «Kassalar»da ular ham KERAK BO'LGANDA ochiladi; bu yerda
                    nol to'rtta karta korxonada yo'q hisoblarni bor qilib
                    ko'rsatardi. */}
                {cashFlow.accounts
                  .filter(
                    (acc) =>
                      acc.account === "cash" ||
                      [acc.opening, acc.inflow, acc.outflow, acc.closing].some(
                        (v) => Math.abs(Number(v)) >= 0.01,
                      ),
                  )
                  .map((acc) => {
                  const meta = CASH_FLOW_ACCOUNTS[acc.account] ?? {
                    icon: Wallet,
                    tone: "bg-muted text-muted-foreground"};
                  const Icon = meta.icon;
                  const inflow = Number(acc.inflow);
                  const outflow = Number(acc.outflow);
                  return (
                    <Card key={acc.account} className="overflow-hidden">
                      <CardContent className="flex h-full flex-col p-3.5 sm:p-4">
                        <div className="flex items-start gap-3">
                          <div
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-lg",
                              meta.tone,
                            )}
                          >
                            <Icon className="size-4" strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-muted-foreground">
                              {t(`finance.ledger.account.${acc.account}`)}
                            </p>
                            <p className="mt-0.5 truncate text-lg font-semibold tabular-nums tracking-tight">
                              {formatMoney(acc.closing)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 space-y-1.5 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("reports.finance.cashFlowOpening")}
                            </span>
                            <span className="tabular-nums text-foreground/80">
                              {formatMoney(acc.opening)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("reports.finance.cashFlowInflow")}
                            </span>
                            <span
                              className={cn(
                                "tabular-nums font-medium",
                                inflow > 0
                                  ? "text-teal-700 dark:text-teal-400"
                                  : "text-muted-foreground/70",
                              )}
                            >
                              {inflow > 0 ? "+" : ""}
                              {formatMoney(acc.inflow)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted-foreground">
                              {t("reports.finance.cashFlowOutflow")}
                            </span>
                            <span
                              className={cn(
                                "tabular-nums font-medium",
                                outflow > 0
                                  ? "text-rose-700/90 dark:text-rose-400"
                                  : "text-muted-foreground/70",
                              )}
                            >
                              {outflow > 0 ? "−" : ""}
                              {formatMoney(acc.outflow)}
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

        </>
      )}
    </div>
  );
}

/**
 * Pul harakati TOIFALAR bo'yicha (ДДС): qayerdan keldi / nimaga ketdi.
 * Hisob kesimi (naqd, bank) «pul nimaga ketdi?» degan savolga javob
 * bermasdi — rahbar ko'radigan asosiy hisobot shu.
 */
function CashFlowCategories({
  inflows,
  outflows,
}: {
  inflows: { key: string; amount: string }[];
  outflows: { key: string; amount: string }[];
}) {
  const { t } = useTranslation();
  const { expenseCategories } = useLabels();
  const label = (key: string) =>
    key.startsWith("expense:")
      ? (expenseCategories.find((c) => c.value === key.slice(8))?.label ?? key.slice(8))
      : t(`reports.finance.cashFlowCat.flow.${key}`);
  const column = (title: string, rows: { key: string; amount: string }[], tone: "in" | "out") => {
    const total = rows.reduce((s, r) => s + Number(r.amount), 0);
    return (
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2">
          <p className="text-sm font-semibold">{title}</p>
          <p
            className={cn(
              "text-base font-bold tabular-nums",
              tone === "in" ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400",
            )}
          >
            {total > 0.005 ? `${tone === "in" ? "+" : "−"}${formatMoney(total)}` : formatMoney(0)}
          </p>
        </div>
        {rows.length ? (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.key} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>{label(r.key)}</span>
                  <span className="font-medium tabular-nums">{formatMoney(r.amount)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn("h-full rounded-full", tone === "in" ? "bg-emerald-500/70" : "bg-red-500/60")}
                    style={{ width: `${total > 0 ? Math.max(2, (Number(r.amount) / total) * 100) : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t("reports.finance.cashFlowCat.empty")}</p>
        )}
      </div>
    );
  };
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div>
          <h3 className="text-base font-semibold">{t("reports.finance.cashFlowCat.byCategory")}</h3>
          <p className="text-sm text-muted-foreground">{t("reports.finance.cashFlowCat.byCategoryNote")}</p>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {column(t("reports.finance.cashFlowCat.inTitle"), inflows, "in")}
          {column(t("reports.finance.cashFlowCat.outTitle"), outflows, "out")}
        </div>
      </CardContent>
    </Card>
  );
}
