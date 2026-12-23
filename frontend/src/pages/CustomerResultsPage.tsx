import { lowerFirst } from "@/modules/text/join-text";
import { createContext, useContext, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ChartColumn,
  Clock3,
  MessagesSquare,
  Star,
  UserPlus,
  Percent,
  Wallet,
} from "lucide-react";
import { PageHeader, LoadingState, EmptyState } from "@/components/common";
import {
  DateRangeFilter,
  type DateRangeValue,
} from "@/components/common/DateRangeFilter";
import { UserAvatar } from "@/components/common/UserAvatar";
import { ChangePill } from "@/components/insights/ChangePill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MetricCard } from "@/pages/dashboard/_components";
import { useTranslation, useFormatDate } from "@/i18n";
import { Sparkline } from "@/components/insights/Sparkline";
import { WeeklyLeadsChart } from "@/components/customer-results/WeeklyLeadsChart";
import { minutesText } from "@/components/customer-results/minutes-text";
import { formatMoney, formatNumber, cn } from "@/lib/utils";
import {
  useLeadResultsReport,
  type LeadResultsReport,
} from "@/modules/reports";

const K = "customerResults";

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : null;

/**
 * Ixcham kartalar to'ri: kompyuterda 3 ustun (6 bo'lakli to'rda har karta 2
 * bo'lak), planshetda 2. Oxirgi qator to'lmasa, undagi kartalar qolgan joyni
 * teng bo'lishadi — yolg'iz karta chetda qolmaydi.
 */
const COMPACT_GRID = cn(
  "grid gap-5 md:grid-cols-2 xl:grid-cols-6 xl:*:col-span-2",
  "md:max-xl:[&>*:last-child:nth-child(odd)]:col-span-2",
  "xl:[&>*:last-child:nth-child(3n+1)]:col-span-6",
  "xl:[&>*:last-child:nth-child(3n+2)]:col-span-3",
  "xl:[&>*:nth-last-child(2):nth-child(3n+1)]:col-span-3",
);

/** Ixcham to'r ichidami — bo'lim kartasi qisqa ko'rinishda chiziladi. */
const CompactCtx = createContext(false);

/**
 * Bo'lim: savol + xulosa jumlasi, ostida isboti. Ixcham to'r ichida
 * (2026-11-22, chizma bo'yicha) — savol, xulosa va kichik ko'rsatkich
 * (`compact`), «Batafsil →» to'liq bo'limni yon panelda ochadi
 * (yoki `moreHref` sahifasiga olib boradi).
 */
