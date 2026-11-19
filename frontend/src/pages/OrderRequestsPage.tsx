import { areaKmText } from '@/modules/customers/service-area';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  MessageCircleOff,
  Clock,
  Inbox,
  MapPin,
  MessageSquareText,
  Phone,
  PhoneCall,
  PhoneMissed,
  PhoneOff,
  ShieldAlert,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Tag,
  ThumbsDown,
  Undo2,
  WashingMachine,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  FilterCountChips,
  LoadingState,
  PageHeader,
  PaginatedListView,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  FOLLOW_UP_DEFER_REASONS,
  formatOperatorCallReason,
  type FollowUpDeferReason,
} from '@/modules/follow-ups/operator-call-reasons';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { buildPlaceLink } from '@/lib/geocode';
import { useNavigationApp } from '@/modules/companies';
import { cn, formatMoney } from '@/lib/utils';
import { surfaceInsetPanel } from '@/lib/semantic-surfaces';
import { OutcomeOptionGrid } from '@/components/follow-ups/OutcomeOptionGrid';
import { useAuthStore } from '@/stores/auth-store';
import {
  ORDER_REQUEST_DECLINE_REASONS,
  buildOrderRequestOrderHref,
  orderRequestKeys,
  useMarkOrderRequestCalling,
  useOrderRequestOutcome,
  useReleaseOrderRequestCalling,
  useUnblockOrderRequest,
  useAttachOrderRequestPhone,
  type OrderRequest,
  type OrderRequestDeclineReason,
  type OrderRequestOutcomeInput,
  isOperatorCallSource,
  ORDER_REQUEST_SOURCES,
  useOrderRequestSourceCounts,
  useOrderRequestStageCounts,
  useClaimOrderRequest,
  useReleaseOrderRequest,
  useSetOrderRequestTemperature,
  useConfirmOrderRequestMatch,
  LEAD_STAGES,
  LEAD_TEMPERATURES,
  type LeadStage,
  type LeadTemperature,
} from '@/modules/order-requests';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { InfoCallout } from '@/components/common';
import { useManagerAccess } from '@/lib/use-manager-access';
import { InstagramGlyph } from '@/components/common/social-icons';

/** Lead bosqichlari — tab tartibi; odatiy — «Qo'ng'iroqqa tayyor». */
const STAGE_ICONS: Record<LeadStage, React.ComponentType<{ className?: string }>> = {
  new: Inbox,
  ai: Sparkles,
  ready: PhoneCall,
  working: UserRound,
  later: CalendarClock,
  closed: CheckCircle2,
};

/** Toifa belgisi — rangi bilan (issiq — to'q sariq, iliq — sariq, sovuq — kulrang). */
const TEMPERATURE_TONE: Record<LeadTemperature, string> = {
  hot: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  warm: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  cold: 'bg-muted text-muted-foreground',
};

type T = (key: string, params?: Record<string, string | number>) => string;

type Mode = 'workshop' | 'on_site' | 'none';

const modeOf = (r: OrderRequest): Mode => r.fulfillmentMode ?? 'none';

/** Kutish uzaygani sari rang: 30 daqiqagacha odatiy, 2 soatgacha sariq, keyin qizil. */
function waitingTone(since: string): string {
  const minutes = (Date.now() - new Date(since).getTime()) / 60_000;
  if (minutes < 30) return 'bg-primary/10 text-primary';
  if (minutes < 120) return 'bg-amber-500/10 text-amber-700 dark:text-amber-400';
  return 'bg-destructive/10 text-destructive';
}

function waitingLabel(since: string, t: T): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return t('orderRequests.waiting.justNow');
  if (minutes < 60) return t('orderRequests.waiting.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('orderRequests.waiting.hours', { count: hours });
  return t('orderRequests.waiting.days', { count: Math.floor(hours / 24) });
}

