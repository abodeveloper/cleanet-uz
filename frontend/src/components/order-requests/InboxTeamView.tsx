import {
  AlarmClock,
  ArrowRight,
  Clock3,
  Inbox,
  MessageSquareText,
  UserRoundX,
  UsersRound,
} from "lucide-react";
import { UserAvatar } from "@/components/common/UserAvatar";
import { MetricCard } from "@/pages/dashboard/_components";
import { roleToneClass } from "@/lib/role-tone";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/useNow";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { useInboxTeam, type InboxTeam } from "@/modules/order-requests";

const K = "orderRequests.inbox.team";
type T = (k: string, p?: Record<string, string | number>) => string;
type Line = InboxTeam["unassigned"];

/** «23 daqiqa», «5 soat», «2 kun». */
function ago(since: string, now: number, t: T) {
  const minutes = Math.max(
    1,
    Math.round((now - new Date(since).getTime()) / 60_000),
  );
  if (minutes < 60)
    return t("orderRequests.inbox.stateAgo.minutes", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24)
    return t("orderRequests.inbox.stateAgo.hours", { count: hours });
  return t("orderRequests.inbox.stateAgo.days", {
    count: Math.floor(hours / 24),
  });
}

/**
 * «Jamoa» (rahbar, menejer; 2026-11-20) — ochiq murojaatlar KIMDA: avval
 * xulosa jumla («3 ta ochiq, 2 tasi javob kutmoqda, eng uzog'i 1 kun — Ali
 * Valiyevda»), keyin har mas'ul bir qator. Ilgari buni bilish uchun har
 * murojaatni bittalab ochish kerak edi. «Ko'rish» ro'yxatni shu mas'ul
 * filtri bilan ochadi. Rang faqat kechikishda (javob muddati o'tgan,
 * qayta qo'ng'iroq vaqti o'tgan).
 */
