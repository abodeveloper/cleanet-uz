import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Clock,
  Factory,
  Home,
  Inbox,
  MapPin,
  MessageSquareText,
  PhoneCall,
  ShoppingBasket,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import {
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
import { Textarea } from '@/components/ui/textarea';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { cn } from '@/lib/utils';
import {
  buildOrderRequestOrderHref,
  orderRequestKeys,
  useOrderRequestCounts,
  useRejectOrderRequest,
  type OrderRequest,
  type OrderRequestView,
} from '@/modules/order-requests';

const VIEWS: readonly OrderRequestView[] = ['open', 'closed'];

/**
 * Kutish uzaygani sari rang: mijoz kutib turibdi, eski so'rov ko'zga
 * tashlanishi kerak (30 daqiqagacha odatiy, 2 soatgacha sariq, keyin qizil).
 */
function waitingTone(createdAt: string): string {
  const minutes = (Date.now() - new Date(createdAt).getTime()) / 60_000;
  if (minutes < 30) return 'text-primary';
  if (minutes < 120) return 'text-amber-600 dark:text-amber-400';
  return 'text-destructive';
}

/** Necha daqiqadan beri kutmoqda — so'z bilan, xom vaqt emas. */
function waitingLabel(
  createdAt: string,
  t: (key: string, params?: { count: number }) => string,
): string {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - new Date(createdAt).getTime()) / 60_000),
  );
  if (minutes < 1) return t('orderRequests.waiting.justNow');
  if (minutes < 60) return t('orderRequests.waiting.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('orderRequests.waiting.hours', { count: hours });
  return t('orderRequests.waiting.days', { count: Math.floor(hours / 24) });
}

export function OrderRequestsPage() {
  const { t } = useTranslation();
  const [view, setView] = useUrlTabs<OrderRequestView>('view', VIEWS, 'open');
  const counts = useOrderRequestCounts();
  const [rejecting, setRejecting] = useState<OrderRequest | null>(null);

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
        refetchInterval={view === 'open' ? 60_000 : false}
        emptyTitle={t(`orderRequests.empty.${view}.title`)}
        emptyDescription={t(`orderRequests.empty.${view}.description`)}
      >
        {(rows) => (
          <div className="space-y-3">
            {rows.map((request) => (
              <OrderRequestCard
                key={request.id}
                request={request}
                onReject={() => setRejecting(request)}
              />
            ))}
          </div>
        )}
      </PaginatedListView>

      <RejectDialog request={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}

function OrderRequestCard({
  request,
  onReject,
}: {
  request: OrderRequest;
  onReject: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const open = request.status === 'pending';
  const customer = request.customer;
  const tel = toTelHref(customer?.phoneNumber);
  const mapHref = request.location
    ? `https://www.google.com/maps?q=${request.location.lat},${request.location.lng}`
    : null;
  const address = request.addressText ?? customer?.address ?? null;

  return (
    <Card
      className={cn(
        'overflow-hidden',
        open && 'border-l-[3px] border-l-primary',
      )}
    >
      <CardContent className="space-y-4 p-4">
        {/* Kim va qachondan beri kutmoqda — operatorning birinchi savoli. */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserRound className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-semibold">
                  {customer?.fullName ?? '—'}
                </p>
                {customer?.isNew ? (
                  <Badge variant="info" className="gap-1">
                    <Sparkles className="size-3" />
                    {t('orderRequests.newCustomer')}
                  </Badge>
                ) : null}
              </div>
              {tel ? (
                <a
                  href={tel}
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  {formatPhoneOrDash(customer?.phoneNumber)}
                </a>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {formatPhoneOrDash(customer?.phoneNumber)}
                </p>
              )}
            </div>
          </div>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground sm:flex-col sm:items-end sm:gap-0.5">
            {open ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-medium',
                  waitingTone(request.createdAt),
                )}
              >
                <Clock className="size-3.5" />
                {waitingLabel(request.createdAt, t)}
              </span>
            ) : null}
            <span>{formatDateTime(request.createdAt)}</span>
          </p>
        </div>

        {/* So'rov tafsiloti — har biri o'z qatorida, bitta izoh satri emas. */}
        <dl className="grid gap-x-6 gap-y-3 rounded-xl bg-muted/40 p-3 text-sm sm:grid-cols-2">
          <Fact
            icon={request.fulfillmentMode === 'on_site' ? Home : Factory}
            label={t('orderRequests.fields.mode')}
          >
            {request.fulfillmentMode
              ? t(`orderRequests.mode.${request.fulfillmentMode}`)
              : t('orderRequests.notChosen')}
          </Fact>
          <Fact icon={Clock} label={t('orderRequests.fields.when')}>
            {t(`orderRequests.when.${request.preferredWhen}`)}
          </Fact>
          <Fact icon={ShoppingBasket} label={t('orderRequests.fields.services')}>
            {request.services.length ? (
              <span className="flex flex-wrap gap-1">
                {request.services.map((s) => (
                  <Badge key={s.id} variant="outline">
                    {s.name}
                  </Badge>
                ))}
              </span>
            ) : (
              <span className="text-muted-foreground">
                {t('orderRequests.servicesUnknown')}
              </span>
            )}
          </Fact>
          <Fact icon={MapPin} label={t('orderRequests.fields.address')}>
            {address ? <span>{address}</span> : null}
            {mapHref ? (
              <a
                href={mapHref}
                target="_blank"
                rel="noreferrer"
                className={cn('text-primary hover:underline', address && 'ml-2')}
              >
                {t('orderRequests.openMap')}
              </a>
            ) : null}
            {!address && !mapHref ? (
              <span className="text-muted-foreground">
                {t('orderRequests.addressUnknown')}
              </span>
            ) : null}
          </Fact>
          {request.comment ? (
            <div className="sm:col-span-2">
              <Fact icon={MessageSquareText} label={t('orderRequests.fields.comment')}>
                <span className="whitespace-pre-line">{request.comment}</span>
              </Fact>
            </div>
          ) : null}
        </dl>

        {open ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button onClick={() => navigate(buildOrderRequestOrderHref(request))}>
              <ShoppingBasket className="size-4" />
              {t('orderRequests.actions.openOrder')}
            </Button>
            {tel ? (
              <Button variant="outline" asChild>
                <a href={tel}>
                  <PhoneCall className="size-4" />
                  {t('orderRequests.actions.call')}
                </a>
              </Button>
            ) : null}
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive sm:ml-auto"
              onClick={onReject}
            >
              <Ban className="size-4" />
              {t('orderRequests.actions.reject')}
            </Button>
          </div>
        ) : (
          <ClosedOutcome request={request} />
        )}
      </CardContent>
    </Card>
  );
}

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Clock;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-0.5">{children}</dd>
      </div>
    </div>
  );
}