export function OrderRequestsPage() {
  const { t } = useTranslation();
  const [stage, setStage] = useUrlTabs<LeadStage>('stage', LEAD_STAGES, 'ready');
  const view = stage === 'closed' ? 'closed' : 'open';
  const [calling, setCalling] = useState<OrderRequest | null>(null);
  const [source, setSource] = useState('');
  const [temperature, setTemperature] = useState('');
  const [mine, setMine] = useState(false);
  const { data: sourceCounts } = useOrderRequestSourceCounts(view);
  const { data: stageCounts } = useOrderRequestStageCounts(source);
  const sourceTotal = Object.values(sourceCounts ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('orderRequests.title')}
        description={t('orderRequests.subtitle')}
        icon={ShoppingBasket}
      />

      {/* Lead bosqichlari — har lead aniq bitta bosqichda (`lead-pipeline.ts`). */}
      <Tabs value={stage} onValueChange={(v) => setStage(v as LeadStage)}>
        <div className={cn(segmentTabsShell, 'overflow-x-auto')}>
          <TabsList className={segmentTabsList}>
            {LEAD_STAGES.map((s) => {
              const Icon = STAGE_ICONS[s];
              const n = stageCounts?.[s] ?? 0;
              return (
                <TabsTrigger key={s} value={s} className={segmentTabsTrigger}>
                  <Icon className="size-4 shrink-0 opacity-70" />
                  {t(`orderRequests.pipeline.${s}`)}
                  {s !== 'closed' && n ? (
                    <span className={segmentTabsCountBadge}>{n}</span>
                  ) : null}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
      </Tabs>
      <p className="-mt-2 text-xs text-muted-foreground">
        {t(`orderRequests.stageHint.${stage}`)}
      </p>

      <FilterCountChips
        activeValue={mine ? 'mine' : temperature}
        onSelect={(v) => {
          if (v === 'mine') {
            setMine((m) => !m);
            return;
          }
          setMine(false);
          setTemperature(v);
        }}
        items={[
          { value: '', label: t('orderRequests.temperature.all') },
          ...LEAD_TEMPERATURES.map((x) => ({
            value: x,
            label: t(`orderRequests.temperature.${x}`),
          })),
          { value: 'mine', label: t('orderRequests.mine') },
        ]}
      />

      {/*
        Kartalar «Qo'ng'iroqlar» sahifasidagi qo'ng'iroq kartasi
        (`ScheduledFollowUpCard`) naqshida — bitta ilovada ikki xil
        qo'ng'iroq kartasi bo'lmasin. Bir qatorli ro'yxat va o'zicha
        chizilgan karta sinab ko'rilgan, ikkalasi ham rad etilgan.
      */}
      {/* Manba chiplari — bot so'rovi, javobsiz qo'ng'iroq va operator
          qayta qo'ng'irog'i bitta navbatda. */}
      <FilterCountChips
        activeValue={source}
        onSelect={setSource}
        items={[
          { value: '', label: t('orderRequests.sources.all'), count: sourceTotal },
          ...ORDER_REQUEST_SOURCES.map((s) => ({
            value: s,
            label: t(`orderRequests.sources.${s}`),
            count: sourceCounts?.[s] ?? 0,
          })),
        ]}
      />

      <PaginatedListView<OrderRequest>
        queryKey={[...orderRequestKeys.all, 'page', stage, source, temperature, mine]}
        url="/order-requests"
        params={{
          stage,
          ...(source ? { source } : {}),
          ...(temperature ? { temperature } : {}),
          ...(mine ? { mine: 'me' } : {}),
        }}
        bare
        refetchInterval={view === 'open' ? 30_000 : false}
        loadingState={<LoadingState kind="data" />}
        emptyTitle={t(`orderRequests.stageEmpty.${stage}`)}
        emptyDescription={t(`orderRequests.empty.${view}.description`)}
      >
        {(rows) => (
          <div className="space-y-4">
            {rows.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                onCall={() => setCalling(request)}
              />
            ))}
          </div>
        )}
      </PaginatedListView>

      {calling ? (
        <CallDialog request={calling} onClose={() => setCalling(null)} />
      ) : null}
    </div>
  );
}

// ─── Qator ─────────────────────────────────────────────────────────────

/** Kartadagi bitta fakt: ikonka · yorliq · qiymat — hamma qatorda bir xil ustunlar. */
function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground shadow-xs dark:bg-white/5">
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-words">{children}</p>
      </div>
    </div>
  );
}

/** Kutish uzaygani sari chap chiziq rangi (`ScheduledFollowUpCard` bilan bir xil). */
function accentClass(request: OrderRequest): string {
  if (request.status !== 'pending') return 'border-l-[3px] border-l-muted-foreground/35';
  if (request.callbackAt && new Date(request.callbackAt).getTime() > Date.now()) {
    return 'border-l-[3px] border-l-muted-foreground/35';
  }
  const minutes = (Date.now() - new Date(request.callbackAt ?? request.createdAt).getTime()) / 60_000;
  return minutes >= 120
    ? 'border-l-[3px] border-l-destructive'
    : 'border-l-[3px] border-l-primary';
}

