import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  CircleHelp,
  Clock,
  Factory,
  Home,
  Inbox,
  MapPin,
  PhoneCall,
  ShoppingBasket,
  Sparkles,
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
import { UserAvatar } from '@/components/common/UserAvatar';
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
  if (minutes < 30) return 'bg-primary/10 text-primary';
  if (minutes < 120) return 'bg-amber-500/10 text-amber-700 dark:text-amber-400';
  return 'bg-destructive/10 text-destructive';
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
          <div className="grid gap-4 xl:grid-cols-2">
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
  // Mijoz tanlamagan narsa — alohida «tanlanmagan» qatori emas, bitta
  // izoh: operator nima so'rashi kerakligini biladi.
  const unknown = [
    !request.fulfillmentMode && t('orderRequests.ask.mode'),
    request.services.length === 0 && t('orderRequests.ask.services'),
    !address && !mapHref && t('orderRequests.ask.address'),
  ].filter(Boolean) as string[];

  const when = open ? (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium',
        waitingTone(request.createdAt),
      )}
      title={formatDateTime(request.createdAt)}
    >
      <Clock className="size-3.5" />
      {waitingLabel(request.createdAt, t)}
    </span>
  ) : (
    <span className="whitespace-nowrap text-xs text-muted-foreground">
      {formatDateTime(request.createdAt)}
    </span>
  );

  return (
    <Card className="flex flex-col overflow-hidden">
      <CardContent className="flex flex-1 flex-col gap-4 p-5">
        {/* Kim va qachondan beri kutmoqda. */}
        <div className="flex items-start gap-3">
          <UserAvatar
            fullName={customer?.fullName ?? '?'}
            className="size-11"
            fallbackClassName="bg-primary/10 text-base font-semibold text-primary"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="truncate text-base font-semibold leading-tight">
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
                className="mt-0.5 inline-block whitespace-nowrap text-sm text-muted-foreground tabular-nums hover:text-primary"
              >
                {formatPhoneOrDash(customer?.phoneNumber)}
              </a>
            ) : (
              <p className="mt-0.5 whitespace-nowrap text-sm text-muted-foreground">
                {formatPhoneOrDash(customer?.phoneNumber)}
              </p>
            )}
            <div className="mt-2 sm:hidden">{when}</div>
          </div>
          {/* Keng ekranda o'ngda; telefonda raqam ostida — ismni siqmasin. */}
          <div className="hidden shrink-0 sm:block">{when}</div>
        </div>

        {/* So'rovning o'zi — bitta qator chip: o'qish bir qarashda. */}
        {request.fulfillmentMode || request.services.length || request.preferredWhen !== 'agree' ? (
          <div className="flex flex-wrap gap-1.5">
            {request.fulfillmentMode ? (
              <Chip icon={request.fulfillmentMode === 'on_site' ? Home : Factory} strong>
                {t(`orderRequests.modeShort.${request.fulfillmentMode}`)}
              </Chip>
            ) : null}
            {request.preferredWhen !== 'agree' ? (
              <Chip icon={Clock} strong>
                {t(`orderRequests.when.${request.preferredWhen}`)}
              </Chip>
            ) : null}
            {request.services.map((s) => (
              <Chip key={s.id || s.name}>{s.name}</Chip>
            ))}
          </div>
        ) : null}

        {address || mapHref ? (
          <p className="flex items-start gap-2 text-sm">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              {address ? <span>{address}</span> : null}
              {mapHref ? (
                <a
                  href={mapHref}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    'font-medium text-primary hover:underline',
                    address && 'ml-2',
                  )}
                >
                  {t('orderRequests.openMap')}
                </a>
              ) : null}
            </span>
          </p>
        ) : null}

        {request.comment ? (
          <blockquote className="border-l-2 border-primary/40 pl-3 text-sm text-foreground/80">
            <span className="whitespace-pre-line">{request.comment}</span>
          </blockquote>
        ) : null}

        {open && unknown.length ? (
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <CircleHelp className="mt-0.5 size-4 shrink-0" />
            <span>
              {t('orderRequests.ask.prefix')} {unknown.join(', ')}
            </span>
          </p>
        ) : null}

        <div className="mt-auto border-t border-border/60 pt-4">
          {open ? (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Button
                className="col-span-2 sm:col-span-1"
                onClick={() => navigate(buildOrderRequestOrderHref(request))}
              >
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
                variant="ghost"
                className="text-muted-foreground hover:text-destructive sm:ml-auto"
                onClick={onReject}
              >
                <Ban className="size-4" />
                {t('orderRequests.actions.reject')}
              </Button>
            </div>
          ) : (
            <ClosedOutcome request={request} />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Chip({
  icon: Icon,
  strong = false,
  children,
}: {
  icon?: typeof Clock;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm',
        strong
          ? 'bg-primary/10 font-medium text-primary'
          : 'bg-muted text-foreground',
      )}
    >
      {Icon ? <Icon className="size-3.5" /> : null}
      {children}
    </span>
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
