import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Copy,
  Inbox,
  MapPin,
  Phone,
  PhoneCall,
  PhoneMissed,
  ShieldAlert,
  ShoppingBasket,
  Sparkles,
  ThumbsDown,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  InfoCallout,
  LoadingState,
  PageHeader,
  PaginatedListView,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { cn, formatMoney } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  ORDER_REQUEST_DECLINE_REASONS,
  buildOrderRequestOrderHref,
  orderRequestKeys,
  useMarkOrderRequestCalling,
  useOrderRequestCounts,
  useOrderRequestOutcome,
  useReleaseOrderRequestCalling,
  useUnblockOrderRequest,
  type OrderRequest,
  type OrderRequestDeclineReason,
  type OrderRequestView,
} from '@/modules/order-requests';

const VIEWS: readonly OrderRequestView[] = ['open', 'closed'];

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

/**
 * «Qachon?» — NIMANING vaqti ekani bilan: sexda «Olib ketish: Bugun»,
 * joyida «Usta kelishi: Ertaga». Ilgari «Qachon: Operator bilan
 * kelishadi» yozilardi va nima so'ralgani tushunarsiz edi.
 */
function whenText(r: OrderRequest, t: T): string {
  return `${t(`orderRequests.whenLabel.${modeOf(r)}`)}: ${t(`orderRequests.when.${r.preferredWhen}`)}`;
}

/** «Sexda yuvish · Gilam, Parda» — so'rov bir qatorda. */
function whatText(r: OrderRequest, t: T): string {
  const services = r.services.length
    ? r.services.map((s) => s.name).join(', ')
    : t('orderRequests.unknown.servicesShort');
  return `${t(`orderRequests.mode.${modeOf(r)}`)} · ${services}`;
}

/** Buyurtma formasidagi izoh — xizmatlar va mijoz gapi, operator tilida. */
function orderNotes(request: OrderRequest, t: T): string {
  const parts = [t('orderRequests.orderNote.prefix')];
  if (request.services.length) {
    parts.push(
      `${t('orderRequests.rows.services')}: ${request.services.map((s) => s.name).join(', ')}`,
    );
  }
  parts.push(whenText(request, t));
  if (request.comment) parts.push(`${t('orderRequests.rows.comment')}: ${request.comment}`);
  return parts.join(' · ');
}

export function OrderRequestsPage() {
  const { t } = useTranslation();
  const [view, setView] = useUrlTabs<OrderRequestView>('view', VIEWS, 'open');
  const counts = useOrderRequestCounts();
  const [calling, setCalling] = useState<OrderRequest | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('orderRequests.title')}
        description={t('orderRequests.subtitle')}
        icon={ShoppingBasket}
      />

      <Tabs value={view} onValueChange={(v) => setView(v as OrderRequestView)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="open" className={segmentTabsTrigger}>
              <Inbox className="size-4 shrink-0 opacity-70" />
              {t('orderRequests.views.open')}
              {counts.data?.open ? (
                <span className={segmentTabsCountBadge}>{counts.data.open}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="closed" className={segmentTabsTrigger}>
              <CheckCircle2 className="size-4 shrink-0 opacity-70" />
              {t('orderRequests.views.closed')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {/*
        Ro'yxat — har so'rov BITTA ixcham qator (pochta qutisidagidek).
        Ilgari har so'rov katta karta edi: bitta so'rov yarim ekranni
        egallab, yonida bo'sh joy qolardi va ro'yxat ko'z bilan
        qamralmasdi (foydalanuvchi ko'rsatgan).
      */}
      <PaginatedListView<OrderRequest>
        queryKey={[...orderRequestKeys.all, 'page', view]}
        url="/order-requests"
        params={{ view }}
        refetchInterval={view === 'open' ? 30_000 : false}
        loadingState={<LoadingState />}
        emptyTitle={t(`orderRequests.empty.${view}.title`)}
        emptyDescription={t(`orderRequests.empty.${view}.description`)}
      >
        {(rows) => (
          <ul className="divide-y divide-border">
            {rows.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                onCall={() => setCalling(request)}
              />
            ))}
          </ul>
        )}
      </PaginatedListView>

      {calling ? (
        <CallDialog request={calling} onClose={() => setCalling(null)} />
      ) : null}
    </div>
  );
}

