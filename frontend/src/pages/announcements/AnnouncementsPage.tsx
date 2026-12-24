import { lowerFirst } from '@/modules/text/join-text';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellOff,
  ChevronRight,
  Eye,
  MousePointerClick,
  Newspaper,
  Pin,
  Plus,
  PhoneIncoming,
  Megaphone,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import {
  ANNOUNCEMENT_TABS,
  announcementTimeLeft,
  announcementTotals,
  botLineKey,
  useAnnouncements,
  type Announcement,
  type AnnouncementPhase,
} from '@/modules/announcements';

/** «E'lonlar» — mijozlar uchun aksiya va yangiliklar (faqat rahbar). */
export function AnnouncementsPage() {
  const { t } = useTranslation();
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
  const newButton = (
    <Button asChild>
      <Link to="/announcements/new">
        <Plus className="size-4" />
        {t('announcements.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('announcements.title')}
        description={t('announcements.subtitle')}
        icon={Megaphone}
        primary={{ label: t('announcements.new'), shortLabel: t('common.actions.new'), icon: Plus, to: '/announcements/new' }}
      />

      {isLoading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        // `EmptyState` o'zi karta chizadi — ustidan yana karta qo'yilmaydi.
        <EmptyState
          title={t('announcements.empty')}
          description={t('announcements.emptyHint')}
          action={newButton}
        />
      ) : (
        <>
          {data && !data.botReady ? (
            <InfoCallout tone="info">{t('announcements.bot.notReady')}</InfoCallout>
          ) : null}

          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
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
                <Metric icon={Eye} label={t('announcements.metrics.views')} value={totals.views} />
                <Metric icon={MousePointerClick} label={t('announcements.metrics.clicks')} value={totals.clicks} />
                <Metric icon={PhoneIncoming} label={t('announcements.metrics.requests')} value={totals.requests} />
                <Metric icon={BellOff} label={t('announcements.metrics.optedOut')} value={totals.optedOut} />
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

          {shown.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                {t('announcements.emptyTab')}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {shown.map((a) => (
                <AnnouncementRow key={a.id} a={a} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-card text-foreground/70 shadow-sm">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-bold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

/** Ro'yxat qatori — rasm, nom, muddat va qolgan vaqt, botga yuborish, natija. */
function AnnouncementRow({ a }: { a: Announcement }) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const photo = mediaUrl(a.photo);
  const left = announcementTimeLeft(a);
  const period = a.endsAt
    ? `${formatDate(a.startsAt)} — ${formatDate(a.endsAt)}`
    : t('announcements.periodOpen', { from: formatDate(a.startsAt) });
  const botKey = botLineKey(a);
  const botLabel = t(`announcements.botLine.${botKey}`, {
    date: a.bot.sendAt ? formatDateTime(a.bot.sendAt) : '',
    sent: a.bot.sent,
    total: a.bot.total,
  });
  const progress = a.bot.total > 0 ? Math.round((a.bot.sent / a.bot.total) * 100) : 0;
  const showBar = a.bot.status === 'sending' || a.bot.status === 'sent';

  return (
    <Link
      to={`/announcements/${a.id}`}
      className="flex items-center gap-4 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)] ring-1 ring-border/60 transition-shadow hover:shadow-(--shadow-float) sm:p-4"
    >
      {photo ? (
        <img src={photo} alt="" className="h-16 w-24 shrink-0 rounded-xl object-cover sm:h-20 sm:w-28" />
      ) : (
        <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground sm:h-20 sm:w-28">
          <Newspaper className="size-6" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-base font-semibold">{a.title}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {t(`announcements.kind.${a.kind}`)}
          </span>
          {a.pinned ? <Pin className="size-3.5 text-muted-foreground" aria-label={t('announcements.pinned')} /> : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {period}
          {a.promoStopped ? (
            <span className="font-semibold text-foreground">{`, ${lowerFirst(t('announcements.promoStopped'))}`}</span>
          ) : null}
          {left.key === 'daysLeft' || left.key === 'endsToday' ? (
            <>
              {', '}
              <span className="font-semibold text-foreground">
                {t(`announcements.view.${left.key}`, { count: left.count ?? 0 })}
              </span>
            </>
          ) : null}
          {', '}
          {lowerFirst(t(`announcements.audience.${a.audience}`))}
        </p>
        <p className={cn('flex items-center gap-2 text-xs', showBar ? 'text-sky-700 dark:text-sky-300' : 'text-muted-foreground')}>
          {showBar ? (
            <span className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-sky-500" style={{ width: `${progress}%` }} />
            </span>
          ) : null}
          {botLabel}
        </p>
      </div>
      <div className="hidden shrink-0 gap-6 text-right sm:flex">
        <div>
          <p className="text-lg font-bold tabular-nums">{a.stats.views}</p>
          <p className="text-xs text-muted-foreground">{t('announcements.cols.views')}</p>
        </div>
        <div>
          <p className="text-lg font-bold tabular-nums">{a.stats.requests}</p>
          <p className="text-xs text-muted-foreground">{t('announcements.cols.requests')}</p>
        </div>
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