/** Ko'rib chiqilgan so'rov: natija bitta jumla bilan. */
function ClosedOutcome({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const who = request.handledBy?.fullName;
  const when = request.handledAt ? formatDateTime(request.handledAt) : null;
  const meta = [who, when].filter(Boolean).join(' · ');

  if (request.status === 'converted') {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="success">{t('orderRequests.status.converted')}</Badge>
        {request.order ? (
          <Link
            to={`/orders/${request.order.id}`}
            className="font-medium text-primary hover:underline"
          >
            #{request.order.orderNumber}
          </Link>
        ) : null}
        {meta ? <span className="text-muted-foreground">{meta}</span> : null}
      </p>
    );
  }
  if (request.status === 'rejected') {
    return (
      <div className="space-y-1 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant="muted">{t('orderRequests.status.rejected')}</Badge>
          {meta ? <span className="text-muted-foreground">{meta}</span> : null}
        </p>
        {request.rejectReason ? (
          <p className="text-muted-foreground">
            {t('orderRequests.reasonLabel')}: {request.rejectReason}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <Badge variant="muted">{t('orderRequests.status.cancelled')}</Badge>
      {when ? <span className="text-muted-foreground">{when}</span> : null}
    </p>
  );
}

function RejectDialog({
  request,
  onClose,
}: {
  request: OrderRequest | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const reject = useRejectOrderRequest();
  const [reason, setReason] = useState('');
  const valid = reason.trim().length >= 2;

  const submit = async () => {
    if (!request || !valid) return;
    await reject.mutateAsync({ id: request.id, reason: reason.trim() });
    toast.success(t('orderRequests.rejected'));
    setReason('');
    onClose();
  };

  return (
    <Dialog
      open={Boolean(request)}
      onOpenChange={(o) => {
        if (!o) {
          setReason('');
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('orderRequests.rejectTitle')}</DialogTitle>
          <DialogDescription>
            {t('orderRequests.rejectDescription', {
              name: request?.customer?.fullName ?? '—',
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Textarea
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('orderRequests.rejectPlaceholder')}
            rows={3}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={!valid || reject.isPending}
            onClick={() => void submit()}
          >
            {t('orderRequests.actions.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