// ─── Qator ─────────────────────────────────────────────────────────────

function RequestRow({
  request,
  onCall,
}: {
  request: OrderRequest;
  onCall: () => void;
}) {
  const { t } = useTranslation();
  const open = request.status === 'pending';
  const customer = request.customer;
  const tel = toTelHref(customer.phoneNumber);
  const mapHref = request.location
    ? `https://www.google.com/maps?q=${request.location.lat},${request.location.lng}`
    : null;
  const address = request.addressText ?? customer.address ?? null;
  const someoneCalling = open && request.calling;

  return (
    <li
      className={cn(
        'grid gap-x-6 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] lg:items-center',
        someoneCalling && 'bg-primary/4',
      )}
    >
      {/* KIM */}
      <div className="flex min-w-0 items-start gap-3">
        <UserAvatar
          fullName={customer.fullName}
          className="size-10"
          fallbackClassName="bg-primary/10 font-semibold text-primary"
        />
        <div className="min-w-0">
          <p className="truncate font-semibold leading-tight">{customer.fullName}</p>
          {tel ? (
            <a
              href={tel}
              className="text-sm tabular-nums text-muted-foreground hover:text-primary"
            >
              {formatPhoneOrDash(customer.phoneNumber)}
            </a>
          ) : (
            <span className="text-sm text-muted-foreground">
              {formatPhoneOrDash(customer.phoneNumber)}
            </span>
          )}
          <div className="mt-1 flex flex-wrap gap-1">
            <CustomerContext request={request} />
          </div>
        </div>
      </div>

      {/* NIMA SO'RADI */}
      <div className="min-w-0 space-y-1 text-sm">
        <p className="font-medium">{whatText(request, t)}</p>
        {/* Ajratgich «·» yo'q — telefonda qator uzilganda u oxirida osilib
            qolardi; manzilni ikonka o'zi ajratadi. */}
        <p className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-muted-foreground">
          <span>{whenText(request, t)}</span>
          {mapHref ? (
            <a
              href={mapHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <MapPin className="size-3.5" />
              {address ?? t('orderRequests.openMap')}
            </a>
          ) : address ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" />
              {address}
            </span>
          ) : null}
        </p>
        {request.comment ? (
          <p className="line-clamp-2 text-muted-foreground" title={request.comment}>
            «{request.comment}»
          </p>
        ) : null}
        {open ? <OpenState request={request} /> : null}
      </div>

      {/* HOLAT va AMAL */}
      <div className="flex flex-wrap items-center gap-3 lg:flex-col lg:items-end lg:gap-2">
        {open ? (
          <>
            <WaitingChip request={request} />
            <Button
              variant={someoneCalling ? 'outline' : 'default'}
              className="max-lg:flex-1"
              onClick={onCall}
            >
              <PhoneCall className="size-4" />
              {t('orderRequests.actions.call')}
            </Button>
          </>
        ) : (
          <ClosedOutcome request={request} />
        )}
      </div>
    </li>
  );
}

function WaitingChip({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const futureCallback =
    request.callbackAt && new Date(request.callbackAt).getTime() > Date.now();
  if (futureCallback) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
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
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium',
        waitingTone(since),
      )}
      title={formatDateTime(request.createdAt)}
    >
      {waitingLabel(since, t)}
    </span>
  );
}

