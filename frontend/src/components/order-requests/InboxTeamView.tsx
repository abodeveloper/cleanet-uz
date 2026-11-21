import { UserRound, UsersRound } from "lucide-react";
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
  const rows: { key: string; name: string; role?: string; line: Line }[] = [
    {
      key: "none",
      name: t("orderRequests.inbox.unassigned"),
      line: data.unassigned,
    },
    ...data.members.map((m) => ({
      key: m.owner.id,
      name: m.owner.fullName ?? "—",
      role: m.owner.role,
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

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex items-start gap-3 border-b border-border/60 p-4">
        <UsersRound className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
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
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border/60 text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">{t(`${K}.col.owner`)}</th>
              <th className="px-3 py-2 text-right font-medium">
                {t(`${K}.col.open`)}
              </th>
              <th className="px-3 py-2 text-right font-medium">
                {t(`${K}.col.waiting`)}
              </th>
              <th className="px-3 py-2 font-medium">{t(`${K}.col.oldest`)}</th>
              <th className="px-3 py-2 text-right font-medium">
                {t(`${K}.col.due`)}
              </th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const empty = r.line.open === 0;
              return (
                <tr
                  key={r.key}
                  className={cn(
                    "border-b border-border/40",
                    empty && "text-muted-foreground",
                  )}
                >
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2">
                      <UserRound className="size-4 shrink-0 text-muted-foreground" />
                      <span
                        className={cn(r.key === "none" ? "font-medium" : "")}
                      >
                        {r.name}
                      </span>
                      {r.role ? (
                        <span className="text-xs text-muted-foreground">
                          {t(`roles.${r.role}`)}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {r.line.open}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {r.line.waiting || "—"}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5",
                      late(r.line.oldestWaitingSince) &&
                        "font-semibold text-destructive",
                    )}
                  >
                    {r.line.oldestWaitingSince
                      ? ago(r.line.oldestWaitingSince, now, t)
                      : "—"}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 text-right tabular-nums",
                      r.line.dueOverdue > 0 && "font-semibold text-destructive",
                    )}
                  >
                    {r.line.dueOverdue || "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {empty ? null : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onOpen(r.key)}
                      >
                        {t(`${K}.open`)}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="p-4 text-xs text-muted-foreground">
        {data.slaMinutes > 0
          ? t(`${K}.hintSla`, { minutes: data.slaMinutes })
          : t(`${K}.hint`)}
      </p>
    </div>
  );
}