export function InboxTeamView({ onOpen }: { onOpen: (owner: string) => void }) {
  const { t } = useTranslation();
  const now = useNow();
  const { data, isLoading } = useInboxTeam(true);
  if (isLoading || !data) {
    return <div className="flex-1 p-6 text-sm text-muted-foreground">…</div>;
  }
  const rows: {
    key: string;
    name: string;
    role?: string;
    avatarUrl?: string | null;
    line: Line;
  }[] = [
    {
      key: "none",
      name: t("orderRequests.inbox.unassigned"),
      line: data.unassigned,
    },
    ...data.members.map((m) => ({
      key: m.owner.id,
      name: m.owner.fullName ?? "—",
      role: m.owner.role,
      avatarUrl: m.owner.avatarUrl ?? null,
      line: m as Line,
    })),
  ];
  const open = rows.reduce((n, r) => n + r.line.open, 0);
  const waiting = rows.reduce((n, r) => n + r.line.waiting, 0);
  const due = rows.reduce((n, r) => n + r.line.dueOverdue, 0);
  const oldest = rows
    .filter((r) => r.line.oldestWaitingSince)
    .sort((a, b) =>
      a.line.oldestWaitingSince!.localeCompare(b.line.oldestWaitingSince!),
    )[0];
  const late = (since: string | null) =>
    !!since &&
    data.slaMinutes > 0 &&
    now - new Date(since).getTime() >= data.slaMinutes * 60_000;

  // Yuk chizig'i — eng ko'p ochiq murojaati bor xodimga nisbatan.
  const maxOpen = Math.max(1, ...rows.map((r) => r.line.open));
  const lateWaiting = rows.some((r) => late(r.line.oldestWaitingSince));

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex items-start gap-3 border-b border-border/60 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <UsersRound className="size-4" />
        </span>
        <div className="space-y-0.5">
          <p className="font-semibold">
            {open === 0
              ? t(`${K}.verdict.none`)
              : waiting === 0
                ? t(`${K}.verdict.noWaiting`, { open })
                : t(`${K}.verdict.waiting`, { open, waiting })}
          </p>
          {oldest ? (
            <p
              className={cn(
                "text-sm",
                late(oldest.line.oldestWaitingSince)
                  ? "text-destructive"
                  : "text-muted-foreground",
              )}
            >
              {t(
                oldest.key === "none"
                  ? `${K}.verdict.oldestFree`
                  : `${K}.verdict.oldest`,
                {
                  ago: ago(oldest.line.oldestWaitingSince!, now, t),
                  name: oldest.name,
                },
              )}
            </p>
          ) : null}
          {/* Kutayotgan yo'q, lekin qayta qo'ng'iroq vaqti o'tgan — «hammasi
              joyida» deb o'qilmasin (production'da shunday chiqqan). */}
          {due > 0 ? (
            <p className="text-sm text-destructive">
              {t(`${K}.verdict.due`, { count: due })}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label={t(`${K}.col.open`)} value={open} icon={Inbox} tone="teal" />
        <MetricCard
          label={t(`${K}.col.waiting`)}
          value={waiting}
          icon={MessageSquareText}
          tone={lateWaiting ? "red" : waiting ? "amber" : "default"}
        />
        <MetricCard
          label={t("orderRequests.inbox.unassigned")}
          value={data.unassigned.open}
          icon={UserRoundX}
          tone={data.unassigned.open ? "amber" : "default"}
          onClick={data.unassigned.open ? () => onOpen("none") : undefined}
        />
        <MetricCard
          label={t(`${K}.col.due`)}
          value={due}
          icon={AlarmClock}
          tone={due ? "red" : "default"}
        />
      </div>

      {/* Jadval — xodimlarni bir qarashda solishtirish uchun (kartalar
          sinab ko'rilgan, rahbar jadvalni ma'qul ko'rgan). */}
      <div className="mx-4 mb-4 overflow-x-auto rounded-xl border border-border/70 bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border/60 bg-muted/40 text-left text-xs text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">{t(`${K}.col.owner`)}</th>
              <th className="w-[22%] px-3 py-2.5 font-medium">{t(`${K}.col.open`)}</th>
              <th className="px-3 py-2.5 text-right font-medium">{t(`${K}.col.waiting`)}</th>
              <th className="px-3 py-2.5 font-medium">{t(`${K}.col.oldest`)}</th>
              <th className="px-3 py-2.5 text-right font-medium">{t(`${K}.col.due`)}</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const empty = r.line.open === 0;
              const isLate = late(r.line.oldestWaitingSince);
              return (
                <tr
                  key={r.key}
                  className="border-b border-border/40 transition-colors last:border-0 hover:bg-muted/30"
                >
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-3">
                      {r.key === "none" ? (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/40 text-muted-foreground">
                          <UserRoundX className="size-4" />
                        </span>
                      ) : (
                        <UserAvatar
                          avatarUrl={r.avatarUrl}
                          fullName={r.name}
                          className="size-9"
                          fallbackClassName="bg-primary/10 text-sm font-semibold text-primary"
                        />
                      )}
                      <span className="min-w-0">
                        <span
                          className={cn(
                            "block truncate font-medium",
                            empty && "text-muted-foreground",
                          )}
                        >
                          {r.name}
                        </span>
                        {r.role ? (
                          <span
                            className={cn(
                              "mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium",
                              roleToneClass(r.role),
                            )}
                          >
                            {t(`roles.${r.role}`)}
                          </span>
                        ) : (
                          <span className="block text-xs text-muted-foreground">
                            {t(`${K}.noOwnerHint`)}
                          </span>
                        )}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "w-6 text-right text-base font-semibold tabular-nums",
                          empty && "font-normal text-muted-foreground",
                        )}
                      >
                        {r.line.open}
                      </span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            isLate ? "bg-destructive" : "bg-primary",
                          )}
                          style={{ width: `${(r.line.open / maxOpen) * 100}%` }}
                        />
                      </span>
                    </span>
                  </td>
                  <td
                    className={cn(
                      "px-3 py-3 text-right tabular-nums",
                      r.line.waiting
                        ? isLate
                          ? "font-semibold text-destructive"
                          : "font-semibold text-amber-700 dark:text-amber-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {r.line.waiting || "—"}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-3",
                      isLate ? "font-semibold text-destructive" : r.line.oldestWaitingSince ? "" : "text-muted-foreground",
                    )}
                  >
                    {r.line.oldestWaitingSince ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="size-3.5" />
                        {ago(r.line.oldestWaitingSince, now, t)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-3 text-right tabular-nums",
                      r.line.dueOverdue > 0 ? "font-semibold text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {r.line.dueOverdue || "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {empty ? null : (
                      <Button size="sm" variant="outline" onClick={() => onOpen(r.key)}>
                        {t(`${K}.open`)}
                        <ArrowRight className="size-3.5" />
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Umumiy izoh sahifa tepasidagi qatorda; bu yerda faqat javob muddati. */}
      {data.slaMinutes > 0 ? (
        <p className="px-4 pb-4 text-xs text-muted-foreground">
          {t(`${K}.hintSla`, { minutes: data.slaMinutes })}
        </p>
      ) : null}
    </div>
  );
}