function RequestCard({
  request,
  onCall,
}: {
  request: OrderRequest;
  onCall: () => void;
}) {
  const { t } = useTranslation();
  const markCalling = useMarkOrderRequestCalling();
  const { customers: canWork } = useManagerAccess();
  const open = request.status === 'pending';
  const customer = request.customer;
  const tel = toTelHref(customer.phoneNumber);
  const navigationApp = useNavigationApp();
  const { formatDateTime } = useFormatDate();
  const mapHref = request.location
    ? buildPlaceLink(request.location.lat, request.location.lng, navigationApp)
    : null;
  const address = request.addressText ?? customer.address ?? null;
  const fromCall = request.source === 'missed_call';
  const fromInstagram = request.source === 'instagram';
  const operatorCall = isOperatorCallSource(request.source);
  const HeadIcon = fromInstagram
    ? InstagramGlyph
    : fromCall
    ? PhoneMissed
    : request.source === 'outreach'
      ? CalendarClock
      : operatorCall
        ? Phone
        : ShoppingBasket;
  const deferText = formatOperatorCallReason(
    request.deferReason,
    request.note,
    t,
    'followUpDeferReasons',
  );

  return (
    <Card
      className={cn(
        'overflow-hidden shadow-sm transition-shadow hover:shadow-md',
        accentClass(request),
      )}
    >
      {/* Bosh qism — kim va holat belgilari */}
      <div className="border-b border-border/60 bg-gradient-to-r from-primary/5 via-background to-background px-3 py-2.5 dark:from-primary/10">
        <div className="flex items-start gap-2.5">
          {fromInstagram && request.instagram?.profilePic ? (
            <ProfileAvatar
              src={request.instagram.profilePic}
              fallback={<HeadIcon className="size-4" />}
            />
          ) : (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-primary/15">
              <HeadIcon className="size-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold tracking-tight">
              {customer.fullName || t('orderRequests.call.unknownName')}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              {fromInstagram && request.instagram?.username ? (
                <>
                  @{request.instagram.username}
                  {customer.phoneNumber ? ' · ' : null}
                </>
              ) : null}
              {customer.phoneNumber || !fromInstagram
                ? formatPhoneOrDash(customer.phoneNumber)
                : null}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <LeadChips request={request} canWork={canWork} />
              <CustomerContext request={request} />
              {/* Instagram'da operator gaplashgach «kutmoqda» yolg'on bo'lardi. */}
              {open && !(fromInstagram && request.firstContactAt) ? (
                <WaitingChip request={request} />
              ) : null}
              {open && request.instagram?.aiHandoffAt ? (
                <span
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                  title={t(
                    `orderRequests.instagram.handoff.${request.instagram.aiHandoffReason ?? 'operator'}`,
                  )}
                >
                  <UserRound className="size-3" />
                  {t('orderRequests.instagram.handoffChip')}
                </span>
              ) : null}
              {open && request.calling ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                  <PhoneCall className="size-3 animate-pulse" />
                  {t('orderRequests.state.calling', { name: request.calling.fullName })}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <CardContent className="space-y-3 p-3">
        {open && request.customerMatchCheck ? (
          <MatchCheck request={request} canWork={canWork} />
        ) : null}
        {/* Javobsiz qo'ng'iroqdan ochilgan so'rovda mijoz hech narsa
            tanlamagan — to'rtta «noma'lum» o'rniga bitta fakt: qachon va
            necha marta qo'ng'iroq qildi. */}
        {fromInstagram ? (
          /* Yozishma — «Yozishmalar» sahifasida (bitta joy): bu yerda faqat
             havola, kartada ikkinchi chat nusxasi yo'q. */
          <div className={cn(surfaceInsetPanel(), 'flex flex-wrap items-center gap-3 p-3')}>
            <Fact icon={InstagramGlyph} label={t('orderRequests.inbox.cardLabel')}>
              {request.instagram?.username ? `@${request.instagram.username}` : 'Instagram'}
            </Fact>
            <Button size="sm" variant="outline" className="ml-auto" asChild>
              <Link to={`/conversations?view=open&id=${request.id}`}>
                <MessageSquareText size={14} />
                {t('orderRequests.inbox.openChat')}
              </Link>
            </Button>
          </div>
        ) : fromCall ? (
          <div className={cn(surfaceInsetPanel(), 'p-3')}>
            <Fact icon={PhoneMissed} label={t('orderRequests.call.source')}>
              <MissedCallLine request={request} />
            </Fact>
          </div>
        ) : operatorCall ? (
          /* Operator o'zi yozgan qo'ng'iroq yoki reja — mijoz xizmat/vaqt
             tanlamagan; manba va «keyinroq» sababi. */
          <div className={cn(surfaceInsetPanel(), 'grid gap-3 p-3 sm:grid-cols-2')}>
            <Fact icon={HeadIcon} label={t('orderRequests.sourceCall.label')}>
              {t(`orderRequests.sourceCall.${request.source}`)}
            </Fact>
            {deferText && open ? (
              <Fact icon={CalendarClock} label={t('orderRequests.sourceCall.reason')}>
                {deferText}
              </Fact>
            ) : null}
          </div>
        ) : (
        <div className={cn(surfaceInsetPanel(), 'grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-4')}>
          <Fact icon={WashingMachine} label={t('orderRequests.rows.mode')}>
            {t(`orderRequests.mode.${modeOf(request)}`)}
          </Fact>
          <Fact icon={Tag} label={t('orderRequests.rows.services')}>
            {request.services.length ? (
              request.services.map((s) => s.name).join(', ')
            ) : (
              <span className="font-normal text-muted-foreground">
                {t('orderRequests.unknown.servicesShort')}
              </span>
            )}
          </Fact>
          <Fact icon={Clock} label={t(`orderRequests.whenLabel.${modeOf(request)}`)}>
            {t(`orderRequests.when.${request.preferredWhen}`)}
          </Fact>
          <Fact icon={MapPin} label={t('orderRequests.rows.address')}>
            {mapHref ? (
              <a
                href={mapHref}
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                {address ?? t('orderRequests.openMap')}
              </a>
            ) : address ? (
              address
            ) : (
              <span className="font-normal text-muted-foreground">
                {t('orderRequests.unknown.address')}
              </span>
            )}
            {request.outsideAreaKm != null ? (
              <span className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                {t('orderRequests.outsideArea', {
                  km: areaKmText(request.outsideAreaKm),
                })}
              </span>
            ) : null}
          </Fact>
        </div>
        )}

        {!fromCall && (request.missedCalls ?? 0) > 0 && request.lastMissedCallAt ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <PhoneMissed className="size-3.5 shrink-0" />
            {t('orderRequests.call.alsoCalled', {
              count: request.missedCalls ?? 0,
              time: formatDateTime(request.lastMissedCallAt),
            })}
          </p>
        ) : null}

        {request.comment ? (
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 dark:border-primary/30 dark:bg-primary/10">
            <p className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90">
              <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                <span className="font-medium">{t('orderRequests.rows.comment')}:</span>{' '}
                «{request.comment}»
              </span>
            </p>
          </div>
        ) : null}

        {open ? <OpenState request={request} /> : null}

        <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:flex-wrap">
          {open && !canWork ? null : open ? (
            <>
              <Button size="sm" className="w-full sm:w-auto" onClick={onCall}>
                <ClipboardList size={14} />
                {t('orderRequests.actions.recordOutcome')}
              </Button>
              {tel ? (
                <Button size="sm" variant="outline" className="w-full sm:w-auto" asChild>
                  <a href={tel} onClick={() => markCalling.mutate(request.id)}>
                    <PhoneCall size={14} />
                    {t('orderRequests.actions.call')}
                  </a>
                </Button>
              ) : null}
            </>
          ) : (
            <ClosedOutcome request={request} />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Toifa (bosilsa o'zgartiriladi) va mas'ul — yoki navbatdan «Olish».
 * Toifa avtomatik, operator qo'ygani «qo'lda» belgisi bilan.
 */
export function LeadChips({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user?.id);
  const claim = useClaimOrderRequest();
  const release = useReleaseOrderRequest();
  const setTemp = useSetOrderRequestTemperature();
  const open = request.status === 'pending';
  const temp = request.temperature;
  const run = (p: Promise<unknown>) =>
    p.catch((err) => toast.error(err instanceof Error ? err.message : String(err)));
  return (
    <>
      {temp ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={!canWork || !open}>
            <button
              type="button"
              className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold',
                TEMPERATURE_TONE[temp],
              )}
              title={
                request.temperatureManual
                  ? t('orderRequests.temperature.manual')
                  : t('orderRequests.temperature.auto')
              }
            >
              {t(`orderRequests.temperature.${temp}`)}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {LEAD_TEMPERATURES.map((x) => (
              <DropdownMenuItem
                key={x}
                onClick={() => void run(setTemp.mutateAsync({ id: request.id, temperature: x }))}
              >
                {t(`orderRequests.temperature.${x}`)}
              </DropdownMenuItem>
            ))}
            {request.temperatureManual ? (
              <DropdownMenuItem
                onClick={() =>
                  void run(setTemp.mutateAsync({ id: request.id, temperature: null }))
                }
              >
                {t('orderRequests.temperature.resetAuto')}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {request.owner ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
          <UserRound className="size-3" />
          {request.owner.id === me
            ? t('orderRequests.ownerMe')
            : t('orderRequests.owner', { name: request.owner.fullName ?? '—' })}
          {open && canWork && request.owner.id === me ? (
            <button
              type="button"
              className="ml-1 text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => void run(release.mutateAsync(request.id))}
            >
              {t('orderRequests.release')}
            </button>
          ) : null}
        </span>
      ) : open && canWork ? (
        <Button
          size="sm"
          variant="outline"
          className="h-6 rounded-full px-2.5 text-xs"
          disabled={claim.isPending}
          onClick={() => void run(claim.mutateAsync(request.id))}
        >
          {t('orderRequests.claim')}
        </Button>
      ) : null}
    </>
  );
}

/** Raqam bazadagi boshqa mijozga mos keldi — jimgina emas, operator tasdiqlaydi. */
export function MatchCheck({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const confirm = useConfirmOrderRequestMatch();
  const c = request.customer;
  const act = (yes: boolean) =>
    confirm
      .mutateAsync({ id: request.id, confirm: yes })
      .catch((err) => toast.error(err instanceof Error ? err.message : String(err)));
  return (
    <InfoCallout tone="warning" title={t('orderRequests.match.title')}>
      {t('orderRequests.match.body', {
        name: c.fullName || formatPhoneOrDash(c.phoneNumber),
        phone: formatPhoneOrDash(c.phoneNumber),
        orders: c.ordersCount,
      })}
      {canWork ? (
        <span className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" disabled={confirm.isPending} onClick={() => void act(true)}>
            {t('orderRequests.match.yes')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={confirm.isPending}
            onClick={() => void act(false)}
          >
            {t('orderRequests.match.no')}
          </Button>
        </span>
      ) : null}
    </InfoCallout>
  );
}

/** Instagram profil surati — havola eskirsa (Meta CDN) belgiga qaytadi. */
function ProfileAvatar({
  src,
  fallback,
}: {
  src: string;
  fallback: React.ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary dark:bg-primary/15">
        {fallback}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="size-9 shrink-0 rounded-full object-cover ring-2 ring-pink-500/40"
    />
  );
}

function WaitingChip({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const futureCallback =
    request.callbackAt && new Date(request.callbackAt).getTime() > Date.now();
  if (futureCallback) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
        <CalendarClock className="size-3.5" />
        {t('orderRequests.state.callbackShort', {
          when: formatDateTime(request.callbackAt!),
        })}
      </span>
    );
  }
  // Qayta qo'ng'iroq vaqti kelgan bo'lsa kutish shundan sanaladi.
  const since =
    request.callbackAt && new Date(request.callbackAt).getTime() <= Date.now()
      ? request.callbackAt
      : request.createdAt;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        waitingTone(since),
      )}
      title={formatDateTime(request.createdAt)}
    >
      {waitingLabel(since, t)}
    </span>
  );
}

/** «14:20 da qo'ng'iroq qildi» yoki «3 marta qo'ng'iroq qildi · oxirgisi 14:35». */
function MissedCallLine({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const count = request.missedCalls ?? 1;
  const time = formatDateTime(request.lastMissedCallAt ?? request.createdAt);
  return (
    <>
      {count > 1
        ? t('orderRequests.call.many', { count, time })
        : t('orderRequests.call.once', { time })}
    </>
  );
}

/** «Yangi mijoz» yoki «Doimiy · 5 ta buyurtma» (+ qarz). */
export function CustomerContext({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const c = request.customer;
  if (c.unknown) {
    return (
      <Badge variant="info" className="gap-1 whitespace-nowrap">
        <Sparkles className="size-3" />
        {t('orderRequests.call.notInBase')}
      </Badge>
    );
  }
  if (c.removed) {
    return (
      <span className="text-xs text-muted-foreground">
        {t('orderRequests.customer.removed')}
      </span>
    );
  }
  return (
    <>
      {c.isNew || c.ordersCount === 0 ? (
        <Badge variant="info" className="gap-1 whitespace-nowrap">
          <Sparkles className="size-3" />
          {t('orderRequests.customer.new')}
        </Badge>
      ) : (
        <Badge variant="muted" className="whitespace-nowrap">
          {t('orderRequests.customer.regularShort', { count: c.ordersCount })}
        </Badge>
      )}
      {c.debt > 0 ? (
        <Badge variant="warning" className="whitespace-nowrap">
          {t('orderRequests.customer.debt', { amount: formatMoney(c.debt) })}
        </Badge>
      ) : null}
    </>
  );
}

/** Ochiq so'rov: kim gaplashyapti, oxirgi urinish — qisqa qatorlar. */
function OpenState({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const last = request.attemptLog[request.attemptLog.length - 1];
  // «Keyinroq» sababi — operator qo'ng'irog'i kartasida o'z qatorida turadi.
  const deferText = isOperatorCallSource(request.source)
    ? null
    : formatOperatorCallReason(
        request.deferReason,
        request.deferReason ? request.note : null,
        t,
        'followUpDeferReasons',
      );
  return (
    <>
      {deferText ? (
        <p className="text-xs text-muted-foreground">
          {t('orderRequests.sourceCall.reason')}: {deferText}
        </p>
      ) : null}
      {request.attempts > 0 && last ? (
        <p className="text-xs text-muted-foreground">
          {t('orderRequests.state.attempts', {
            count: request.attempts,
            max: request.maxAttempts,
          })}
          {' · '}
          {formatDateTime(last.at)}
          {last.byName ? ` · ${last.byName}` : ''}
          {' — '}
          {/* Qayta qo'ng'iroq vaqti o'ngdagi chipda — bu yerda takrorlanmaydi. */}
          {last.result === 'no_answer'
            ? t('orderRequests.attempt.no_answer')
            : t('orderRequests.attempt.callbackAsked')}
        </p>
      ) : null}
    </>
  );
}

/** Ko'rib chiqilgan so'rov: natija bitta jumla bilan. */
/** Mijoz kartasidagi «Murojaatlar» tabi ham shu ko'rinishni ishlatadi. */
export function ClosedOutcome({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime, formatDateAbsolute } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const unblock = useUnblockOrderRequest();
  const meta = [
    request.handledBy?.fullName,
    request.handledAt ? formatDateTime(request.handledAt) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const head = (() => {
    switch (request.status) {
      case 'converted':
        return (
          <span className="flex items-center gap-1.5 font-medium text-primary">
            <CheckCircle2 className="size-4" />
            {t('orderRequests.closed.converted')}
            {request.order ? (
              <Link to={`/orders/${request.order.id}`} className="hover:underline">
                № {request.order.orderNumber}
              </Link>
            ) : null}
          </span>
        );
      case 'declined':
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <ThumbsDown className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.declined')}
            {request.declineReason ? (
              <span className="font-normal text-muted-foreground">
                — {t(`orderRequests.declineReasons.${request.declineReason}`)}
              </span>
            ) : null}
          </span>
        );
      case 'fake':
        return (
          <span className="flex items-center gap-1.5 font-medium text-destructive">
            <ShieldAlert className="size-4" />
            {t('orderRequests.closed.fake')}
          </span>
        );
      case 'not_order':
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <MessageCircleOff className="size-4 text-muted-foreground" />
            {t('orderRequests.notOrder.closed')}
          </span>
        );
      case 'unreachable':
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <PhoneMissed className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.unreachable', { count: request.attempts })}
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 font-medium">
            <Undo2 className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.cancelled')}
          </span>
        );
    }
  })();

  return (
    <div className="space-y-1 text-sm">
      {head}
      {meta && request.status !== 'cancelled' ? (
        <p className="text-xs text-muted-foreground">{meta}</p>
      ) : null}
      {request.note ? (
        <p className="text-xs text-muted-foreground">«{request.note}»</p>
      ) : null}
      {request.status === 'fake' && request.blockedUntil ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Ban className="size-3.5" />
          {t('orderRequests.closed.blocked', {
            date: formatDateAbsolute(request.blockedUntil),
          })}
          {role === 'company_admin' ? (
            <Button
              size="sm"
              variant="outline"
              disabled={unblock.isPending}
              onClick={async () => {
                await unblock.mutateAsync(request.id);
                toast.success(t('orderRequests.toast.unblocked'));
              }}
            >
              {t('orderRequests.actions.unblock')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ─── Qo'ng'iroq natijasi oynasi ────────────────────────────────────────
//
// «Qo'ng'iroqlar» sahifasidagi natija oynasi bilan BIR XIL naqsh:
// `OutcomeOptionGrid` + tanlangan natijaning rangli paneli
// (`FollowUpCompleteFields`). Bitta ilovada ikki xil natija oynasi
// bo'lmasin.

type Choice = 'agreed' | 'no_answer' | 'callback' | 'declined' | 'not_order' | 'fake';

const OUTCOME_META = {
  agreed: { icon: ShoppingBag, tone: 'primary' as const },
  callback: { icon: CalendarClock, tone: 'amber' as const },
  declined: { icon: PhoneOff, tone: 'red' as const },
  not_order: { icon: MessageCircleOff, tone: 'slate' as const },
  no_answer: { icon: PhoneMissed, tone: 'slate' as const },
};

/** Qayta qo'ng'iroq soatlari — ish kunining odatiy oralig'i. */
const CALLBACK_HOURS = [9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20];

function atDayHour(dayOffset: number, hour: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/**
 * Qayta qo'ng'iroq vaqti — KUN va SOAT tugmalari bilan. Brauzerning xom
 * «dd.mm.yyyy, --:--» maydoni operator gaplashayotganda noqulay edi.
 */
function CallbackPicker({
  value,
  onChange,
}: {
  value: Date | null;
  onChange: (d: Date) => void;
}) {
  const { t } = useTranslation();
  const [day, setDay] = useState(0);
  const [inHour] = useState(() => new Date(Date.now() + 60 * 60_000));
  const now = Date.now();
  const chip = (active: boolean) =>
    cn(
      'h-8 rounded-md border px-2.5 text-xs font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40',
      active
        ? 'border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-300'
        : 'border-border bg-background hover:bg-muted',
    );
  const same = (a: Date | null, b: Date) =>
    !!a && Math.abs(a.getTime() - b.getTime()) < 60_000;

  return (
    <div className="grid gap-2">
      <label className="block text-xs font-medium text-muted-foreground">
        {t('orderRequests.outcome.callbackPick')}
      </label>
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2].map((d) => (
          <button
            key={d}
            type="button"
            className={chip(day === d && !same(value, inHour))}
            onClick={() => setDay(d)}
          >
            {t(`orderRequests.outcome.day.d${d}`)}
          </button>
        ))}
        <button
          type="button"
          className={chip(same(value, inHour))}
          onClick={() => onChange(inHour)}
        >
          {t('orderRequests.outcome.quick.inHourShort')}
        </button>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {CALLBACK_HOURS.map((h) => {
          const at = atDayHour(day, h);
          return (
            <button
              key={h}
              type="button"
              disabled={at.getTime() <= now}
              className={chip(same(value, at))}
              onClick={() => onChange(at)}
            >
              {String(h).padStart(2, '0')}:00
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * «Natijani yozish»: oyna ochilishi = «qo'ng'iroq qilyapman» (boshqalar
 * kartada ko'radi, to'siq emas). Natijasiz yopilsa belgi OLIB TASHLANADI —
 * aks holda hech kim gaplashmayotgan mijoz 10 daqiqa «band» ko'rinardi.
 */
export function CallDialog({
  request,
  onClose,
}: {
  request: OrderRequest;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const markCalling = useMarkOrderRequestCalling();
  const releaseCalling = useReleaseOrderRequestCalling();
  const save = useOrderRequestOutcome();
  const [choice, setChoice] = useState<Choice>('agreed');
  const [callbackAt, setCallbackAt] = useState<Date | null>(null);
  const [reason, setReason] = useState<OrderRequestDeclineReason | null>(null);
  const [deferReason, setDeferReason] = useState<FollowUpDeferReason | null>(null);
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const attachPhone = useAttachOrderRequestPhone();
  const [phone, setPhone] = useState('');
  const { mutate: markCallingMutate } = markCalling;
  // Instagram murojaatida qo'ng'iroq yo'q — «qo'ng'iroq qilyapti» belgisi ham.
  const fromInstagram = request.source === 'instagram';
  // Raqamsiz odamga buyurtma ochib bo'lmaydi — «Kelishildi» raqamni so'raydi.
  const needPhone = !request.customer.phoneNumber;

  useEffect(() => {
    if (!fromInstagram) markCallingMutate(request.id);
  }, [request.id, markCallingMutate, fromInstagram]);

  const tel = toTelHref(request.customer.phoneNumber);
  const lastAttempt = request.attempts + 1 >= request.maxAttempts;
  const canSave =
    (choice === 'agreed' &&
      (!needPhone || phone.replace(/\D/g, '').length >= 9)) ||
    choice === 'no_answer' ||
    choice === 'fake' ||
    choice === 'not_order' ||
    (choice === 'callback' &&
      !!callbackAt &&
      !!deferReason &&
      (deferReason !== 'other' || !!note.trim())) ||
    (choice === 'declined' && !!reason);

  // Botsiz murojaat (javobsiz qo'ng'iroq, operator qo'ng'irog'i, reja) —
  // mijozga botda xabar ketmaydi, izohlar shuni aytadi.
  const fromCall = request.source !== 'telegram';
  // Ismsiz odam bilan gaplashildi — ismi shu yerda yoziladi, aks holda
  // «Keyinroq»/«Voz kechdi» bilan qolgan qiziqqan odam ismsiz qolardi.
  const askName =
    request.customer.unknown === true &&
    (choice === 'callback' || choice === 'declined' || choice === 'not_order');
  const options = (
    fromInstagram
      ? (['agreed', 'callback', 'declined', 'not_order'] as const)
      : (['agreed', 'callback', 'declined', 'not_order', 'no_answer'] as const)
  ).map((value) => ({
    value,
    ...OUTCOME_META[value],
    label:
      value === 'not_order'
        ? t('orderRequests.notOrder.title')
        : t(`orderRequests.outcome.${value}.title`),
  }));

  const dismiss = () => {
    if (!fromInstagram) releaseCalling.mutate(request.id);
    onClose();
  };

  const submit = async () => {
    if (choice === 'agreed') {
      let target = request;
      if (needPhone) {
        try {
          target = await attachPhone.mutateAsync({ id: request.id, phone });
        } catch (err) {
          toast.error(err instanceof Error ? err.message : String(err));
          return;
        }
      }
      onClose();
      navigate(buildOrderRequestOrderHref(target));
      return;
    }
    const customerName = askName && name.trim() ? name.trim() : undefined;
    await save.mutateAsync({
      id: request.id,
      data: {
        customerName,
        ...(choice === 'callback'
          ? {
              result: 'callback' as const,
              callbackAt: callbackAt!.toISOString(),
              deferReason: deferReason!,
              note: note.trim() || undefined,
            }
          : choice === 'declined'
            ? {
                result: 'declined' as const,
                declineReason: reason!,
                note: note.trim() || undefined,
              }
            : choice === 'fake'
              ? { result: 'fake', note: note.trim() || undefined }
              : choice === 'not_order'
                ? { result: 'not_order', note: note.trim() || undefined }
                : { result: 'no_answer' }),
      } as OrderRequestOutcomeInput,
    });
    toast.success(
      choice === 'not_order'
        ? t('orderRequests.notOrder.toast')
        : t(`orderRequests.toast.${choice}`),
    );
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? dismiss() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('orderRequests.outcome.title')}</DialogTitle>
          <DialogDescription>
            {request.customer.fullName || t('orderRequests.call.unknownName')}
            {' · '}
            {tel ? (
              <a href={tel} className="font-medium text-primary tabular-nums hover:underline">
                {formatPhoneOrDash(request.customer.phoneNumber)}
              </a>
            ) : (
              formatPhoneOrDash(request.customer.phoneNumber)
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <OutcomeOptionGrid<Choice>
            value={choice}
            onChange={setChoice}
            options={options}
            columns={2}
          />

          {choice === 'agreed' ? (
            <div className="grid gap-2 rounded-lg border border-primary/25 bg-primary/5 p-3 dark:border-primary/30 dark:bg-primary/10">
              <p className="text-xs text-muted-foreground">
                {t('orderRequests.outcome.agreed.hint')}
              </p>
              {needPhone ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {t('orderRequests.instagram.agreedPhone')}
                  </label>
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {choice === 'callback' ? (
            <div className="grid gap-3 rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="text-xs text-muted-foreground">
                {t('orderRequests.outcome.callback.hint')}
              </p>
              <CallbackPicker value={callbackAt} onChange={setCallbackAt} />
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('orderRequests.outcome.deferReasonLabel')}
                </label>
                <Select
                  value={deferReason ?? undefined}
                  onValueChange={(v) => setDeferReason(v as FollowUpDeferReason)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('common.actions.select')} />
                  </SelectTrigger>
                  <SelectContent>
                    {FOLLOW_UP_DEFER_REASONS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`followUpDeferReasons.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {deferReason === 'other' ? (
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('orderRequests.outcome.notePlaceholder')}
                />
              ) : null}
            </div>
          ) : null}

          {askName ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('orderRequests.outcome.nameLabel')}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={255}
                placeholder={t('orderRequests.outcome.namePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'declined' ? (
            <div className="grid gap-3 rounded-lg border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-950/20">
              <p className="text-xs text-muted-foreground">
                {fromCall
                  ? t('orderRequests.call.declinedHint')
                  : t('orderRequests.outcome.declined.hint')}
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('orderRequests.outcome.reasonLabel')}
                </label>
                <Select
                  value={reason ?? undefined}
                  onValueChange={(v) => setReason(v as OrderRequestDeclineReason)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('common.actions.select')} />
                  </SelectTrigger>
                  <SelectContent>
                    {ORDER_REQUEST_DECLINE_REASONS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`orderRequests.declineReasons.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.outcome.notePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'not_order' ? (
            <div className="grid gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-700/40 dark:bg-slate-950/20">
              <p className="text-xs text-muted-foreground">
                {t('orderRequests.notOrder.hint')}
              </p>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.notOrder.notePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'no_answer' ? (
            <div className="grid gap-2 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-700/40 dark:bg-slate-950/20">
              <p className="text-xs text-muted-foreground">
                {t(
                  fromCall
                    ? lastAttempt
                      ? 'orderRequests.call.noAnswerHintLast'
                      : 'orderRequests.call.noAnswerHint'
                    : lastAttempt
                      ? 'orderRequests.outcome.no_answer.hintLast'
                      : 'orderRequests.outcome.no_answer.hint',
                  { count: request.attempts + 1, max: request.maxAttempts },
                )}
              </p>
            </div>
          ) : null}

          {choice === 'fake' ? (
            <div className="grid gap-3 rounded-lg border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-950/20">
              <p className="text-xs text-muted-foreground">
                {fromCall
                  ? t('orderRequests.call.fakeWarning')
                  : t('orderRequests.outcome.fake.warning')}
              </p>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.outcome.notePlaceholder')}
              />
            </div>
          ) : (
            /* Kamdan-kam kerak va qaytarib bo'lmaydigan oqibatli — asosiy
               to'rda emas, pastda kichik havola. */
            <button
              type="button"
              onClick={() => setChoice('fake')}
              className="inline-flex items-center gap-1.5 justify-self-start text-xs font-medium text-muted-foreground hover:text-destructive"
            >
              <ShieldAlert className="size-3.5" />
              {t('orderRequests.outcome.fake.link')}
            </button>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={dismiss}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={!canSave || save.isPending || attachPhone.isPending}
            variant={choice === 'fake' ? 'destructive' : 'default'}
            onClick={() => void submit()}
          >
            {choice === 'agreed'
              ? t('orderRequests.outcome.agreed.submit')
              : choice === 'callback' && callbackAt
                ? t('orderRequests.outcome.callbackSubmit', {
                    when: formatDateTime(callbackAt.toISOString()),
                  })
                : t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
