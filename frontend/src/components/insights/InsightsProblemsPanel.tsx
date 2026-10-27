import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  History,
  Info,
  Sparkles,
} from "lucide-react";
import { LoadingState } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useFormatDate, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { getAssistantNavPages } from "@/modules/ai-assistant/nav-pages";
import {
  findingAgeDays,
  insightsVerdict,
  type InsightFinding,
  useAcknowledgeFinding,
  useInsightFindings,
} from "@/modules/insights";
import { useAuthStore } from "@/stores/auth-store";

const TONE = {
  critical: {
    dot: "bg-red-500",
    icon: "bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400",
    badge: "danger",
  },
  warning: {
    dot: "bg-amber-500",
    icon: "bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400",
    badge: "warning",
  },
  info: {
    dot: "bg-sky-500",
    icon: "bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400",
    badge: "info",
  },
} as const;

/**
 * Sahifaning BOSHI: xulosa so'z bilan va uning ostida muammolar — har
 * biri o'z tugmasi bilan (qaysi sahifada hal qilinadi). Isbot, «AI'dan
 * so'rash» va «Ko'rdim» qator ochilganda. Hal bo'lganlar — shu kartaning
 * ikkinchi ko'rinishi, alohida bo'lim emas.
 */
export function InsightsProblemsPanel({
  onAsk,
}: {
  onAsk: (finding: InsightFinding) => void;
}) {
  const { t } = useTranslation();
  const [showResolved, setShowResolved] = useState(false);
  const open = useInsightFindings("open");
  const resolved = useInsightFindings("resolved", showResolved);
  const ack = useAcknowledgeFinding();
  const role = useAuthStore((s) => s.user?.role);
  const pageLabel = (href: string) => {
    // Havola filtr bilan bo'lishi mumkin («/orders?…») — nom menyudan, yo'l bo'yicha.
    const path = href.split("?")[0];
    const page = getAssistantNavPages(role).find((p) => p.href === path);
    return page ? t(page.labelKey) : t("insights.finding.open");
  };

  const verdict = insightsVerdict(open.data ?? []);
  const list = showResolved ? resolved : open;
  const tone = verdict.tone === "ok" ? null : TONE[verdict.tone];

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl",
            tone?.icon ??
              "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400",
          )}
        >
          {tone ? (
            <AlertTriangle className="size-5" />
          ) : (
            <CheckCircle2 className="size-5" />
          )}
        </span>
        <div className="min-w-[12rem] flex-1">
          <p className="text-lg font-semibold leading-snug">
            {showResolved
              ? t("insights.problems.resolvedTitle")
              : open.isLoading
                ? t("insights.verdict.loading")
                : verdict.tone === "ok"
                  ? t(verdict.key)
                  : verdictText(t, verdict.critical, verdict.warning)}
          </p>
          <p className="text-sm text-muted-foreground">
            {showResolved
              ? t("insights.empty.resolvedHint")
              : t("insights.problems.sub")}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowResolved((v) => !v)}
        >
          {showResolved ? (
            <>
              <AlertTriangle className="size-4" />
              {t("insights.problems.showOpen")}
            </>
          ) : (
            <>
              <History className="size-4" />
              {t("insights.sections.resolved")}
            </>
          )}
        </Button>
      </div>

      {list.isLoading ? (
        <div className="border-t border-border">
          <LoadingState />
        </div>
      ) : list.data?.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {list.data.map((f) => (
            <ProblemRow
              key={f.id}
              finding={f}
              pageLabel={f.href ? pageLabel(f.href) : null}
              acknowledging={ack.isPending && ack.variables === f.id}
              onAcknowledge={() => ack.mutate(f.id)}
              onAsk={() => onAsk(f)}
            />
          ))}
        </ul>
      ) : showResolved ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-muted-foreground">
          {t("insights.empty.resolvedTitle")}
        </p>
      ) : !open.isLoading ? (
        <p className="border-t border-border bg-muted/30 px-5 py-3 text-sm text-muted-foreground">
          {t("insights.empty.openHint")}
        </p>
      ) : null}
    </Card>
  );
}

function ProblemRow({
  finding,
  pageLabel,
  acknowledging,
  onAcknowledge,
  onAsk,
}: {
  finding: InsightFinding;
  pageLabel: string | null;
  acknowledging: boolean;
  onAcknowledge: () => void;
  onAsk: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const [expanded, setExpanded] = useState(false);
  const resolved = finding.status === "resolved";
  const tone = TONE[finding.severity];
  const age = findingAgeDays(finding.firstSeenAt);
  const Icon = finding.severity === "info" ? Info : AlertTriangle;

  const meta = [
    resolved
      ? t("insights.finding.resolvedOn", {
          date: formatDate(finding.resolvedAt ?? finding.lastSeenAt),
        })
      : age > 0
        ? t("insights.finding.openForDays", { days: age })
        : t("insights.finding.openToday"),
    t(`insights.area.${finding.area}`),
  ];

  return (
    <li className={cn("transition-colors", expanded && "bg-muted/30")}>
      <div className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
        <span
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
            resolved
              ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
              : tone.icon,
          )}
        >
          {resolved ? (
            <CheckCircle2 className="size-4" />
          ) : (
            <Icon className="size-4" />
          )}
        </span>

        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium leading-snug">{finding.title}</span>
            {!resolved && (
              <Badge variant={tone.badge}>
                {t(`insights.severity.${finding.severity}`)}
              </Badge>
            )}
          </span>
          {!resolved && finding.action && (
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {finding.action}
            </span>
          )}
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            {meta.join(" · ")}
            {finding.acknowledgedAt && !resolved && (
              <span className="inline-flex items-center gap-1">
                · <Eye className="size-3" />
                {t("insights.finding.seenBy", {
                  name: finding.acknowledgedByName ?? "—",
                  date: formatDate(finding.acknowledgedAt),
                })}
              </span>
            )}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!resolved && finding.href && pageLabel && (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="hidden sm:inline-flex"
            >
              <Link to={finding.href}>
                {pageLabel}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t(
              expanded ? "insights.problems.hide" : "insights.problems.details",
            )}
            onClick={() => setExpanded((v) => !v)}
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                expanded && "rotate-180",
              )}
            />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 pb-4 pl-15 pr-4 sm:pr-5">
          {finding.facts.length > 0 && (
            <ul className="space-y-1.5">
              {finding.facts.map((fact) => (
                <li key={fact} className="flex gap-2 text-sm">
                  <span
                    className={cn(
                      "mt-2 size-1.5 shrink-0 rounded-full",
                      resolved ? "bg-emerald-500" : tone.dot,
                    )}
                  />
                  {fact}
                </li>
              ))}
            </ul>
          )}
          {!resolved && (
            <div className="flex flex-wrap items-center gap-2">
              {finding.href && pageLabel && (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="sm:hidden"
                >
                  <Link to={finding.href}>
                    {pageLabel}
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={onAsk}>
                <Sparkles className="size-4" />
                {t("insights.finding.ask")}
              </Button>
              {!finding.acknowledgedAt && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={acknowledging}
                  onClick={onAcknowledge}
                >
                  <Eye className="size-4" />
                  {t("insights.finding.acknowledge")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

type T = ReturnType<typeof useTranslation>["t"];

function verdictText(t: T, critical: number, warning: number): string {
  if (critical > 0 && warning > 0) {
    return t("insights.verdict.both", { critical, warning });
  }
  if (critical > 0) return t("insights.verdict.critical", { count: critical });
  return t("insights.verdict.warning", { count: warning });
}
