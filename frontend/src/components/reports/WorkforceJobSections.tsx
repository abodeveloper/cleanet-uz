import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { UserAvatar } from "@/components/common";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SectionHeading } from "@/pages/dashboard/_components";
import { JOB_CHIP, JOB_ICON, type JobTone } from "@/components/services/job-tone";
import type { WorkforceJobRow } from "@/modules/reports";
import { cn, formatNumber } from "@/lib/utils";
import { useTranslation } from "@/i18n";

type JobGroup = {
  key: string;
  title: string;
  tone: JobTone;
  countLabel: string;
  /**
   * Qayta yuvish shu ishga yoziladimi: jarima yuvuvchi va qadoqlovchi
   * o'rtasida bo'linadi (`distributeRewashEventAmount`), qo'shimcha ish
   * («Dazmol») unga kirmaydi — u yerda «—», «0%» emas.
   */
  rewash: boolean;
  rows: WorkforceJobRow[];
};

function pct(v: string | null) {
  if (v == null) return "—";
  const n = Number(v);
  // Vergul bilan — yonidagi «3,2/kun» kabi (`formatNumber`).
  return Number.isInteger(n) ? `${n}%` : `${formatNumber(n.toFixed(1))}%`;
}

/**
 * «Ish turi bo'yicha» — kim qaysi ishni qilgani (maket «Tsex sozlamalari →
 * Natijalar», egasi 2026-12-21). Guruh — ish yozuvining turi, lavozim emas:
 * kichik tsexda bitta odam Yuvish ham, Qadoqlash ham guruhida chiqadi.
 * «Lavozim bo'yicha» tablari o'rnida emas, ustida turadi — ular haq va
 * taqqoslashni ko'rsatadi, bu yerda pul yo'q.
 */
export function WorkforceJobSections({ rows }: { rows: WorkforceJobRow[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const groups = useMemo<JobGroup[]>(() => {
    const pick = (job: WorkforceJobRow["job"]) => rows.filter((r) => r.job === job);
    const out: JobGroup[] = [
      {
        key: "washer",
        title: t("washLines.job.wash"),
        tone: "wash",
        countLabel: t("reports.workforce.workWasher"),
        rewash: true,
        rows: pick("washer"),
      },
      {
        key: "packager",
        title: t("washLines.job.pack"),
        tone: "pack",
        countLabel: t("reports.workforce.workPackager"),
        rewash: true,
        rows: pick("packager"),
      },
    ];
    // Qo'shimcha ishlar katalogdan (har korxonada o'zi) — nom yozuvdan.
    const extras = new Map<string, WorkforceJobRow[]>();
    for (const r of pick("extra")) {
      const id = r.workId ?? r.workName ?? "";
      extras.set(id, [...(extras.get(id) ?? []), r]);
    }
    for (const [id, list] of [...extras].sort((a, b) =>
      (a[1][0].workName ?? "").localeCompare(b[1][0].workName ?? "", "uz"),
    )) {
      out.push({
        key: `extra-${id}`,
        title: list[0].workName ?? "—",
        tone: "work",
        countLabel: t("reports.workforce.itemsParticipated"),
        rewash: false,
        rows: list,
      });
    }
    out.push({
      key: "on_site_washer",
      title: t("fulfillmentMode.on_site"),
      tone: "wash",
      countLabel: t("reports.workforce.workWasher"),
      rewash: true,
      rows: pick("on_site_washer"),
    });
    return out.filter((g) => g.rows.length > 0);
  }, [rows, t]);

  if (groups.length === 0) return null;

  const sqm = (v: string) => (Number(v) > 0 ? formatNumber(Number(v).toFixed(1)) : "—");
  const perDay = (v: string | null) =>
    v == null ? "—" : t("reports.workforce.avgPerDay", { count: formatNumber(v) });
  const open = (id: string) => navigate(`/users/${id}?tab=results`);

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <SectionHeading>{t("reports.workforce.byJob")}</SectionHeading>
        <p className="text-sm text-muted-foreground">{t("reports.workforce.byJobHint")}</p>
      </div>
      {groups.map((g) => {
        const Icon = JOB_ICON[g.tone];
        return (
          <Card key={g.key} className="gap-0 overflow-hidden py-0">
            <div className="flex items-center gap-3 px-4 py-3">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg",
                  JOB_CHIP[g.tone],
                )}
              >
                <Icon className="size-4" />
              </span>
              <p className="min-w-0 flex-1 truncate text-base font-semibold">{g.title}</p>
              <span className="shrink-0 text-sm text-muted-foreground">
                {t("reports.workforce.byJobPeople", { count: g.rows.length })}
              </span>
            </div>

            {/* Telefonda — karta: jadval 360 px ga sig'maydi. */}
            <ul className="divide-y border-t md:hidden">
              {g.rows.map((r) => (
                <li key={r.workerId}>
                  <button
                    type="button"
                    onClick={() => open(r.workerId)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
                  >
                    <UserAvatar fullName={r.workerName} avatarUrl={r.avatarUrl} className="size-9 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate font-medium">{r.workerName}</p>
                      <p className="text-sm text-muted-foreground">
                        {g.countLabel}:{" "}
                        <span className="font-semibold text-foreground tabular-nums">
                          {r.itemsCounted}
                        </span>
                        {" · "}
                        {perDay(r.perDay)}
                        {Number(r.measureSqm) > 0 ? (
                          <>
                            {" · "}
                            {/* «1 234,5 m²» bir qatorda: ming ajratgich ham bo'linmasin. */}
                            <span className="whitespace-nowrap">{sqm(r.measureSqm)} m²</span>
                          </>
                        ) : null}
                      </p>
                      {g.rewash && r.itemsReturned > 0 ? (
                        <p className="text-sm text-amber-700 dark:text-amber-400">
                          {t("reports.workforce.rewash")}: {pct(r.rewashRate)}
                        </p>
                      ) : null}
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>

            <div className="hidden border-t md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">{t("reports.workforce.worker")}</TableHead>
                    <TableHead className="text-right">{g.countLabel}</TableHead>
                    <TableHead className="text-right">{t("reports.workforce.measureSqm")}</TableHead>
                    <TableHead className="text-right">
                      {t("reports.workforce.avgPerDayLabel")}
                    </TableHead>
                    <TableHead className="text-right">{t("reports.workforce.rewashShort")}</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {g.rows.map((r) => (
                    <TableRow
                      key={r.workerId}
                      className="cursor-pointer"
                      onClick={() => open(r.workerId)}
                    >
                      <TableCell className="pl-4 font-medium">
                        <span className="flex items-center gap-3">
                          <UserAvatar fullName={r.workerName} avatarUrl={r.avatarUrl} className="size-8 shrink-0" />
                          {r.workerName}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {r.itemsCounted}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {sqm(r.measureSqm)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {perDay(r.perDay)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right tabular-nums",
                          g.rewash && r.itemsReturned > 0
                            ? "font-medium text-amber-700 dark:text-amber-400"
                            : "text-muted-foreground",
                        )}
                      >
                        {g.rewash ? pct(r.rewashRate) : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <ChevronRight className="ml-auto size-4 text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
