import { lowerFirst } from '@/modules/text/join-text';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  FileText,
  MoreHorizontal,
  Megaphone,
  Pencil,
  Pin,
  Send,
  Users,
} from 'lucide-react';
import {
  ConfirmDialog,
  DetailFact,
  DetailFacts,
  DetailHeader,
  DetailLayout,
  DetailSection,
  DetailStatus,
  EmptyState,
  InfoCallout,
  LoadingState,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { mediaUrl } from '@/lib/media-url';
import {
  announcementTimeLeft,
  botLineKey,
  useAnnouncement,
  useAnnouncementAction,
  useAnnouncementAudience,
  type Announcement,
  type AnnouncementPhase,
} from '@/modules/announcements';

const PHASE_TONE: Record<AnnouncementPhase, 'success' | 'info' | 'neutral' | 'warning'> = {
  active: 'success',
  scheduled: 'info',
  draft: 'warning',
  ended: 'neutral',
};

/** E'lon sahifasi (`/announcements/:id`) — tafsilot andozasi bo'yicha. */
export function AnnouncementViewPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { data, isLoading } = useAnnouncement(id);
  if (isLoading) return <LoadingState />;
  if (!data) return <EmptyState scene="notFound" title={t('announcements.form.notFound')} />;
  return <AnnouncementView a={data} />;
}

type Act = 'end' | 'cancelBot' | 'remove';