export function Section({
  question,
  verdict,
  children,
  className,
  compact,
  moreHref,
  moreLabel,
}: {
  question: string;
  verdict?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  compact?: React.ReactNode;
  moreHref?: string;
  moreLabel?: string;
}) {
  const { t } = useTranslation();
  const inGrid = useContext(CompactCtx);
  const [open, setOpen] = useState(false);
  if (inGrid && compact !== undefined) {
    const label = moreLabel ?? t(`${K}.more`);
    return (
      <Card className={cn("h-full", className)}>
        <CardContent className="flex h-full flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-semibold">{question}</h2>
            {moreHref ? (
              <Link
                to={moreHref}
                className="shrink-0 text-sm font-medium text-primary hover:underline"
              >
                {label} →
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="shrink-0 text-sm font-medium text-primary hover:underline"
              >
                {label} →
              </button>
            )}
          </div>
          {verdict ? (
            <p className="text-sm leading-relaxed text-foreground/80">{verdict}</p>
          ) : null}
          <div className="mt-auto">{compact}</div>
        </CardContent>
        {moreHref ? null : (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent
              side="right"
              className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-3xl"
            >
              <div className="space-y-4 p-6">
                <div className="space-y-1 pr-8">
                  <SheetTitle className="text-lg font-semibold">{question}</SheetTitle>
                  {verdict ? (
                    <SheetDescription className="text-sm leading-relaxed text-foreground/80">
                      {verdict}
                    </SheetDescription>
                  ) : null}
                </div>
                {children}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </Card>
    );
  }
  return (
    <Card className={className}>
      <CardContent className="space-y-4 p-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{question}</h2>
          {verdict ? (
            <p className="text-sm leading-relaxed text-foreground/80">
              {verdict}
            </p>
          ) : null}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/** Ixcham kartadagi qator: nom, chiziq, qiymat. */
function MiniRow({
  label,
  value,
  share,
  barClass,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  share: number;
  barClass?: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(2.5rem,1fr)_auto] items-center gap-3 text-sm">
      <span className="truncate" title={typeof label === "string" ? label : undefined}>{label}</span>
      <Bar value={share} className={barClass} />
      <span className="text-right tabular-nums">{value}</span>
    </div>
  );
}

/** Gorizontal chiziq — ulush. */
export function Bar({ value, className }: { value: number; className?: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted">
      <span
        className={cn("block h-full rounded-full bg-primary", className)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </span>
  );
}

/** Karta osti: o'tgan davr bilan farq va davr ichidagi kunlik yo'nalish. */
function withSpark(change: React.ReactNode, values: Array<number | null>) {
  const known = values.filter((v) => v != null).length;
  if (!change && known < 2) return undefined;
  return (
    <div className="space-y-2 pt-1">
      {change ? <div>{change}</div> : null}
      {known >= 2 ? <Sparkline values={values} /> : null}
    </div>
  );
}

/**
 * «Mijozlar bilan ishlash → Natijalar» (2026-11-21, rahbar bilan
 * kelishilgan chizma bo'yicha). Rahbarning olti savoli — har bo'lim avval
 * XULOSANI so'z bilan aytadi, raqamlar uning isboti. Avvalgi «Hisobotlar →
 * Mijozlar» sahifasi (voronka, segment, qarz, baho aralash) shu yerga
 * almashtirilgan; qarz — «Moliya → Qarzdorlar» da.
 */
export function CustomerResultsPage() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateRangeValue>({
    period: "thisMonth",
    dateFrom: "",
    dateTo: "",
  });
  const { data, isLoading } = useLeadResultsReport(range);

  return (
    <div>
      <PageHeader
        title={t(`${K}.title`)}
        description={t(`${K}.description`)}
        icon={ChartColumn}
        action={
          <DateRangeFilter value={range} onChange={setRange} variant="solid" />
        }
      />
      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : data.summary.requests === 0 &&
        data.ratings.count === 0 &&
        !data.lapsed.total ? (
        <EmptyState
          title={t(`${K}.empty.title`)}
          description={t(`${K}.empty.description`)}
        />
      ) : (
        <div className="space-y-5">
          <SummarySection data={data} />
          <WeeklySection data={data} />
          {/* Ixcham kartalar (chizma bo'yicha): har biri savol, bitta jumla
              xulosa va kichik ko'rsatkich; to'liq bo'lim — «Batafsil →». */}
          {/* Bitta to'r: ma'lumoti yo'q bo'lim `null` qaytaradi, shuning uchun
              oxirgi qatordagi yolg'iz karta(lar) qator bo'yi cho'ziladi — avval
              ikki alohida to'rda yarim/uchdan bir karta yolg'iz qolib, o'ngda
              bo'sh joy qolardi (2026-12-01). */}
          <CompactCtx.Provider value>
            <div className={COMPACT_GRID}>
              <ChannelsSection data={data} />
              <OperatorsSection data={data} />
              <SpeedSection data={data} />
              <ReasonsSection data={data} />
              <CohortSection data={data} />
              <WinbackSection data={data} />
              <FunnelSection data={data} />
              <RatingsSection data={data} />
            </div>
          </CompactCtx.Provider>
        </div>
      )}
    </div>
  );
}

function SummarySection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const s = data.summary;
  const p = data.previous;
  const rate = pct(s.converted, s.requests);
  const prevRate = pct(p.converted, p.requests);
  const top = data.declineReasons[0];
  const diff = rate != null && prevRate != null ? rate - prevRate : null;
  // O'tgan davr bo'sh bo'lsa har kartada «ma'lumot kam» takrorlanmaydi —
  // bitta qator aytadi.
  const hasPrev = p.requests > 0 || p.newCustomers > 0;
  const cmp = (node: React.ReactNode) => (hasPrev ? node : undefined);
  const verdict =
    s.requests === 0
      ? t(`${K}.summary.none`)
      : [
          t(`${K}.summary.verdict`, {
            requests: s.requests,
            converted: s.converted,
            rate: rate ?? 0,
          }),
          diff == null
            ? null
            : diff > 0
              ? t(`${K}.summary.better`, { count: diff })
              : diff < 0
                ? t(`${K}.summary.worse`, { count: -diff })
                : t(`${K}.summary.same`),
          top
            ? t(`${K}.summary.topReason`, {
                reason: t(`orderRequests.declineReasons.${top.reason}`),
                count: top.count,
              })
            : null,
        ]
          .filter(Boolean)
          .join(" ");
  return (
    <Section question={t(`${K}.summary.question`)} verdict={verdict}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard
          label={t(`${K}.summary.requests`)}
          value={formatNumber(s.requests)}
          icon={MessagesSquare}
          sub={withSpark(
            cmp(<ChangePill cur={s.requests} prev={p.requests} higherIsBetter />),
            data.daily.map((d) => d.requests),
          )}
        />
        <MetricCard
          label={t(`${K}.summary.rate`)}
          value={rate == null ? "—" : `${rate}%`}
          icon={Percent}
          sub={withSpark(
            cmp(
              <ChangePill
                cur={rate}
                prev={prevRate}
                higherIsBetter
                kind="points"
              />,
            ),
            data.daily.map((d) =>
              d.requests >= 2 ? Math.round((d.converted / d.requests) * 100) : null,
            ),
          )}
        />
        <MetricCard
          label={t(`${K}.summary.revenue`)}
          value={formatMoney(data.revenue.current)}
          icon={Wallet}
          hint={t(`${K}.summary.revenueHint`)}
          sub={withSpark(
            cmp(
              <ChangePill
                cur={data.revenue.current}
                prev={data.revenue.previous}
                higherIsBetter
              />,
            ),
            data.daily.map((d) => d.revenue),
          )}
        />
        <MetricCard
          label={t(`${K}.summary.firstReply`)}
          value={minutesText(s.medianFirstContactMin, t)}
          icon={Clock3}
          hint={t("reports.leadFunnel.speedHint")}
          sub={withSpark(
            cmp(
              <ChangePill
                cur={s.medianFirstContactMin}
                prev={p.medianFirstContactMin}
                higherIsBetter={false}
              />,
            ),
            data.daily.map((d) => d.firstContactMin),
          )}
        />
        <MetricCard
          label={t(`${K}.summary.newCustomers`)}
          value={formatNumber(s.newCustomers)}
          icon={UserPlus}
          hint={t(`${K}.summary.newCustomersHint`)}
          sub={cmp(
            <ChangePill
              cur={s.newCustomers}
              prev={p.newCustomers}
              higherIsBetter
            />,
          )}
        />
      </div>
      {hasPrev ? null : (
        <p className="text-xs text-muted-foreground">
          {t(`${K}.summary.noPrev`)}
        </p>
      )}
    </Section>
  );
}

function FunnelSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const s = data.summary;
  if (s.requests === 0) return null;
  const np = data.newPeople;
  const rp = data.returningPeople;
  const newRate = pct(np.converted, np.total);
  const retRate = pct(rp.converted, rp.total);
  const steps = [
    { key: "came", count: s.requests, op: "opacity-35" },
    { key: "talked", count: s.contacted, op: "opacity-60" },
    { key: "ordered", count: s.converted, op: "" },
  ];
  return (
    <Section
      question={t(`${K}.funnel.question`)}
      compact={
        <div className="grid grid-cols-3 gap-2 text-center">
          {steps.map((st) => (
            <div key={st.key} className="rounded-lg bg-muted/60 px-2 py-2.5">
              <div className="text-xl font-semibold tabular-nums">{st.count}</div>
              <div className="text-xs text-muted-foreground">{t(`${K}.funnel.${st.key}`)}</div>
            </div>
          ))}
        </div>
      }
      verdict={
        newRate != null && retRate != null
          ? t(`${K}.funnel.verdict`, { newRate, retRate })
          : t(`${K}.funnel.verdictShort`, {
              rate: pct(s.converted, s.contacted) ?? 0,
            })
      }
    >
      <div className="space-y-2.5">
        {steps.map((st) => {
          const share = pct(st.count, s.requests) ?? 0;
          return (
            <div
              key={st.key}
              className="grid grid-cols-[9rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm"
            >
              <span>{t(`${K}.funnel.${st.key}`)}</span>
              <span className="block h-7 overflow-hidden rounded-lg bg-muted">
                <span
                  className={cn("block h-full rounded-lg bg-primary", st.op)}
                  style={{ width: `${share}%` }}
                />
              </span>
              <span className="text-right tabular-nums">
                <b>{formatNumber(st.count)}</b>
                {st.key !== "came" ? (
                  <span className="text-muted-foreground"> ({share}%)</span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border px-4 py-3 text-sm">
          {t(`${K}.funnel.newPeople`, {
            total: np.total,
            converted: np.converted,
            rate: newRate ?? 0,
          })}
        </div>
        <div className="rounded-lg border border-border px-4 py-3 text-sm">
          {t(`${K}.funnel.returning`, {
            total: rp.total,
            converted: rp.converted,
            rate: retRate ?? 0,
          })}
        </div>
      </div>
      {data.otherMatters > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t(`${K}.funnel.otherMatters`, { count: data.otherMatters })}
        </p>
      ) : null}
    </Section>
  );
}

function ChannelsSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const rows = data.sources
    .filter((r) => r.source !== "outreach" && r.total > 0)
    .sort((a, b) => b.total - a.total);
  if (!rows.length) return null;
  const most = rows[0];
  const best = [...rows]
    .filter((r) => r.total >= 3)
    .sort((a, b) => b.converted / b.total - a.converted / a.total)[0];
  // Telegram ikki xil: so'rov va AI suhbati — «Botdan» yolg'iz tushunarsiz.
  const label = (src: string) =>
    src === "telegram" || src === "bot_chat"
      ? t(`${K}.channels.names.${src}`)
      : t(`orderRequests.sources.${src}`);
  // Hech bir kanalda summa bo'lmasa ustun chizilmaydi (bo'sh «—» qatori).
  const withRevenue = rows.some((r) => r.revenue > 0);
  return (
    <Section
      question={t(`${K}.channels.question`)}
      compact={
        <div className="space-y-2">
          {rows.slice(0, 4).map((r) => {
            const rate = pct(r.converted, r.total) ?? 0;
            return (
              <MiniRow
                key={r.source}
                label={label(r.source)}
                share={rate}
                value={
                  <>
                    {r.total} (<b>{rate}%</b>)
                  </>
                }
              />
            );
          })}
        </div>
      }
      verdict={
        best && best.source !== most.source
          ? t(`${K}.channels.verdictTwo`, {
              most: label(most.source),
              best: label(best.source),
            })
          : t(`${K}.channels.verdictOne`, { most: label(most.source) })
      }
    >
      <div className="overflow-x-auto">
        <Table className="min-w-[40rem]">
          <TableHeader>
            <TableRow>
              <TableHead>{t(`${K}.channels.channel`)}</TableHead>
              <TableHead className="text-right">
                {t(`${K}.channels.requests`)}
              </TableHead>
              <TableHead className="text-right">
                {t(`${K}.channels.orders`)}
              </TableHead>
              <TableHead className="w-56">{t(`${K}.channels.rate`)}</TableHead>
              {withRevenue ? (
                <TableHead className="text-right">
                  {t(`${K}.channels.revenue`)}
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const rate = pct(r.converted, r.total) ?? 0;
              return (
                <TableRow key={r.source}>
                  <TableCell className="font-medium">
                    {label(r.source)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.total}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.converted}
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span className="flex-1">
                        <Bar value={rate} />
                      </span>
                      <span className="w-10 text-right tabular-nums">
                        {rate}%
                      </span>
                    </span>
                  </TableCell>
                  {withRevenue ? (
                    <TableCell className="text-right tabular-nums">
                      {r.revenue > 0 ? formatMoney(r.revenue) : "—"}
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(withRevenue ? `${K}.channels.note` : `${K}.channels.noteAds`)}{" "}
        <Link
          to="/reports/marketing"
          className="font-medium text-primary hover:underline"
        >
          {t("nav.reportsMarketing")}
        </Link>
      </p>
    </Section>
  );
}

function ReasonsSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const reasons = data.declineReasons;
  const total = reasons.reduce((a, r) => a + r.count, 0);
  const max = reasons[0]?.count ?? 0;
  return (
    <Section
      question={t(`${K}.reasons.question`)}
      compact={
        total ? (
          <div className="space-y-2">
            {reasons.slice(0, 3).map((r) => (
              <MiniRow
                key={r.reason}
                label={t(`orderRequests.declineReasons.${r.reason}`)}
                share={max ? (r.count / max) * 100 : 0}
                barClass="bg-amber-500"
                value={r.count}
              />
            ))}
          </div>
        ) : null
      }
      verdict={
        total && reasons.length === 1
          ? t(`${K}.reasons.verdictAll`, {
              reason: t(`orderRequests.declineReasons.${reasons[0].reason}`),
              total,
            })
          : total
            ? t(`${K}.reasons.verdict`, {
                reason: t(`orderRequests.declineReasons.${reasons[0].reason}`),
                count: reasons[0].count,
                total,
              })
            : t(`${K}.reasons.none`)
      }
    >
      {total ? (
        <div className="space-y-2.5">
          {reasons.slice(0, 6).map((r) => (
            <div
              key={r.reason}
              className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2rem] items-center gap-3 text-sm"
            >
              <span className="truncate">
                {t(`orderRequests.declineReasons.${r.reason}`)}
              </span>
              <Bar
                value={max ? (r.count / max) * 100 : 0}
                className="bg-slate-400"
              />
              <b className="text-right tabular-nums">{r.count}</b>
            </div>
          ))}
        </div>
      ) : null}
      <Link
        to="/order-requests?view=closed"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        {t(`${K}.reasons.open`)}
        <ArrowRight className="size-3.5" />
      </Link>
    </Section>
  );
}

function SpeedSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const rows = data.speed;
  const rateOf = (r: (typeof rows)[number]) => pct(r.converted, r.total);
  const fast = rows.find((r) => r.bucket === "fast");
  const slow = rows.find((r) => r.bucket === "slow");
  const fastRate = fast ? rateOf(fast) : null;
  const slowRate = slow ? rateOf(slow) : null;
  const enough = (fast?.total ?? 0) >= 3 && (slow?.total ?? 0) >= 3;
  let verdict: string;
  if (!enough || fastRate == null || slowRate == null) {
    verdict = t(`${K}.speed.little`);
  } else if (fastRate > slowRate) {
    verdict =
      slowRate > 0
        ? t(`${K}.speed.faster`, {
            times: formatNumber(Math.round((fastRate / slowRate) * 10) / 10),
          })
        : t(`${K}.speed.fasterAbs`, { fast: fastRate, slow: slowRate });
  } else {
    verdict = t(`${K}.speed.noEffect`);
  }
  return (
    <Section
      question={t(`${K}.speed.question`)}
      verdict={verdict}
      compact={
        <div className="space-y-2">
          {rows.map((r, i) => {
            const rate = rateOf(r);
            return (
              <MiniRow
                key={r.bucket}
                label={t(`${K}.speed.${r.bucket}`)}
                share={rate ?? 0}
                barClass={i === 0 ? "bg-primary" : i === 1 ? "bg-amber-500" : "bg-red-500"}
                value={rate == null ? "—" : <b>{rate}%</b>}
              />
            );
          })}
        </div>
      }
    >
      <div className="space-y-3">
        {rows.map((r, i) => {
          const rate = rateOf(r);
          return (
            <div
              key={r.bucket}
              className="grid grid-cols-[8.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm"
            >
              <span>{t(`${K}.speed.${r.bucket}`)}</span>
              <Bar
                value={rate ?? 0}
                className={
                  i === 0
                    ? "bg-primary"
                    : i === 1
                      ? "bg-primary/50"
                      : "bg-slate-400"
                }
              />
              <span className="text-right tabular-nums">
                {rate == null ? (
                  <span className="text-muted-foreground">
                    {t(`${K}.speed.empty`)}
                  </span>
                ) : (
                  <>
                    <b>{rate}%</b>
                    <span className="text-muted-foreground">
                      {", "}
                      {t(`${K}.speed.count`, { count: r.total })}
                    </span>
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t(`${K}.speed.note`)}</p>
    </Section>
  );
}

function OperatorsSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ops = data.operators;
  if (!ops.length) return null;
  const best = [...ops]
    .filter((o) => o.contacted >= 3)
    .sort((a, b) => b.converted / b.contacted - a.converted / a.contacted)[0];
  const missed = [...ops].sort(
    (a, b) => b.missedCallbacks - a.missedCallbacks,
  )[0];
  const verdict = [
    best
      ? t(`${K}.operators.best`, {
          name: best.name,
          rate: pct(best.converted, best.contacted) ?? 0,
        })
      : null,
    missed && missed.missedCallbacks > 0
      ? t(`${K}.operators.missed`, {
          name: missed.name,
          count: missed.missedCallbacks,
        })
      : t(`${K}.operators.noMissed`),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <Section
      question={t(`${K}.operators.question`)}
      verdict={verdict}
      compact={
        <ul className="divide-y divide-border/50 text-sm">
          {ops.slice(0, 4).map((o) => {
            const rate = pct(o.converted, o.contacted);
            return (
              <li key={o.id}>
                <Link
                  to={`/customer-results/operators/${o.id}`}
                  className="flex items-center justify-between gap-3 py-2 hover:text-primary"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{o.name}</span>
                    {o.missedCallbacks > 0 ? (
                      <span className="shrink-0 rounded bg-red-500/10 px-1.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                        {t(`${K}.operators.missedShort`, { count: o.missedCallbacks })}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {minutesText(o.medianFirstContactMin, t)},{" "}
                    <b className="text-foreground">{rate == null ? "—" : `${rate}%`}</b>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      }
    >
      <div className="overflow-x-auto">
        <Table className="min-w-[44rem]">
          <TableHeader>
            <TableRow>
              <TableHead>{t(`${K}.operators.person`)}</TableHead>
              <TableHead className="text-right">
                {t(`${K}.operators.took`)}
              </TableHead>
              <TableHead className="text-right">
                {t(`${K}.operators.contacted`)}
              </TableHead>
              <TableHead className="text-right">
                {t(`${K}.operators.converted`)}
              </TableHead>
              <TableHead className="text-right">
                {t(`${K}.operators.rate`)}
              </TableHead>
              <TableHead className="text-right">
                {t(`${K}.operators.firstReply`)}
              </TableHead>
              <TableHead className="text-right">
                {t(`${K}.operators.missedCol`)}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ops.map((o) => {
              const rate = pct(o.converted, o.contacted);
              return (
                <TableRow
                  key={o.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/customer-results/operators/${o.id}`)}
                >
                  <TableCell>
                    <span className="flex items-center gap-2.5">
                      <UserAvatar
                        avatarUrl={o.avatarUrl}
                        fullName={o.name}
                        className="size-8"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {o.name}
                        </span>
                        {o.role ? (
                          <span className="block text-xs text-muted-foreground">
                            {t(`roles.${o.role}`)}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {o.took}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {o.contacted}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {o.converted}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rate == null ? "—" : `${rate}%`}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {minutesText(o.medianFirstContactMin, t)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      o.missedCallbacks > 0 &&
                        "font-semibold text-red-600 dark:text-red-400",
                    )}
                  >
                    {o.missedCallbacks}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(`${K}.operators.note`)} {t(`${K}.operators.openHint`)}
      </p>
    </Section>
  );
}

/** Hafta bo'yicha: murojaatlar (buyurtma bo'lgani alohida) va aylanish foizi. */
function WeeklySection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const weeks = data.weekly;
  if (weeks.filter((w) => w.requests > 0).length < 2) return null;
  const rows = weeks.map((w) => ({
    label: `${w.week.slice(8, 10)}.${w.week.slice(5, 7)}`,
    converted: w.converted,
    other: Math.max(0, w.requests - w.converted),
    rate: w.requests >= 3 ? Math.round((w.converted / w.requests) * 100) : null,
  }));
  const half = Math.floor(weeks.length / 2);
  const sum = (xs: typeof weeks) => xs.reduce((a, w) => a + w.requests, 0);
  const conv = (xs: typeof weeks) => xs.reduce((a, w) => a + w.converted, 0);
  const early = weeks.slice(0, half);
  const late = weeks.slice(half);
  const earlyRate = pct(conv(early), sum(early));
  const lateRate = pct(conv(late), sum(late));
  const verdict =
    sum(early) >= 5 && sum(late) >= 5 && earlyRate != null && lateRate != null
      ? [
          sum(late) > sum(early) * 1.1
            ? t(`${K}.weekly.more`)
            : sum(late) < sum(early) * 0.9
              ? t(`${K}.weekly.less`)
              : t(`${K}.weekly.flat`),
          lateRate - earlyRate >= 5
            ? t(`${K}.weekly.rateUp`, { from: earlyRate, to: lateRate })
            : earlyRate - lateRate >= 5
              ? t(`${K}.weekly.rateDown`, { from: earlyRate, to: lateRate })
              : t(`${K}.weekly.rateFlat`, { rate: lateRate }),
        ].join(" ")
      : t(`${K}.weekly.few`);
  return (
    <Section question={t(`${K}.weekly.question`)} verdict={verdict}>
      <WeeklyLeadsChart
        rows={rows}
        labels={{
          converted: t(`${K}.weekly.converted`),
          other: t(`${K}.weekly.other`),
          rate: t(`${K}.weekly.rate`),
        }}
      />
      <p className="text-xs text-muted-foreground">{t(`${K}.weekly.note`)}</p>
    </Section>
  );
}

/** Yangi mijozlar qaytyaptimi — birinchi buyurtma oyi bo'yicha. */
function CohortSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const { formatMonth } = useFormatDate();
  const monthName = (m: string) =>
    formatMonth(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1);
  const rows = data.cohorts.filter((c) => c.customers > 0);
  const share = (x: number | null, n: number) => (x == null ? null : pct(x, n));
  // Xulosa — 90 kuni to'lgan eng so'nggi oy.
  const ripe = [...rows].reverse().find((c) => c.d90 != null && c.customers >= 5);
  const verdict = ripe
    ? t(`${K}.cohort.verdict`, {
        month: monthName(ripe.month),
        rate: share(ripe.d90, ripe.customers) ?? 0,
        count: ripe.customers,
      })
    : t(`${K}.cohort.few`);
  const cell = (x: number | null, n: number) => {
    const v = share(x, n);
    if (v == null) return <span className="text-muted-foreground">—</span>;
    // Kichik namunada foiz yolg'on («1 dan 1» = 100%) — son ko'rsatiladi.
    if (n < 5)
      return (
        <span className="tabular-nums text-muted-foreground">
          {x}/{n}
        </span>
      );
    return (
      <span
        className={cn(
          "inline-block min-w-[2.75rem] rounded-md px-1 py-0.5 tabular-nums",
          v >= 40
            ? "bg-primary/25"
            : v >= 20
              ? "bg-primary/15"
              : v > 0
                ? "bg-primary/[0.07]"
                : "",
        )}
      >
        {v}%
      </span>
    );
  };
  return (
    <Section
      question={t(`${K}.cohort.question`)}
      verdict={verdict}
      compact={
        rows.length ? (
          <table className="w-full text-center text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-normal">{t(`${K}.cohort.month`)}</th>
                <th className="font-normal">{t(`${K}.cohort.new`)}</th>
                <th className="font-normal">{t(`${K}.cohort.d30`)}</th>
                <th className="font-normal">{t(`${K}.cohort.d90`)}</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(-3).map((c) => (
                <tr key={c.month}>
                  <td className="py-1 text-left capitalize">{monthName(c.month)}</td>
                  <td className="tabular-nums">{c.customers}</td>
                  <td>{cell(c.d30, c.customers)}</td>
                  <td>{cell(c.d90, c.customers)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null
      }
    >
      {rows.length ? (
        <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t(`${K}.cohort.month`)}</TableHead>
              <TableHead className="text-right">{t(`${K}.cohort.new`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.cohort.d30`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.cohort.d90`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.cohort.d180`)}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.month}>
                <TableCell className="capitalize">
                  {monthName(c.month)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{c.customers}</TableCell>
                <TableCell className="text-center">{cell(c.d30, c.customers)}</TableCell>
                <TableCell className="text-center">{cell(c.d90, c.customers)}</TableCell>
                <TableCell className="text-center">{cell(c.d180, c.customers)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">{t(`${K}.cohort.note`)}</p>
    </Section>
  );
}

/** Qaytarish ishi foyda beryaptimi — ro'yxat «Mijozlar → Yo'qotilgan» da. */
function WinbackSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const w = data.lapsed;
  const verdict =
    w.total === 0 && w.planned === 0
      ? t(`${K}.winback.none`)
      : w.planned === 0
        ? t(`${K}.winback.notStarted`, { total: w.total })
        : t(`${K}.winback.verdict`, {
            total: w.total,
            planned: w.planned,
            returned: w.returned,
          }) +
          (w.revenue ? ` ${t(`${K}.winback.revenue`, { revenue: formatMoney(w.revenue) })}` : "");
  const steps = [
    { key: "total", value: w.total },
    { key: "planned", value: w.planned },
    { key: "talked", value: w.talked },
    { key: "returned", value: w.returned },
  ] as const;
  return (
    <Section
      question={t(`${K}.winback.question`)}
      verdict={verdict}
      moreHref="/customers?stage=lapsed"
      moreLabel={t(`${K}.winback.open`)}
      compact={
        <div className="grid grid-cols-4 gap-2">
          {steps.map((st) => (
            <div
              key={st.key}
              className={cn(
                "rounded-lg px-1 py-2 text-center",
                st.key === "returned" && st.value > 0 ? "bg-primary/10 text-primary" : "bg-muted/60",
              )}
            >
              <div className="text-lg font-semibold tabular-nums">{st.value}</div>
              <div className="text-[11px] text-muted-foreground">
                {t(`${K}.winback.step.${st.key}`)}
              </div>
            </div>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-4 gap-2">
        {steps.map((st) => (
          <div
            key={st.key}
            className={cn(
              "rounded-lg px-2 py-2.5 text-center",
              st.key === "returned" && st.value > 0
                ? "bg-primary/10 text-primary"
                : "bg-muted/60",
            )}
          >
            <div className="text-xl font-semibold tabular-nums">{st.value}</div>
            <div className="text-xs text-muted-foreground">
              {t(`${K}.winback.step.${st.key}`)}
            </div>
          </div>
        ))}
      </div>
      <Button asChild variant="outline" size="sm">
        <Link to="/customers?stage=lapsed">
          {t(`${K}.winback.open`)}
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </Section>
  );
}

function RatingsSection({ data }: { data: LeadResultsReport }) {
  const { t } = useTranslation();
  const r = data.ratings;
  const max = Math.max(1, ...r.distribution.map((d) => d.count));
  const lowCount = r.distribution
    .filter((d) => d.star <= 3)
    .reduce((a, d) => a + d.count, 0);
  const STAR_COLOR: Record<number, string> = {
    5: "bg-primary",
    4: "bg-primary/50",
    3: "bg-amber-300",
    2: "bg-orange-400",
    1: "bg-red-500",
  };
  const last = r.low[0];
  return (
    <Section
      question={t(`${K}.ratings.question`)}
      compact={
        r.count ? (
          <div className="space-y-1.5">
            {r.distribution.map((d) => (
              <MiniRow
                key={d.star}
                label={`${d.star} ★`}
                share={(d.count / max) * 100}
                barClass={STAR_COLOR[d.star]}
                value={d.count}
              />
            ))}
          </div>
        ) : null
      }
      verdict={
        r.count
          ? [
              t(`${K}.ratings.verdict`, {
                average: formatNumber(r.average ?? 0),
                count: r.count,
              }),
              lowCount ? t(`${K}.ratings.low`, { count: lowCount }) : null,
            ]
              .filter(Boolean)
              .join(" ")
          : t(`${K}.ratings.none`)
      }
    >
      {r.count ? (
        <div className="space-y-1.5">
          {r.distribution.map((d) => (
            <div
              key={d.star}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-0.5 text-muted-foreground">
                {d.star}
                <Star className="size-3" />
              </span>
              <Bar
                value={(d.count / max) * 100}
                className={STAR_COLOR[d.star]}
              />
              <span className="text-right tabular-nums">{d.count}</span>
            </div>
          ))}
        </div>
      ) : null}
      {r.reasons.length ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            {t(`${K}.ratings.reasonsTitle`)}
          </p>
          {r.reasons.map((x) => (
            <div
              key={x.reason}
              className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2rem] items-center gap-2 text-xs"
            >
              <span className="break-words leading-tight">{t(`ratingReasons.${x.reason}`)}</span>
              <Bar
                value={(x.count / Math.max(1, r.reasons[0].count)) * 100}
                className="bg-orange-400"
              />
              <span className="text-right tabular-nums">{x.count}</span>
            </div>
          ))}
        </div>
      ) : null}
      {last ? (
        <Link
          to={`/orders/${last.orderId}`}
          className="block rounded-lg bg-muted/50 px-4 py-3 transition-colors hover:bg-muted"
        >
          <span className="block text-xs text-muted-foreground">
            {t(`${K}.ratings.lastLow`, {
              rating: last.rating,
              number: last.orderNumber,
            })}
            {last.reason ? `, ${lowerFirst(t(`ratingReasons.${last.reason}`))}` : ""}
          </span>
          <span className="mt-0.5 block text-sm">
            {last.comment ? `«${last.comment}»` : t(`${K}.ratings.noComment`)}
          </span>
        </Link>
      ) : null}
      <Link
        to="/follow-ups/quality-results"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        {t(`${K}.ratings.quality`)}
        <ArrowRight className="size-3.5" />
      </Link>
    </Section>
  );
}
