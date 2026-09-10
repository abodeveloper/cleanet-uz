import { Link, useParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  Archive,
  CheckCircle2,
  ChevronDown,
  Droplets,
  ExternalLink,
  History,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Ruler,
  Sun,
  TriangleAlert,
  Users,
  Wallet,
} from 'lucide-react';
import {
  useItemDetail,
  useItemRewashHistory,
  formatShortId,
  isTerminalItemStatus,
  type ItemDetail,
} from '@/modules/orders';
import {
  collectItemPhysicalLocations,
  physicalLocationLabelKey,
  type PhysicalLocationCode,
} from '@/modules/orders/utils/physical-locations';
import type { WasherShare } from '@/modules/orders/types/order.types';
import {
  formatWorkShare,
  groupItemWorkSessions,
  type ItemWorkSession,
} from '@/modules/orders/utils/item-work-sessions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import {
  TerminalItemBadge,
  TerminalItemNote,
} from '@/components/orders/TerminalItemNote';
import { Button } from '@/components/ui/button';
import { OrderActivityTimeline } from '@/components/orders/OrderActivityTimeline';
import { ItemStageTimeline } from '@/components/orders/OrderStageTimeline';
import { DefectView } from '@/components/orders/DefectView';
import { RewashHistoryList } from '@/components/orders/RewashHistoryList';
import { LeadStar } from '@/components/orders/TeamShareList';
import { RewashBadge } from '@/pages/tasks/TaskCards';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { LossResolutionCard } from '@/components/orders/LossResolutionCard';
import { UserAvatar } from '@/components/common';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { mediaUrl } from '@/lib/media-url';
import {
  formatMoney,
  formatMeasureValue,
  formatSqMeterLabel,
  cn,
} from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { surfaceInsetPanel } from '@/lib/semantic-surfaces';

function measureText(item: ItemDetail): string {
  if (item.unitType === 'piece') {
    return `${item.quantity} dona`;
  }
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : '—';
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || '—'
  );
}

function FactChip({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Ruler;
  label: string;
  value: ReactNode;
}) {
  if (value == null || value === '' || value === '—') return null;
  return (
    <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-border/70 bg-card px-3 py-2.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-semibold leading-snug text-foreground">
          {value}
        </p>
      </div>
    </div>
  );
}

