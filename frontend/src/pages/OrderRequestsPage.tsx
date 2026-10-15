import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Inbox,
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
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { toDatetimeLocalValue } from '@/lib/format-date';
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
  useUnblockOrderRequest,
  type OrderRequest,
  type OrderRequestDeclineReason,
  type OrderRequestView,
} from '@/modules/order-requests';

const VIEWS: readonly OrderRequestView[] = ['open', 'closed'];

type T = (key: string, params?: Record<string, string | number>) => string;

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

/** So'rovning BITTA jumla bilan mazmuni — «nima so'radi?». */
function requestHeadline(request: OrderRequest, t: T): string {
  return t(`orderRequests.headline.${request.fulfillmentMode ?? 'none'}`);
}

/** Buyurtma formasidagi izoh — xizmatlar va mijoz gapi, operator tilida. */
function orderNotes(request: OrderRequest, t: T): string {
  const parts = [t('orderRequests.orderNote.prefix')];
  if (request.services.length) {
    parts.push(
      `${t('orderRequests.rows.services')}: ${request.services.map((s) => s.name).join(', ')}`,
    );
  }
  parts.push(`${t('orderRequests.rows.when')}: ${t(`orderRequests.when.${request.preferredWhen}`)}`);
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

      <PaginatedListView<OrderRequest>
        queryKey={[...orderRequestKeys.all, 'page', view]}
        url="/order-requests"
        params={{ view }}
        bare
        refetchInterval={view === 'open' ? 30_000 : false}
        loadingState={<LoadingState />}
        emptyTitle={t(`orderRequests.empty.${view}.title`)}
        emptyDescription={t(`orderRequests.empty.${view}.description`)}
      >
        {(rows) => (
          // Tablar bilan BIR kenglikda: tor o'rta ustun keng tab qatori
          // ostida «tushib qolgan» bo'lib ko'rinardi.
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {rows.map((request) => (
              <OrderRequestCard
                key={request.id}
                request={request}
                onCall={() => setCalling(request)}
              />
            ))}
          </div>
        )}
      </PaginatedListView>

      <CallOutcomeDialog request={calling} onClose={() => setCalling(null)} />
    </div>
  );
}

// ─── Karta ─────────────────────────────────────────────────────────────

