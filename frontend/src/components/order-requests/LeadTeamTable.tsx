import { ChevronRight, UserRoundX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { lateCount, roughMinutes, waitTone, type InboxTeam } from '@/modules/order-requests';
import { WAIT_TONE } from '@/modules/order-requests/utils/inbox-row-state';

const K = 'orderRequests.overview.team';

/** Bugun olgani va buyurtma bo'lgani — hisobotdagi («Murojaatlar bo'yicha») sonning o'zi. */
export type TeamToday = Map<string, { took: number; converted: number }>;

/**
 * «Kimda qancha» — har mas'ul bir qator: kim kutyapti, qancha vaqtdan beri, bugun
 * nima qildi. Operator doim ko'rinadi (noli bilan ham), rahbar va menejer — faqat
 * o'zida murojaat bo'lsa. Qator bosilsa ro'yxat shu odam bilan ochiladi.
 */
export function LeadTeamTable({ team, today, now }: { team: InboxTeam; today: TeamToday | null; now: number }) {
  const { t } = useTranslation();
  const minutes = (iso: string) => Math.max(1, Math.round((now - Date.parse(iso)) / 60_000));
  const rows = [
    {
      key: 'none',
      to: '/order-requests?scope=unowned',
      name: t(`${K}.free`),
      hint: t(`${K}.freeHint`),
      online: false,
      avatar: (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground">
          <UserRoundX className="size-4" aria-hidden />
        </span>
      ),
      line: team.unassigned,
      today: null,
    },
    ...team.members
      .filter((m) => m.owner.role === 'operator' || m.open > 0)
      .map((m) => ({
        key: m.owner.id,
        to: `/order-requests?scope=all&owner=${m.owner.id}`,
        name: m.owner.fullName ?? '—',
        hint: m.owner.online
          ? t('orderRequests.overview.online')
          : m.owner.lastSeenAt
            ? t(`${K}.seen`, { time: formatDurationMinutes(roughMinutes(minutes(m.owner.lastSeenAt)), t) })
            : t(`${K}.never`),
        online: m.owner.online,
        avatar: (
          <UserAvatar
            avatarUrl={m.owner.avatarUrl ?? null}
            fullName={m.owner.fullName ?? '—'}
            className="size-9"
            fallbackClassName="bg-muted text-sm font-semibold text-foreground"
          />
        ),
        line: m,
        today: today?.get(m.owner.id) ?? { took: 0, converted: 0 },
      })),
  ].map((r) => {
    const late = lateCount(r.line, now);
    const first = r.line.leads.find((l) => l.kind === 'waiting');
    const oldest = first?.since;
    return {
      ...r,
      wait: oldest ? formatDurationMinutes(minutes(oldest), t) : null,
      waitTone: first ? WAIT_TONE[waitTone(first, now)] : '',
      state: late ? (
        <Badge variant={late > r.line.dueOverdue ? 'danger' : 'warning'} className="whitespace-nowrap">
          {t(`${K}.late`, { count: late })}
        </Badge>
      ) : r.line.leads.length ? (
        <Badge variant="muted" className="whitespace-nowrap">
          {t(`${K}.waits`, { count: r.line.leads.length })}
        </Badge>
      ) : (
        <Badge variant="success" className="whitespace-nowrap">
          {t(`${K}.clear`)}
        </Badge>
      ),
    };
  });
  type Row = (typeof rows)[number];
  const who = (r: Row) => (
    <span className="flex min-w-0 items-center gap-3">
      {r.avatar}
      <span className="min-w-0">
        <span className="block break-words font-semibold leading-snug">{r.name}</span>
        <span className={cn('block text-[13px] font-normal leading-snug', r.online ? 'text-primary' : 'text-muted-foreground')}>
          {r.hint}
        </span>
      </span>
    </span>
  );
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t(`${K}.title`)}</h2>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-lg:hidden">
        <Table>
          <TableHeader className="[&_th]:whitespace-normal [&_th]:leading-snug">
            <TableRow>
              <TableHead className="min-w-56">{t(`${K}.col.who`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.col.waiting`)}</TableHead>
              <TableHead>{t(`${K}.col.oldest`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.col.due`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.col.open`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.col.took`)}</TableHead>
              <TableHead className="text-center">{t(`${K}.col.converted`)}</TableHead>
              <TableHead>{t(`${K}.col.state`)}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="tabular-nums">
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell>
                  <Link to={r.to} className="block hover:underline">
                    {who(r)}
                  </Link>
                </TableCell>
                <TableCell className="text-center">{r.line.waiting}</TableCell>
                <TableCell className={cn('whitespace-nowrap', r.waitTone)}>{r.wait ?? '–'}</TableCell>
                <TableCell className={cn('text-center', r.line.dueOverdue && WAIT_TONE.late)}>{r.line.dueOverdue}</TableCell>
                <TableCell className="text-center">{r.line.open}</TableCell>
                <TableCell className="text-center">{r.today ? r.today.took : '–'}</TableCell>
                <TableCell className="text-center">{r.today ? r.today.converted : '–'}</TableCell>
                <TableCell>
                  <Link to={r.to}>{r.state}</Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="divide-y divide-divider overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] lg:hidden">
        {rows.map((r) => (
          <li key={r.key}>
            <Link to={r.to} className="flex items-center gap-2 p-4 text-sm">
              <span className="min-w-0 flex-1 space-y-2">
                {who(r)}
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-12">
                  {r.state}
                  {r.wait ? <span className={cn('text-[13px]', r.waitTone)}>{t(`${K}.longest`, { time: r.wait })}</span> : null}
                  <span className="text-[13px] text-muted-foreground">
                    {t(r.today ? `${K}.phoneFacts` : `${K}.phoneOpen`, {
                      open: r.line.open,
                      took: r.today?.took ?? 0,
                      converted: r.today?.converted ?? 0,
                    })}
                  </span>
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