function AnnouncementView({ a }: { a: Announcement }) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const audience = useAnnouncementAudience(a.audience);
  const action = useAnnouncementAction();
  const [pending, setPending] = useState<Act | null>(null);
  const photo = mediaUrl(a.photo);
  const left = announcementTimeLeft(a);
  const botKey = botLineKey(a);
  const botRunning = a.bot.status === 'scheduled' || a.bot.status === 'sending';
  const live = a.status === 'published' && (a.phase === 'active' || a.phase === 'scheduled');
  const period = a.endsAt
    ? `${formatDate(a.startsAt)} — ${formatDate(a.endsAt)}`
    : t('announcements.periodOpen', { from: formatDate(a.startsAt) });

  const run = (act: Act) =>
    action.mutate(
      { id: a.id, action: act },
      {
        onSuccess: () => {
          appToast.success(
            act === 'end'
              ? 'announcements.actions.ended'
              : act === 'cancelBot'
                ? 'announcements.actions.cancelled'
                : 'announcements.actions.removed',
          );
          setPending(null);
          if (act === 'remove') navigate('/announcements');
        },
        onError: (e) => appToast.fromError(e),
      },
    );

  const sentShare = a.bot.total > 0 ? Math.round((a.bot.sent / a.bot.total) * 100) : 0;

  return (
    <div className="space-y-5">
      <DetailHeader
        back={{ to: '/announcements', label: t('announcements.title') }}
        title={a.title}
        icon={Megaphone}
        media={photo ? <img src={photo} alt="" className="size-full object-cover" /> : undefined}
        badges={
          <>
            <DetailStatus tone={PHASE_TONE[a.phase]}>{t(`announcements.tabs.${a.phase}`)}</DetailStatus>
            <DetailStatus>{t(`announcements.kind.${a.kind}`)}</DetailStatus>
          </>
        }
        facts={
          <>
            <DetailFact icon={CalendarDays}>
              {period}
              {left.key === 'daysLeft' || left.key === 'endsToday'
                ? `, ${lowerFirst(t(`announcements.view.${left.key}`, { count: left.count ?? 0 }))}`
                : ''}
            </DetailFact>
            <DetailFact icon={Users}>
              {t(`announcements.audience.${a.audience}`)}
              {audience.data ? `, ${lowerFirst(t('announcements.view.people', { count: audience.data.total }))}` : ''}
            </DetailFact>
            {a.pinned ? <DetailFact icon={Pin}>{t('announcements.pinned')}</DetailFact> : null}
          </>
        }
        actions={
          <>
            <Button variant="outline" asChild className="phone-icon">
              <Link to={`/announcements/${a.id}/edit`}>
                <Pencil className="size-4" />
                <span>{t('announcements.actions.edit')}</span>
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label={t('announcements.actions.more')}>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {live ? (
                  <DropdownMenuItem onSelect={() => setPending('end')}>
                    {t('announcements.actions.end')}
                  </DropdownMenuItem>
                ) : null}
                {botRunning ? (
                  <DropdownMenuItem onSelect={() => setPending('cancelBot')}>
                    {t('announcements.actions.cancelBot')}
                  </DropdownMenuItem>
                ) : null}
                {a.bot.status !== 'sending' ? (
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() => setPending('remove')}
                  >
                    {t('announcements.actions.remove')}
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {a.promoStopped ? (
        <InfoCallout tone="warning">{t('announcements.view.promoStopped')}</InfoCallout>
      ) : null}

      {/* Xulosa qatori — botda hozir nima bo'layotgani. */}
      <DetailSection
        icon={Send}
        tone="info"
        title={t(`announcements.botLine.${botKey}`, {
          date: a.bot.sendAt ? formatDateTime(a.bot.sendAt) : '',
          sent: a.bot.sent,
          total: a.bot.total,
        })}
        description={
          botKey === 'none'
            ? t('announcements.view.kabinetOnly')
            : a.bot.optedOut > 0
              ? t('announcements.view.optedOut', { count: a.bot.optedOut })
              : undefined
        }
        action={
          botRunning ? (
            <Button variant="outline" onClick={() => setPending('cancelBot')}>
              {t('announcements.view.stop')}
            </Button>
          ) : undefined
        }
      >
        {a.bot.status === 'sending' || a.bot.status === 'sent' ? (
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-sky-500" style={{ width: `${sentShare}%` }} />
          </div>
        ) : null}
      </DetailSection>

      <DetailLayout
        aside={
          <DetailSection title={t('announcements.view.info')}>
            <DetailFacts
              rows={[
                { label: t('announcements.form.button'), value: t(`announcements.button.${a.button}`) },
                ...(a.button === 'order'
                  ? [{ label: t('announcements.form.service'), value: a.service?.name ?? t('announcements.form.serviceAll') }]
                  : []),
                { label: t('announcements.form.audience'), value: t(`announcements.audience.${a.audience}`) },
                { label: t('announcements.form.startsAt'), value: formatDateTime(a.startsAt) },
                { label: t('announcements.form.endsAt'), value: a.endsAt ? formatDateTime(a.endsAt) : t('announcements.view.noEnd') },
                ...(a.bot.sendAt ? [{ label: t('announcements.view.botRow'), value: formatDateTime(a.bot.sendAt) }] : []),
              ]}
            />
          </DetailSection>
        }
      >
        <DetailSection
          icon={BarChart3}
          tone="primary"
          title={t('announcements.view.result')}
          description={t('announcements.view.resultHint')}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['views', a.stats.views],
                ['clicks', a.stats.clicks],
                ['requests', a.stats.requests],
                ['orders', a.stats.orders ?? 0],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-muted/50 p-3.5">
                <p className="text-xs text-muted-foreground">{t(`announcements.metrics.${k}`)}</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          {a.stats.later ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {t('announcements.view.later', { count: a.stats.later })}
            </p>
          ) : null}
        </DetailSection>

        <DetailSection
          icon={FileText}
          title={t('announcements.view.content')}
          description={t('announcements.view.contentHint')}
        >
          <div className="flex flex-col gap-4 sm:flex-row">
            {photo ? (
              <img src={photo} alt="" className="h-40 w-full rounded-xl object-cover sm:w-60 sm:shrink-0" />
            ) : null}
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/85">
              {a.body || t('announcements.view.noBody')}
            </p>
          </div>
        </DetailSection>
      </DetailLayout>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending ? t(`announcements.actions.${pending}`) : ''}
        description={
          pending === 'end'
            ? t('announcements.actions.endConfirm')
            : pending === 'cancelBot'
              ? t('announcements.actions.cancelConfirm')
              : t('announcements.actions.removeConfirm')
        }
        confirmVariant={pending === 'remove' ? 'destructive' : 'default'}
        isLoading={action.isPending}
        onConfirm={() => pending && run(pending)}
      />
    </div>
  );
}