/** «Yangi mijoz» yoki «Doimiy · 5 ta buyurtma» (+ qarz). */
function CustomerContext({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const c = request.customer;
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
  return (
    <>
      {request.calling ? (
        <p className="flex items-center gap-1.5 font-medium text-primary">
          <PhoneCall className="size-3.5 animate-pulse" />
          {t('orderRequests.state.calling', { name: request.calling.fullName })}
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
function ClosedOutcome({ request }: { request: OrderRequest }) {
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
          <span className="flex items-center gap-1.5 font-medium text-primary lg:justify-end">
            <CheckCircle2 className="size-4" />
            {t('orderRequests.closed.converted')}
            {request.order ? (
              <Link to={`/orders/${request.order.id}`} className="hover:underline">
                #{request.order.orderNumber}
              </Link>
            ) : null}
          </span>
        );
      case 'declined':
        return (
          <span className="flex items-center gap-1.5 font-medium lg:justify-end">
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
          <span className="flex items-center gap-1.5 font-medium text-destructive lg:justify-end">
            <ShieldAlert className="size-4" />
            {t('orderRequests.closed.fake')}
          </span>
        );
      case 'unreachable':
        return (
          <span className="flex items-center gap-1.5 font-medium lg:justify-end">
            <PhoneMissed className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.unreachable', { count: request.attempts })}
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 font-medium lg:justify-end">
            <Undo2 className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.cancelled')}
          </span>
        );
    }
  })();

  return (
    <div className="space-y-1 text-sm lg:text-right">
      {head}
      {meta && request.status !== 'cancelled' ? (
        <p className="text-xs text-muted-foreground">{meta}</p>
      ) : null}
      {request.note ? (
        <p className="text-xs text-muted-foreground">«{request.note}»</p>
      ) : null}
      {request.status === 'fake' && request.blockedUntil ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground lg:justify-end">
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

// ─── Qo'ng'iroq oynasi ─────────────────────────────────────────────────

type Choice = 'agreed' | 'no_answer' | 'callback' | 'declined' | 'fake';

const CHOICES: { value: Choice; icon: typeof PhoneCall }[] = [
  { value: 'agreed', icon: CheckCircle2 },
  { value: 'no_answer', icon: PhoneMissed },
  { value: 'callback', icon: CalendarClock },
  { value: 'declined', icon: ThumbsDown },
  { value: 'fake', icon: ShieldAlert },
];

/** Qayta qo'ng'iroq soatlari — ish kunining odatiy oralig'i. */
const CALLBACK_HOURS = [9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20];

function atDayHour(dayOffset: number, hour: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/**
 * Qayta qo'ng'iroq vaqti — KUN va SOAT tugmalari bilan. Ilgari brauzerning
 * xom «dd.mm.yyyy, --:--» maydoni turardi: operator mijoz bilan
 * gaplashayotganda uni to'ldirish noqulay edi.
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
      'rounded-lg border px-3 py-1.5 text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40',
      active
        ? 'border-primary bg-primary text-primary-foreground'
        : 'border-border bg-background hover:bg-muted',
    );
  const same = (a: Date | null, b: Date) =>
    !!a && Math.abs(a.getTime() - b.getTime()) < 60_000;

  return (
    <div className="space-y-2.5">
      <p className="text-sm font-medium">{t('orderRequests.outcome.callbackPick')}</p>
      <button
        type="button"
        className={chip(same(value, inHour))}
        onClick={() => onChange(inHour)}
      >
        {t('orderRequests.outcome.quick.inHour')}
      </button>
      <div className="grid grid-cols-3 gap-1.5">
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
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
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
 * «Qo'ng'iroq qilish»: oyna ochiladi va boshqa operatorlar «X hozir
 * qo'ng'iroq qilyapti» ni ko'radi (to'siq emas). Gaplashib bo'lgach
 * NATIJA tanlanadi. Natijasiz yopilsa belgi OLIB TASHLANADI — aks holda
 * hech kim gaplashmayotgan mijoz 10 daqiqa «band» ko'rinardi.
 */
function CallDialog({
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
  const [choice, setChoice] = useState<Choice | null>(null);
  const [callbackAt, setCallbackAt] = useState<Date | null>(null);
  const [reason, setReason] = useState<OrderRequestDeclineReason | null>(null);
  const [note, setNote] = useState('');
  const { mutate: markCallingMutate } = markCalling;

  useEffect(() => {
    markCallingMutate(request.id);
  }, [request.id, markCallingMutate]);

  const tel = toTelHref(request.customer.phoneNumber);
  const phone = formatPhoneOrDash(request.customer.phoneNumber);
  const lastAttempt = request.attempts + 1 >= request.maxAttempts;
  const canSave =
    choice === 'agreed' ||
    choice === 'no_answer' ||
    choice === 'fake' ||
    (choice === 'callback' && !!callbackAt) ||
    (choice === 'declined' && !!reason);

  const dismiss = () => {
    releaseCalling.mutate(request.id);
    onClose();
  };

  const submit = async () => {
    if (!choice) return;
    if (choice === 'agreed') {
      onClose();
      navigate(buildOrderRequestOrderHref(request, orderNotes(request, t)));
      return;
    }
    await save.mutateAsync({
      id: request.id,
      data:
        choice === 'callback'
          ? { result: 'callback', callbackAt: callbackAt!.toISOString() }
          : choice === 'declined'
            ? { result: 'declined', declineReason: reason!, note: note.trim() || undefined }
            : choice === 'fake'
              ? { result: 'fake', note: note.trim() || undefined }
              : { result: 'no_answer' },
    });
    toast.success(t(`orderRequests.toast.${choice}`));
    onClose();
  };

  const hint = useMemo(() => {
    if (!choice) return null;
    const key =
      choice === 'no_answer' && lastAttempt
        ? 'orderRequests.outcome.no_answer.hintLast'
        : `orderRequests.outcome.${choice}.hint`;
    return t(key, { count: request.attempts + 1, max: request.maxAttempts });
  }, [choice, lastAttempt, request.attempts, request.maxAttempts, t]);

  const context = [
    whenText(request, t),
    request.attempts > 0
      ? t('orderRequests.state.attempts', {
          count: request.attempts,
          max: request.maxAttempts,
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Dialog open onOpenChange={(o) => (!o ? dismiss() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{request.customer.fullName}</DialogTitle>
          <DialogDescription>{whatText(request, t)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          {/* 1. QO'NG'IROQ — raqam katta, bosiladigan. */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 rounded-xl border bg-muted/30 p-3">
              <Phone className="size-5 shrink-0 text-primary" />
              <span className="flex-1 text-lg font-semibold tabular-nums">{phone}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={t('orderRequests.call.copy')}
                title={t('orderRequests.call.copy')}
                onClick={async () => {
                  await navigator.clipboard?.writeText(request.customer.phoneNumber);
                  toast.success(t('orderRequests.call.copied'));
                }}
              >
                <Copy className="size-4" />
              </Button>
              {tel ? (
                <Button asChild size="sm">
                  <a href={tel}>
                    <PhoneCall className="size-4" />
                    {t('orderRequests.call.dial')}
                  </a>
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{context}</p>
          </div>

          {/* 2. NATIJA */}
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('orderRequests.outcome.question')}</p>
            <div className="grid grid-cols-2 gap-2">
              {CHOICES.map(({ value, icon: Icon }) => {
                const selected = choice === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setChoice(value)}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors',
                      value === 'agreed' && 'col-span-2',
                      selected
                        ? value === 'fake'
                          ? 'border-destructive bg-destructive/5 text-destructive'
                          : 'border-primary bg-primary/5 text-primary'
                        : 'border-border hover:bg-muted/60',
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {t(`orderRequests.outcome.${value}.title`)}
                  </button>
                );
              })}
            </div>
            {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
          </div>

          {choice === 'callback' ? (
            <CallbackPicker value={callbackAt} onChange={setCallbackAt} />
          ) : null}

          {choice === 'declined' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {ORDER_REQUEST_DECLINE_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={reason === r}
                    onClick={() => setReason(r)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-sm transition-colors',
                      reason === r
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    {t(`orderRequests.declineReasons.${r}`)}
                  </button>
                ))}
              </div>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.outcome.notePlaceholder')}
              />
            </div>
          ) : null}

          {choice === 'fake' ? (
            <div className="space-y-2">
              <InfoCallout tone="warning">{t('orderRequests.outcome.fake.warning')}</InfoCallout>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('orderRequests.outcome.notePlaceholder')}
              />
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={dismiss}>
            {t('orderRequests.call.close')}
          </Button>
          <Button
            disabled={!canSave || save.isPending}
            variant={choice === 'fake' ? 'destructive' : 'default'}
            onClick={() => void submit()}
          >
            {choice === 'agreed'
              ? t('orderRequests.outcome.agreed.submit')
              : choice === 'callback' && callbackAt
                ? t('orderRequests.outcome.callbackSubmit', {
                    when: formatDateTime(callbackAt.toISOString()),
                  })
                : t('orderRequests.outcome.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