function TeamMemberRow({
  member,
  leadLabel,
}: {
  member: WasherShare;
  leadLabel: string;
}) {
  const share = formatWorkShare(member.share);
  return (
    <li className="flex items-center gap-2.5">
      <UserAvatar
        fullName={member.workerName}
        className="size-9"
        fallbackClassName="bg-primary/15 text-xs font-semibold text-primary"
      />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium">
            {member.workerName}
          </span>
          {member.isLead ? <LeadStar label={leadLabel} /> : null}
        </p>
        {share ? (
          <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
            {share}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function TeamCard({
  title,
  icon: Icon,
  members,
  emptyLabel,
  leadLabel,
  tone,
  embedded = false,
}: {
  title: string;
  icon: typeof Droplets;
  members: WasherShare[];
  emptyLabel: string;
  leadLabel: string;
  tone: 'wash' | 'pack';
  /** Collapse / boshqa kartaning ichida — chegarali Card emas. */
  embedded?: boolean;
}) {
  const header = (
    <div className="flex items-center gap-2 text-sm font-semibold">
      <span
        className={cn(
          'flex size-8 items-center justify-center rounded-lg',
          tone === 'wash' &&
            'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
          tone === 'pack' &&
            'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
        )}
      >
        <Icon className="size-3.5" />
      </span>
      {title}
      {members.length > 0 ? (
        <Badge variant="muted" className="ml-auto h-5 px-1.5 text-[10px]">
          {members.length}
        </Badge>
      ) : null}
    </div>
  );

  const body =
    members.length === 0 ? (
      <p className="text-sm text-muted-foreground">{emptyLabel}</p>
    ) : (
      <ul className="space-y-3">
        {members.map((m) => (
          <TeamMemberRow
            key={m.workerId}
            member={m}
            leadLabel={leadLabel}
          />
        ))}
      </ul>
    );

  if (embedded) {
    return (
      <div
        className={cn(
          surfaceInsetPanel(),
          'space-y-3 px-3.5 py-3',
          tone === 'wash' && 'border-sky-200/70 dark:border-sky-400/25',
          tone === 'pack' && 'border-emerald-200/70 dark:border-emerald-400/25',
        )}
      >
        {header}
        {body}
      </div>
    );
  }

  return (
    <Card
      className={cn(
        'overflow-hidden',
        tone === 'wash' && 'border-sky-200/80 dark:border-sky-900/50',
        tone === 'pack' && 'border-emerald-200/80 dark:border-emerald-900/50',
      )}
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg',
              tone === 'wash' &&
                'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
              tone === 'pack' &&
                'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
            )}
          >
            <Icon className="size-3.5" />
          </span>
          {title}
          {members.length > 0 ? (
            <Badge variant="muted" className="ml-auto h-5 px-1.5 text-[10px]">
              {members.length}
            </Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

function WorkSessionCard({
  session,
  formatDateTime,
  roleLabel,
}: {
  session: ItemWorkSession;
  formatDateTime: (iso: string) => string;
  roleLabel: (role: string | null) => string;
}) {
  const { t } = useTranslation();
  const { rewashCategories } = useLabels();
  const isWash = session.role === 'washer';
  const rewashText = formatRewashDisplay(rewashCategories, {
    category: session.rewashCategory,
    extraCategories: session.rewashExtraCategories,
    note: session.rewashReason,
  });

  return (
    <li
      className={cn(
        'rounded-xl border p-3.5',
        session.status === 'returned'
          ? 'border-amber-200/90 bg-amber-50/40 dark:border-amber-800/40 dark:bg-amber-950/20'
          : 'border-border/70 bg-card',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg',
              isWash
                ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
            )}
          >
            {isWash ? (
              <Droplets className="size-3.5" />
            ) : (
              <Package className="size-3.5" />
            )}
          </span>
          <div>
            <p className="text-sm font-semibold">
              {isWash
                ? t('itemDetail.sessionWash')
                : t('itemDetail.sessionPack')}
            </p>
            {session.completedAt ? (
              <p className="text-xs tabular-nums text-muted-foreground">
                {formatDateTime(session.completedAt)}
              </p>
            ) : null}
          </div>
        </div>
        {session.status === 'returned' ? (
          <Badge variant="warning" className="gap-1">
            <RefreshCw className="size-3" />
            {t('tasks.workLog.returned')}
          </Badge>
        ) : (
          <Badge variant="success" className="gap-1">
            <CheckCircle2 className="size-3" />
            {t('tasks.workLog.counted')}
          </Badge>
        )}
      </div>

      <ul className="mt-3 space-y-2 border-t border-border/50 pt-3">
        {session.workers.map((w, i) => {
          const share = formatWorkShare(w.share);
          return (
            <li key={`${w.workerName}-${i}`} className="flex items-center gap-2">
              <UserAvatar
                fullName={w.workerName}
                className="size-7"
                fallbackClassName="bg-muted text-[10px] font-semibold"
              />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {w.workerName}
              </span>
              {share ? (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {share}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>

      {session.status === 'returned' &&
      (rewashText || session.returnedByName) ? (
        <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
          {rewashText}
          {session.returnedByName ? (
            <span>
              {rewashText ? ' · ' : ''}
              {t('tasks.queue.rewashHistoryBy', {
                who: `${session.returnedByName}${
                  session.returnedByRole
                    ? ` · ${roleLabel(session.returnedByRole)}`
                    : ''
                }`,
              })}
            </span>
          ) : null}
        </p>
      ) : null}
    </li>
  );
}

export function ItemDetailPage() {
  const { orderId, itemId } = useParams<{ orderId: string; itemId: string }>();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, serviceUnits, roles, rewashCategories } = useLabels();
  const { data: item, isLoading, isError } = useItemDetail(itemId ?? '');
  const showRewashHistory =
    !!item && ((item.rewashCount ?? 0) > 0 || item.isRewash);
  const {
    data: rewashHistory,
    isLoading: rewashHistoryLoading,
  } = useItemRewashHistory(itemId ?? '', showRewashHistory);

  if (isLoading) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    );
  }
  if (isError || !item) {
    return (
      <div className="space-y-4">
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t('itemDetail.notFound')}
        </p>
        <div className="text-center">
          <Button variant="outline" asChild>
            <Link to={orderId ? `/orders/${orderId}` : '/orders'}>
              <ArrowLeft size={16} />
              {t('common.actions.back')}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const backTo = `/orders/${item.orderId}`;
  const roleLabel = (r: string | null) => (r ? (roles[r] ?? r) : '');
  const sessions = groupItemWorkSessions(item.workLog);
  const washers = [...item.washers].sort(
    (a, b) => Number(b.isLead) - Number(a.isLead) || Number(b.share) - Number(a.share),
  );
  const packagers = [...item.packagers].sort(
    (a, b) => Number(b.isLead) - Number(a.isLead) || Number(b.share) - Number(a.share),
  );
  const locationEntries = collectItemPhysicalLocations(item, {
    itemStatus: item.itemStatus,
  });
  const isLost = item.itemStatus === 'lost';
  const removed = isTerminalItemStatus(item.itemStatus);

  const workshopHistory = (embedded: boolean) => (
    <>
      <ItemStageTimeline item={item} embedded={embedded} />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-primary" />
          <h2
            className={cn(
              'font-semibold',
              embedded ? 'text-sm' : 'text-base',
            )}
          >
            {t('itemDetail.teamTitle')}
          </h2>
        </div>
        {!embedded ? (
          <p className="text-sm text-muted-foreground">
            {t('itemDetail.teamHint')}
          </p>
        ) : null}
        <div
          className={cn(
            'grid gap-4 sm:grid-cols-2',
            embedded && 'gap-5 border-t border-border/50 pt-3',
          )}
        >
          <TeamCard
            title={t('itemDetail.washTeam')}
            icon={Droplets}
            members={washers}
            emptyLabel={t('itemDetail.teamEmpty')}
            leadLabel={t('tasks.washers.lead')}
            tone="wash"
            embedded={embedded}
          />
          <TeamCard
            title={t('itemDetail.packTeam')}
            icon={Package}
            members={packagers}
            emptyLabel={t('itemDetail.teamEmpty')}
            leadLabel={t('tasks.washers.lead')}
            tone="pack"
            embedded={embedded}
          />
        </div>
      </section>

      {sessions.length > 0 ? (
        embedded ? (
          <section className="space-y-3 border-t border-border/50 pt-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <History className="size-4 text-primary" />
              {t('itemDetail.attemptsTitle')}
            </h3>
            <ol className="space-y-3">
              {sessions.map((session) => (
                <WorkSessionCard
                  key={session.key}
                  session={session}
                  formatDateTime={formatDateTime}
                  roleLabel={roleLabel}
                />
              ))}
            </ol>
          </section>
        ) : (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-primary" />
                {t('itemDetail.attemptsTitle')}
              </CardTitle>
              <p className="text-sm font-normal text-muted-foreground">
                {t('itemDetail.attemptsHint')}
              </p>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {sessions.map((session) => (
                  <WorkSessionCard
                    key={session.key}
                    session={session}
                    formatDateTime={formatDateTime}
                    roleLabel={roleLabel}
                  />
                ))}
              </ol>
            </CardContent>
          </Card>
        )
      ) : null}

      {showRewashHistory ? (
        embedded ? (
          <section className="space-y-3 border-t border-border/50 pt-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-orange-700 dark:text-orange-300">
              <RefreshCw className="size-4" />
              {t('tasks.queue.rewashHistoryTitle')}
              {(item.rewashCount ?? 0) > 0 ? (
                <Badge variant="muted" className="ml-auto h-5 px-1.5 text-[10px]">
                  {item.rewashCount}
                </Badge>
              ) : null}
            </h3>
            <RewashHistoryList
              entries={rewashHistory}
              isLoading={rewashHistoryLoading}
            />
          </section>
        ) : (
          <Card className="border-orange-200/80 dark:border-orange-900/40">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <RefreshCw className="size-4 text-orange-600" />
                {t('tasks.queue.rewashHistoryTitle')}
                {(item.rewashCount ?? 0) > 0 ? (
                  <Badge
                    variant="muted"
                    className="ml-auto h-5 px-1.5 text-[10px]"
                  >
                    {item.rewashCount}
                  </Badge>
                ) : null}
              </CardTitle>
              <p className="text-sm font-normal text-muted-foreground">
                {t('itemDetail.rewashHistoryHint')}
              </p>
            </CardHeader>
            <CardContent>
              <RewashHistoryList
                entries={rewashHistory}
                isLoading={rewashHistoryLoading}
              />
            </CardContent>
          </Card>
        )
      ) : null}
    </>
  );

  return (
    <div className="w-full space-y-6">
      {/* Header — OrderDetail bilan bir xil back tugma */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="whitespace-nowrap font-mono text-xl font-bold tracking-tight sm:text-2xl">
              {formatShortId(item.shortId)}
            </h1>
            {removed ? (
              <TerminalItemBadge item={item} />
            ) : (
              <StatusBadge status={item.itemStatus} labels={orderStatus} />
            )}
            {item.isRewash ? <RewashBadge itemStatus={item.itemStatus} /> : null}
          </div>
          {removed ? <TerminalItemNote item={item} className="mt-1" /> : null}
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{item.serviceName}</span>
            {item.unitType ? (
              <span> · {serviceUnits[item.unitType] ?? ''}</span>
            ) : null}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <Link to={backTo} className="font-medium text-primary hover:underline">
              {t('itemDetail.orderLink', { number: item.orderNumber ?? '' })}
            </Link>
            {item.customerFullName ? (
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5" />
                {item.customerFullName}
              </span>
            ) : null}
            {item.customerPhone ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="size-3.5" />
                {formatPhoneOrDash(item.customerPhone)}
              </span>
            ) : null}
          </div>
        </div>
        <Button variant="outline" asChild className="w-full sm:w-auto">
          <Link to={backTo}>
            <ArrowLeft size={16} />
            {t('common.actions.back')}
          </Link>
        </Button>
      </div>

      {/* Tezkor faktlar — vaqtlar stage timeline da */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <FactChip
          icon={Ruler}
          label={t('tasks.fields.dimensions')}
          value={measureText(item)}
        />
        <FactChip
          icon={Wallet}
          label={t('orderDetail.fields.unitPrice')}
          value={item.unitPrice ? formatMoney(item.unitPrice) : null}
        />
        {locationEntries.map((entry) => (
          <FactChip
            key={entry.code}
            icon={itemLocationIcon(entry.code)}
            label={t(physicalLocationLabelKey(entry.code))}
            value={entry.value}
          />
        ))}
        {(item.washCount ?? 0) > 0 ? (
          <FactChip
            icon={Droplets}
            label={t('tasks.queue.washCountLabel')}
            value={t('tasks.queue.washCountValue', {
              count: item.washCount,
            })}
          />
        ) : null}
        {(item.rewashCount ?? 0) > 0 ? (
          <FactChip
            icon={RefreshCw}
            label={t('itemDetail.rewashCountLabel')}
            value={t('itemDetail.rewashCountValue', {
              count: item.rewashCount,
            })}
          />
        ) : null}
      </div>

      {/* Yo'qolgan buyum — faqat holat; tovon/jarima `/losses/:id` da */}
      {item.itemStatus === 'lost' && item.lossResolution ? (
        <LossResolutionCard
          lostReason={item.lostReason}
          lostFromStatus={item.lostFromStatus}
          lostAt={item.lostAt}
          statusLabel={
            item.lostFromStatus
              ? orderStatus[item.lostFromStatus] ?? item.lostFromStatus
              : ''
          }
          resolution={item.lossResolution}
        />
      ) : null}

      {/* Joriy ogohlantirishlar — nuqson / qayta yuvish / dalil */}
      {(item.isRewash ||
        (item.defectPhotos?.length ?? 0) > 0 ||
        !!item.defectNote ||
        !!item.evidenceUrl ||
        !!item.evidenceNote) && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <TriangleAlert className="size-4 text-amber-600" />
            {t('itemDetail.alertsTitle')}
          </h2>

          {item.isRewash ? (
            <div className="space-y-1.5">
              <DefectView
                photos={item.rewashPhotos}
                note={
                  formatRewashDisplay(rewashCategories, {
                    category: item.rewashCategory,
                    extraCategories: item.rewashExtraCategories,
                    note: item.rewashReason,
                  }) || t('tasks.queue.rewashHistoryNoReason')
                }
                title={t('itemDetail.rewashActiveTitle')}
              />
              {item.rewashRequestedByName || item.rewashRequestedByRole ? (
                <p className="px-1 text-xs text-muted-foreground">
                  {t('itemDetail.rewashRequestedBy', {
                    who: [
                      item.rewashRequestedByName,
                      item.rewashRequestedByRole
                        ? roles[item.rewashRequestedByRole] ??
                          item.rewashRequestedByRole
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  })}
                </p>
              ) : null}
            </div>
          ) : null}

          {((item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote) && (
            <DefectView photos={item.defectPhotos} note={item.defectNote} />
          )}

          {(item.evidenceUrl || item.evidenceNote) && (
            <div className="rounded-xl border border-border/70 bg-card px-4 py-3">
              <p className="text-sm font-semibold">
                {t('itemDetail.evidenceTitle')}
              </p>
              {item.evidenceNote ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.evidenceNote}
                </p>
              ) : null}
              {item.evidenceUrl ? (
                <a
                  href={mediaUrl(item.evidenceUrl) ?? '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <ExternalLink className="size-3.5" />
                  {t('orderDetail.fields.evidenceView')}
                </a>
              ) : null}
            </div>
          )}
        </section>
      )}

      {isLost ? (
        <details className="group overflow-hidden rounded-xl border border-border bg-card shadow-sm dark:border-white/10">
          <summary className="flex cursor-pointer list-none items-start gap-3 bg-muted/40 px-4 py-3.5 marker:content-none hover:bg-muted/55 dark:bg-black/25 [&::-webkit-details-marker]:hidden">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground shadow-sm ring-1 ring-border/60 dark:bg-black/40">
              <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {t('itemDetail.workshopHistoryTitle')}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {t('itemDetail.workshopHistoryHint')}
              </p>
            </div>
            <Badge
              variant="outline"
              className="shrink-0 group-open:hidden"
            >
              {t('itemDetail.workshopHistoryOpen')}
            </Badge>
          </summary>
          <div className="space-y-5 border-t border-border/70 bg-card px-4 py-4 dark:border-white/10">
            {workshopHistory(true)}
          </div>
        </details>
      ) : (
        workshopHistory(false)
      )}

      {/* Amallar tarixi — buyumga bog‘liq barcha hodisalar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4 text-primary" />
            {t('itemDetail.timelineTitle')}
            {(item.activityLogs?.length ?? 0) > 0 ? (
              <Badge variant="muted" className="ml-auto h-5 px-1.5 text-[10px]">
                {item.activityLogs.length}
              </Badge>
            ) : null}
          </CardTitle>
          <p className="text-sm font-normal text-muted-foreground">
            {t('itemDetail.timelineHint')}
          </p>
        </CardHeader>
        <CardContent>
          <OrderActivityTimeline
            logs={item.activityLogs}
            initialVisible={0}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function itemLocationIcon(code: PhysicalLocationCode) {
  switch (code) {
    case 'intake_location':
      return MapPin;
    case 'drying_location':
      return Sun;
    case 'packaging_rack':
      return Archive;
    default:
      return MapPin;
  }
}