function OrderRequestCard({
  request,
  onCall,
}: {
  request: OrderRequest;
  onCall: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const open = request.status === 'pending';
  const customer = request.customer;
  const tel = toTelHref(customer.phoneNumber);
  const mapHref = request.location
    ? `https://www.google.com/maps?q=${request.location.lat},${request.location.lng}`
    : null;
  const address = request.addressText ?? customer.address ?? null;
  // Qayta qo'ng'iroq vaqti bo'lsa kutish shundan sanaladi.
  const waitingSince =
    request.callbackAt && new Date(request.callbackAt).getTime() <= Date.now()
      ? request.callbackAt
      : request.createdAt;
  const futureCallback =
    request.callbackAt && new Date(request.callbackAt).getTime() > Date.now();

  const when =
    open && !futureCallback ? (
      <span
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium',
          waitingTone(waitingSince),
        )}
        title={formatDateTime(request.createdAt)}
      >
        <Clock className="size-3.5" />
        {waitingLabel(waitingSince, t)}
      </span>
    ) : (
      <span className="whitespace-nowrap text-xs text-muted-foreground">
        {formatDateTime(request.createdAt)}
      </span>
    );

  return (
    <Card className={cn('overflow-hidden', !open && 'opacity-90')}>
      <CardContent className="p-0">
        {/* 1. KIM — va mijoz kimligi haqida kontekst (yangi / doimiy). */}
        <div className="flex items-start gap-3 p-5 pb-4">
          <UserAvatar
            fullName={customer.fullName}
            className="size-11"
            fallbackClassName="bg-primary/10 text-base font-semibold text-primary"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold leading-tight">
              {customer.fullName}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              {tel ? (
                <a href={tel} className="whitespace-nowrap tabular-nums hover:text-primary">
                  {formatPhoneOrDash(customer.phoneNumber)}
                </a>
              ) : (
                <span className="whitespace-nowrap">{formatPhoneOrDash(customer.phoneNumber)}</span>
              )}
              <CustomerContext request={request} />
            </div>
            <div className="mt-2 sm:hidden">{when}</div>
          </div>
          {/* Keng ekranda o'ngda; telefonda ism ostida — ismni siqmasin. */}
          <div className="hidden shrink-0 sm:block">{when}</div>
        </div>

        {/* 2. NIMA SO'RADI — jumla, so'ng yorliqli qatorlar. */}
        <div className="border-y border-border/60 bg-muted/30 px-5 py-4">
          <p className="font-medium">{requestHeadline(request, t)}</p>
          <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-sm">
            <Row label={t('orderRequests.rows.services')}>
              {request.services.length ? (
                request.services.map((s) => s.name).join(', ')
              ) : (
                <Muted>{t('orderRequests.unknown.services')}</Muted>
              )}
            </Row>
            <Row label={t('orderRequests.rows.when')}>
              {t(`orderRequests.when.${request.preferredWhen}`)}
            </Row>
            <Row label={t('orderRequests.rows.address')}>
              {address ? <span>{address}</span> : null}
              {mapHref ? (
                <a
                  href={mapHref}
                  target="_blank"
                  rel="noreferrer"
                  className={cn('font-medium text-primary hover:underline', address && 'ml-2')}
                >
                  {t('orderRequests.openMap')}
                </a>
              ) : null}
              {!address && !mapHref ? <Muted>{t('orderRequests.unknown.address')}</Muted> : null}
            </Row>
            {request.comment ? (
              <Row label={t('orderRequests.rows.comment')}>
                <span className="whitespace-pre-line">«{request.comment}»</span>
              </Row>
            ) : null}
          </dl>
        </div>

        {/* 3. HOLAT va AMAL. */}
        <div className="space-y-3 p-5 pt-4">
          {open ? <OpenState request={request} /> : <ClosedOutcome request={request} />}
          {open ? (
            <Button className="w-full sm:w-auto" onClick={onCall}>
              <PhoneCall className="size-4" />
              {t('orderRequests.actions.call')}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** «Yangi mijoz» yoki «Doimiy mijoz · 5 ta buyurtma» (+ qarz). */
function CustomerContext({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const c = request.customer;
  if (c.removed) {
    return <span>· {t('orderRequests.customer.removed')}</span>;
  }
  return (
    <>
      {c.isNew || c.ordersCount === 0 ? (
        <Badge variant="info" className="gap-1 whitespace-nowrap">
          <Sparkles className="size-3" />
          {t('orderRequests.customer.new')}
        </Badge>
      ) : (
        <span className="whitespace-nowrap">
          · {t('orderRequests.customer.regular', { count: c.ordersCount })}
        </span>
      )}
      {c.debt > 0 ? (
        <Badge variant="warning" className="whitespace-nowrap">
          {t('orderRequests.customer.debt', { amount: formatMoney(c.debt) })}
        </Badge>
      ) : null}
    </>
  );
}

/** Ochiq so'rov holati: kim gaplashyapti, urinishlar, qayta qo'ng'iroq. */
function OpenState({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const lines: React.ReactNode[] = [];

  if (request.calling) {
    lines.push(
      <p key="calling" className="flex items-center gap-2 font-medium text-primary">
        <PhoneCall className="size-4 animate-pulse" />
        {t('orderRequests.state.calling', { name: request.calling.fullName })}
      </p>,
    );
  }
  if (request.callbackAt) {
    const due = new Date(request.callbackAt).getTime() <= Date.now();
    lines.push(
      <p
        key="callback"
        className={cn('flex items-center gap-2', due ? 'font-medium text-amber-700 dark:text-amber-400' : '')}
      >
        <CalendarClock className="size-4" />
        {t(due ? 'orderRequests.state.callbackDue' : 'orderRequests.state.callback', {
          when: formatDateTime(request.callbackAt),
        })}
      </p>,
    );
  }
  if (request.attemptLog.length) {
    lines.push(
      <ul key="log" className="space-y-1 text-muted-foreground">
        {request.attemptLog.map((a, i) => (
          <li key={`${a.at}-${i}`} className="flex gap-2">
            <span className="tabular-nums">{formatDateTime(a.at)}</span>
            <span>·</span>
            <span>
              {a.byName ? `${a.byName} — ` : ''}
              {a.result === 'no_answer'
                ? t('orderRequests.attempt.no_answer')
                : t('orderRequests.attempt.callback', {
                    when: a.callbackAt ? formatDateTime(a.callbackAt) : '—',
                  })}
            </span>
          </li>
        ))}
      </ul>,
    );
  }
  if (!lines.length) {
    lines.push(
      <p key="new" className="text-muted-foreground">
        {t('orderRequests.state.notCalled')}
      </p>,
    );
  }
  return (
    <div className="space-y-2 text-sm">
      {request.attempts > 0 ? (
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('orderRequests.state.attempts', {
            count: request.attempts,
            max: request.maxAttempts,
          })}
        </p>
      ) : null}
      {lines}
    </div>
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
          <span className="flex items-center gap-2 font-medium text-primary">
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
          <span className="flex items-center gap-2 font-medium">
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
          <span className="flex items-center gap-2 font-medium text-destructive">
            <ShieldAlert className="size-4" />
            {t('orderRequests.closed.fake')}
          </span>
        );
      case 'unreachable':
        return (
          <span className="flex items-center gap-2 font-medium">
            <PhoneMissed className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.unreachable', { count: request.attempts })}
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-2 font-medium">
            <Undo2 className="size-4 text-muted-foreground" />
            {t('orderRequests.closed.cancelled')}
          </span>
        );
    }
  })();

  return (
    <div className="space-y-1.5 text-sm">
      {head}
      {meta && request.status !== 'cancelled' ? (
        <p className="text-muted-foreground">{meta}</p>
      ) : null}
      {request.note ? <p className="text-muted-foreground">«{request.note}»</p> : null}
      {request.status === 'fake' && request.blockedUntil ? (
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <Ban className="size-4" />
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

// ─── Qo'ng'iroq natijasi ───────────────────────────────────────────────

type Choice = 'agreed' | 'no_answer' | 'callback' | 'declined' | 'fake';

const CHOICES: { value: Choice; icon: typeof Clock }[] = [
  { value: 'agreed', icon: CheckCircle2 },
  { value: 'no_answer', icon: PhoneMissed },
  { value: 'callback', icon: CalendarClock },
  { value: 'declined', icon: ThumbsDown },
  { value: 'fake', icon: ShieldAlert },
];

function quickTimes(t: T): { label: string; at: Date }[] {
  const now = new Date();
  const inHour = new Date(now.getTime() + 60 * 60_000);
  const evening = new Date(now);
  evening.setHours(18, 0, 0, 0);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  return [
    { label: t('orderRequests.outcome.quick.inHour'), at: inHour },
    ...(evening.getTime() > inHour.getTime()
      ? [{ label: t('orderRequests.outcome.quick.evening'), at: evening }]
      : []),
    { label: t('orderRequests.outcome.quick.tomorrow'), at: tomorrow },
  ];
}

/**
 * «Qo'ng'iroq qilish» — oyna ochiladi, raqam bosiladigan bo'ladi va
 * boshqa operatorlar «X hozir qo'ng'iroq qilyapti» ni ko'radi. Gaplashib
 * bo'lgach NATIJA tanlanadi; har natijaning oqibati tanlov ostida yozilgan.
 */
function CallOutcomeDialog({
  request,
  onClose,
}: {
  request: OrderRequest | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const markCalling = useMarkOrderRequestCalling();
  const save = useOrderRequestOutcome();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [callbackAt, setCallbackAt] = useState('');
  const [reason, setReason] = useState<OrderRequestDeclineReason | null>(null);
  const [note, setNote] = useState('');
  const requestId = request?.id;
  const { mutate: markCallingMutate } = markCalling;

  // Oyna ochilishi = «qo'ng'iroq qilyapman» (har so'rovga bir marta).
  useEffect(() => {
    if (requestId) markCallingMutate(requestId);
  }, [requestId, markCallingMutate]);

  const reset = () => {
    setChoice(null);
    setCallbackAt('');
    setReason(null);
    setNote('');
  };
  const close = () => {
    reset();
    onClose();
  };

  if (!request) return null;
  const tel = toTelHref(request.customer.phoneNumber);
  const lastAttempt = request.attempts + 1 >= request.maxAttempts;
  const canSave =
    choice === 'agreed' ||
    choice === 'no_answer' ||
    choice === 'fake' ||
    (choice === 'callback' && !!callbackAt) ||
    (choice === 'declined' && !!reason);

  const submit = async () => {
    if (!choice) return;
    if (choice === 'agreed') {
      const href = buildOrderRequestOrderHref(request, orderNotes(request, t));
      close();
      navigate(href);
      return;
    }
    await save.mutateAsync({
      id: request.id,
      data:
        choice === 'callback'
          ? { result: 'callback', callbackAt: new Date(callbackAt).toISOString() }
          : choice === 'declined'
            ? { result: 'declined', declineReason: reason!, note: note.trim() || undefined }
            : choice === 'fake'
              ? { result: 'fake', note: note.trim() || undefined }
              : { result: 'no_answer' },
    });
    toast.success(t(`orderRequests.toast.${choice}`));
    close();
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? close() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('orderRequests.outcome.title')}</DialogTitle>
          <DialogDescription>
            {request.customer.fullName}
            {tel ? (
              <>
                {' · '}
                <a href={tel} className="font-semibold text-primary tabular-nums hover:underline">
                  {formatPhoneOrDash(request.customer.phoneNumber)}
                </a>
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2">
          <p className="text-sm text-muted-foreground">{t('orderRequests.outcome.question')}</p>
          {CHOICES.map(({ value, icon: Icon }) => {
            const selected = choice === value;
            const hintKey =
              value === 'no_answer' && lastAttempt
                ? 'orderRequests.outcome.no_answer.hintLast'
                : `orderRequests.outcome.${value}.hint`;
            return (
              <div
                key={value}
                className={cn(
                  'rounded-xl border transition-colors',
                  selected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                )}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setChoice(value)}
                  className="flex w-full items-start gap-3 p-3 text-left"
                >
                  <Icon
                    className={cn(
                      'mt-0.5 size-5 shrink-0',
                      selected ? 'text-primary' : 'text-muted-foreground',
                      value === 'fake' && selected && 'text-destructive',
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {t(`orderRequests.outcome.${value}.title`)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(hintKey, { count: request.attempts + 1, max: request.maxAttempts })}
                    </span>
                  </span>
                </button>

                {selected && value === 'callback' ? (
                  <div className="space-y-2 px-3 pb-3 pl-11">
                    <div className="flex flex-wrap gap-1.5">
                      {quickTimes(t).map((q) => (
                        <Button
                          key={q.label}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setCallbackAt(toDatetimeLocalValue(q.at.toISOString()))}
                        >
                          {q.label}
                        </Button>
                      ))}
                    </div>
                    <Input
                      type="datetime-local"
                      value={callbackAt}
                      onChange={(e) => setCallbackAt(e.target.value)}
                      className="h-9 w-56"
                    />
                  </div>
                ) : null}

                {selected && value === 'declined' ? (
                  <div className="space-y-2 px-3 pb-3 pl-11">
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

                {selected && value === 'fake' ? (
                  <div className="space-y-2 px-3 pb-3 pl-11">
                    <InfoCallout tone="warning">{t('orderRequests.outcome.fake.warning')}</InfoCallout>
                    <Textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t('orderRequests.outcome.notePlaceholder')}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={!canSave || save.isPending}
            variant={choice === 'fake' ? 'destructive' : 'default'}
            onClick={() => void submit()}
          >
            {choice === 'agreed'
              ? t('orderRequests.outcome.agreed.submit')
              : t('orderRequests.outcome.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
