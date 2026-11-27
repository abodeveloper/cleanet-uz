import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MoreHorizontal, Newspaper, Pin, Plus } from 'lucide-react';
import {
  ConfirmDialog,
  EmptyState,
  InfoCallout,
  LoadingState,
  PageHeader,
  StatCard,
} from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { mediaUrl } from '@/lib/media-url';
import {
  ANNOUNCEMENT_TABS,
  announcementTotals,
  botLineKey,
  useAnnouncementAction,
  useAnnouncements,
  type Announcement,
  type AnnouncementPhase,
} from '@/modules/announcements';

type PendingAction = { id: string; action: 'end' | 'cancelBot' | 'remove' } | null;

/** «E'lonlar» — mijozlar uchun aksiya va yangiliklar (faqat rahbar). */
export function AnnouncementsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, isLoading } = useAnnouncements();
  const items = useMemo(() => data?.items ?? [], [data]);
  const totals = announcementTotals(items);
  const counts = useMemo(() => {
    const c: Record<AnnouncementPhase, number> = { active: 0, scheduled: 0, draft: 0, ended: 0 };
    for (const a of items) c[a.phase] += 1;
    return c;
  }, [items]);
  const [tab, setTab] = useState<AnnouncementPhase>('active');
  const shown = items.filter((a) => a.phase === tab);
  const [pending, setPending] = useState<PendingAction>(null);
  const action = useAnnouncementAction();

  const confirm = () => {
    if (!pending) return;
    action.mutate(pending, {
      onSuccess: () => {
        appToast.success(
          pending.action === 'end'
            ? 'announcements.actions.ended'
            : pending.action === 'cancelBot'
              ? 'announcements.actions.cancelled'
              : 'announcements.actions.removed',
        );
        setPending(null);
      },
      onError: (e) => appToast.fromError(e),
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('announcements.title')}
        description={t('announcements.subtitle')}
        icon={Newspaper}
        action={
          <Button asChild>
            <Link to="/announcements/new">
              <Plus className="size-4" />
              {t('announcements.new')}
            </Link>
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              title={t('announcements.empty')}
              description={t('announcements.emptyHint')}
              action={
                <Button asChild>
                  <Link to="/announcements/new">
                    <Plus className="size-4" />
                    {t('announcements.new')}
                  </Link>
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {data && !data.botReady ? (
            <InfoCallout tone="info">{t('announcements.bot.notReady')}</InfoCallout>
          ) : null}

          <Card>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <p className="text-base font-semibold">
                {totals.active > 0
                  ? t('announcements.summary', {
                      count: totals.active,
                      views: totals.views,
                      requests: totals.requests,
                    })
                  : t('announcements.summaryNone')}
              </p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard label={t('announcements.metrics.views')} value={totals.views} />
                <StatCard label={t('announcements.metrics.clicks')} value={totals.clicks} />
                <StatCard label={t('announcements.metrics.requests')} value={totals.requests} />
                <StatCard label={t('announcements.metrics.optedOut')} value={totals.optedOut} />
              </div>
            </CardContent>
          </Card>

          <Tabs value={tab} onValueChange={(v) => setTab(v as AnnouncementPhase)}>
            <div className={segmentTabsShell}>
              <TabsList className={segmentTabsList}>
                {ANNOUNCEMENT_TABS.map((p) => (
                  <TabsTrigger key={p} value={p} className={segmentTabsTrigger}>
                    {t(`announcements.tabs.${p}`)}
                    <span className={segmentTabsCountBadge}>{counts[p]}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>

          <Card>
            <CardContent className="p-0">
              {shown.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  {t('announcements.emptyTab')}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('announcements.cols.title')}</TableHead>
                      <TableHead>{t('announcements.cols.period')}</TableHead>
                      <TableHead>{t('announcements.cols.audience')}</TableHead>
                      <TableHead>{t('announcements.cols.bot')}</TableHead>
                      <TableHead className="text-right">{t('announcements.cols.views')}</TableHead>
                      <TableHead className="text-right">{t('announcements.cols.requests')}</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((a) => (
                      <AnnouncementRow
                        key={a.id}
                        a={a}
                        onOpen={() => navigate(`/announcements/${a.id}`)}
                        onAction={(act) => setPending({ id: a.id, action: act })}
                      />
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={
          pending?.action === 'end'
            ? t('announcements.actions.end')
            : pending?.action === 'cancelBot'
              ? t('announcements.actions.cancelBot')
              : t('announcements.actions.remove')
        }
        description={
          pending?.action === 'end'
            ? t('announcements.actions.endConfirm')
            : pending?.action === 'cancelBot'
              ? t('announcements.actions.cancelConfirm')
              : t('announcements.actions.removeConfirm')
        }
        confirmVariant={pending?.action === 'remove' ? 'destructive' : 'default'}
        isLoading={action.isPending}
        onConfirm={confirm}
      />
    </div>
  );
}

function AnnouncementRow({
  a,
  onOpen,
  onAction,
}: {
  a: Announcement;
  onOpen: () => void;
  onAction: (action: 'end' | 'cancelBot' | 'remove') => void;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const photo = mediaUrl(a.photo);
  const period = a.endsAt
    ? `${formatDate(a.startsAt)} — ${formatDate(a.endsAt)}`
    : t('announcements.periodOpen', { from: formatDate(a.startsAt) });
  const botKey = botLineKey(a);
  const botOn = botKey === 'sent' || botKey === 'sending';
  const live = a.phase === 'active' || a.phase === 'scheduled';
  const botRunning = a.bot.status === 'scheduled' || a.bot.status === 'sending';

  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      <TableCell>
        <div className="flex items-center gap-3">
          {photo ? (
            <img src={photo} alt="" className="h-10 w-14 shrink-0 rounded-md object-cover" />
          ) : (
            <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Newspaper className="size-4" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium">{a.title}</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              {t(`announcements.kind.${a.kind}`)}
              {a.pinned ? (
                <>
                  <span aria-hidden="true">·</span>
                  <Pin className="size-3" />
                  {t('announcements.pinned')}
                </>
              ) : null}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm">{period}</TableCell>
      <TableCell className="text-sm">{t(`announcements.audience.${a.audience}`)}</TableCell>
      <TableCell className="text-sm">
        <span className={botOn ? 'font-medium text-primary' : 'text-muted-foreground'}>
          {t(`announcements.botLine.${botKey}`, {
            date: a.bot.sendAt ? formatDateTime(a.bot.sendAt) : '',
            sent: a.bot.sent,
            total: a.bot.total,
          })}
        </span>
      </TableCell>
      <TableCell className="text-right tabular-nums">{a.stats.views}</TableCell>
      <TableCell className="text-right tabular-nums">{a.stats.requests}</TableCell>
      <TableCell onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('announcements.actions.edit')}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onOpen}>{t('announcements.actions.edit')}</DropdownMenuItem>
            {live && a.status === 'published' ? (
              <DropdownMenuItem onSelect={() => onAction('end')}>
                {t('announcements.actions.end')}
              </DropdownMenuItem>
            ) : null}
            {botRunning ? (
              <DropdownMenuItem onSelect={() => onAction('cancelBot')}>
                {t('announcements.actions.cancelBot')}
              </DropdownMenuItem>
            ) : null}
            {a.bot.status !== 'sending' ? (
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() => onAction('remove')}
              >
                {t('announcements.actions.remove')}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}
