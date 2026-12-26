import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  ClockAlert,
  IdCard,
  MoreHorizontal,
  PhoneCall,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CustomerPerkTags } from '@/components/customers/CustomerPerkTags';
import { RequestOwnerMenu } from '@/components/order-requests/AssignRequestMenu';
import { ConversationPanel } from '@/components/order-requests/ConversationPanel';
import { RequestWorkspaceLoading } from '@/components/order-requests/InboxListLoading';
import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { OrderFormSheet } from '@/components/order-requests/OrderFormSheet';
import { RequestDuplicates } from '@/components/order-requests/RequestDuplicates';
import {
  RequestMoreFacts,
  RequestStateLine,
  RequestWantFacts,
  RequestWhoFacts,
} from '@/components/order-requests/RequestLeadFacts';
import { RequestReminders } from '@/components/order-requests/RequestReminders';
import {
  CallDialog,
  ClosedOutcome,
  MatchCheck,
  OpenState,
  type CallIntent,
} from '@/components/order-requests/request-parts';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useNow } from '@/hooks/useNow';
import { useTranslation } from '@/i18n';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useManagerAccess } from '@/lib/use-manager-access';
import { cn } from '@/lib/utils';
import { hasPerks } from '@/modules/customers/utils/perks';
import {
  buildOrderRequestOrderHref,
  useMarkOrderRequestCalling,
  useOrderRequest,
  minutesLeft,
  roughMinutes,
  waitTone,
  type OrderRequest,
  type ReplyTimes,
} from '@/modules/order-requests';
import {
  requestDisplayName,
  requestSourceLabel,
  whoLine,
} from '@/modules/order-requests/utils/request-text';
import { useAuthStore } from '@/stores/auth-store';

const K = 'orderRequests.inbox';
type LeadWait = { waitingSince: string | null } & ReplyTimes;

/**
 * Bitta odam bilan ish joyi (egasi tasdiqlagan maket, 2026-12-25). Kompyuterda
 * ikki ustun: suhbat va odam. Telefonda ikkalasi alohida BUTUN ekran (pastki
 * menyu yashiriladi): suhbat tepasidagi qator bosilsa odam haqidagi ekran.
 */
export function RequestWorkspace({
  id,
  wait,
  slaMinutes,
  person,
  onPerson,
  onBack,
  onOpen,
  onMine,
  onSaved,
  onOutcome,
  openOrder,
  onOrderClosed,
}: {
  id: string;
  /** Mijoz qachondan beri kutyapti va qachongacha javob kerak (ro'yxat qatoridan). */
  wait: LeadWait | null;
  slaMinutes: number;
  /** Tor ekranda odam haqidagi ekran ochiq. */
  person: boolean;
  onPerson: (open: boolean) => void;
  onBack: () => void;
  onOpen: (id: string) => void;
  /** Mas'ulsiz murojaat shu xodimniki bo'ldi (javob yozdi, qo'ng'iroq qildi). */
  onMine: () => void;
  /** Buyurtma ochildi. */
  onSaved: () => void;
  /** «Keyinroq» yoki «Yopish» saqlandi. */
  onOutcome: () => void;
  /** «Qo'ng'iroq keldi → Buyurtma ochish»: murojaat bilan birga forma ham. */
  openOrder: boolean;
  onOrderClosed: () => void;
}) {
  const { t } = useTranslation();
  const { data: request, isLoading } = useOrderRequest(id);
  const { customers: canWork } = useManagerAccess();
  const me = useAuthStore((s) => s.user?.id);
  const markCalling = useMarkOrderRequestCalling();
  const [intent, setIntent] = useState<CallIntent | null>(null);
  const [orderHref, setOrderHref] = useState<string | null>(null);

  // Egasizligi ko'rilgan murojaat endi meniki — ro'yxat «Meniki» ga o'tadi,
  // aks holda ochiq turgan odam ro'yxatdan yo'qolib qolardi.
  const free = useRef<string | null>(null);
  const ownerId = request?.id === id ? (request.owner?.id ?? null) : undefined;
  useEffect(() => {
    if (ownerId === undefined) return;
    if (ownerId === null) free.current = id;
    else if (free.current === id) {
      free.current = null;
      if (ownerId === me) onMine();
    }
  }, [id, ownerId, me, onMine]);

  const frame =
    'relative flex min-w-0 flex-1 max-md:fixed max-md:inset-0 max-md:z-40 max-md:bg-background max-md:pb-[env(safe-area-inset-bottom)] max-md:pt-[env(safe-area-inset-top)]';
  if (isLoading || !request)
    return (
      <div className={frame}>
        <RequestWorkspaceLoading />
      </div>
    );

  const name = requestDisplayName(request, t);
  const open = request.status === 'pending';
  const acts = open && canWork;
  const tel = toTelHref(request.customer.phoneNumber);
  const phone = formatPhoneOrDash(request.customer.phoneNumber);
  const perks = request.profile?.perks;
  const start = (what: CallIntent) =>
    // Raqam ma'lum — oraliq oynasiz, darrov buyurtma.
    what === 'order' && tel
      ? setOrderHref(buildOrderRequestOrderHref(request))
      : setIntent(what);

  const call =
    acts && tel ? (
      <Button variant="outline" className="h-10 shrink-0 max-md:size-11 max-md:p-0" asChild>
        <a
          href={tel}
          aria-label={t('orderRequests.actions.call')}
          onClick={() => markCalling.mutate(request.id)}
        >
          <PhoneCall className="size-[18px]" />
          <span className="max-md:sr-only">{t(`${K}.channel.phone`)}</span>
        </a>
      </Button>
    ) : null;
  const back = (onClick: () => void, className?: string) => (
    <Button
      variant="ghost"
      size="icon"
      className={cn('-ml-2 size-11 shrink-0', className)}
      onClick={onClick}
      aria-label={t(`${K}.back`)}
    >
      <ArrowLeft className="size-5" />
    </Button>
  );

  return (
    <div className={frame}>
      <div
        className={cn('flex min-w-0 flex-1 flex-col bg-muted/40', person && 'max-xl:hidden')}
      >
        <header className="flex min-h-16 items-center gap-2.5 border-b border-border/60 bg-card px-3 py-2 sm:px-4">
          {back(onBack, 'md:hidden')}
          <LeadAvatar
            name={name}
            src={request.instagram?.profilePic ?? null}
            source={request.source}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{name}</p>
            <p className="hidden truncate text-xs text-muted-foreground 2xl:block">
              {tel && name !== phone ? phone : requestSourceLabel(request, t)}
            </p>
            {/* Tor ustunda mas'ul ism ostida: yonma-yon turganda ismni siqib chiqarardi. */}
            <div className="flex text-xs text-muted-foreground 2xl:hidden">
              <RequestOwnerMenu request={request} canWork={canWork} />
            </div>
          </div>
          <div className="flex min-w-0 max-w-[45%] text-sm text-muted-foreground max-2xl:hidden">
            <RequestOwnerMenu request={request} canWork={canWork} />
          </div>
          {call}
        </header>

        <WaitStrip wait={wait} slaMinutes={slaMinutes} />

        {/* Tor ekranda odam haqida eng kerakligi va uning ekraniga yo'l. */}
        <button
          type="button"
          onClick={() => onPerson(true)}
          className="flex min-h-11 items-center gap-2 border-b border-border/60 bg-card px-3 py-1.5 text-left sm:px-4 xl:hidden"
        >
          <span className="min-w-0 flex-1">
            {perks && hasPerks(perks) ? (
              <CustomerPerkTags short perks={perks} />
            ) : (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <UserRound className="size-4 shrink-0" />
                <span className="truncate">{whoLine(request, t)}</span>
              </span>
            )}
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
        </button>

        <div className="min-h-0 flex-1">
          <ConversationPanel
            key={request.id}
            request={request}
            canWork={canWork}
            actions={
              acts ? (
                <div className="flex gap-2 xl:hidden">
                  <Button className="h-11 min-w-0 flex-1 gap-1.5 px-2.5" onClick={() => start('order')}>
                    <ShoppingBag className="size-[18px]" />
                    <span className="truncate">{t(`${K}.action.order`)}</span>
                  </Button>
                  <Button
                    variant="outline"
                    className="h-11 shrink-0 gap-1.5 px-3"
                    onClick={() => start('later')}
                  >
                    <Clock className="size-[18px]" />
                    <span className="truncate">{t(`${K}.action.later`)}</span>
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-11 shrink-0"
                        aria-label={t(`${K}.action.more`)}
                      >
                        <MoreHorizontal className="size-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="top" className="w-56">
                      <DropdownMenuItem className="min-h-11" onSelect={() => start('close')}>
                        <X className="size-4" />
                        {t(`${K}.action.title.close`)}
                      </DropdownMenuItem>
                      <DropdownMenuItem className="min-h-11" onSelect={() => onPerson(true)}>
                        <IdCard className="size-4" />
                        {t(`${K}.action.person`)}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : null
            }
          />
        </div>
      </div>

      <aside
        className={cn(
          'min-w-0 flex-col bg-muted/40 xl:flex xl:w-[18.5rem] 2xl:w-[21rem] xl:shrink-0 xl:border-l xl:border-border/60 xl:bg-card',
          person ? 'flex flex-1 xl:flex-none' : 'hidden',
        )}
      >
        <header className="flex min-h-16 items-center gap-2 border-b border-border/60 bg-card px-3 py-2 sm:px-4 xl:hidden">
          {back(() => onPerson(false))}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{whoLine(request, t)}</p>
          </div>
          {call}
        </header>
        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3 sm:p-4 xl:gap-0 xl:p-0">
          {acts ? (
            <div className="hidden gap-2 border-b border-border/60 p-4 xl:grid xl:grid-cols-2">
              <Button className="col-span-2 h-11" onClick={() => start('order')}>
                <ShoppingBag className="size-[18px]" />
                {t(`${K}.action.order`)}
              </Button>
              <Button variant="outline" className="h-11" onClick={() => start('later')}>
                <Clock className="size-[18px]" />
                {t(`${K}.action.later`)}
              </Button>
              <Button variant="outline" className="h-11" onClick={() => start('close')}>
                <X className="size-[18px]" />
                {t(`${K}.action.close`)}
              </Button>
            </div>
          ) : null}
          <Notices
            request={request}
            canWork={canWork}
            wait={wait}
            onOpen={onOpen}
          />
          <RequestWhoFacts request={request} canWork={canWork} />
          <RequestWantFacts request={request} />
          {open ? <RequestReminders requestId={request.id} canWork={canWork} /> : null}
          <RequestMoreFacts request={request} />
          {request.customer.id ? (
            <Button variant="outline" className="h-11 bg-card xl:hidden" asChild>
              <Link to={`/customers/${request.customer.id}`}>
                <IdCard className="size-[18px]" />
                {t(`${K}.who.openPage`)}
              </Link>
            </Button>
          ) : null}
        </div>
      </aside>

      {intent ? (
        <CallDialog
          request={request}
          intent={intent}
          onClose={() => setIntent(null)}
          onSaved={onOutcome}
          onAgreed={(href) => setOrderHref(href)}
        />
      ) : null}
      <OrderFormSheet
        href={orderHref ?? (openOrder && acts ? buildOrderRequestOrderHref(request) : null)}
        title={name}
        source={requestSourceLabel(request, t)}
        quick={request.services.length > 0 || !!request.addressText || !!request.location}
        onClose={() => {
          setOrderHref(null);
          if (openOrder) onOrderClosed();
        }}
        onSaved={() => {
          setOrderHref(null);
          onSaved();
        }}
      />
    </div>
  );
}

/** Javob muddati yaqinlashgan yoki o'tgan bo'lsa — suhbatning tepasida (maket, 2026-12-26). */
function WaitStrip({ wait, slaMinutes }: { wait: LeadWait | null; slaMinutes: number }) {
  const { t } = useTranslation();
  const now = useNow();
  if (!wait?.waitingSince) return null;
  const tone = waitTone(wait, now);
  if (tone === 'ok') return null;
  const waited = Math.max(1, Math.round((now - Date.parse(wait.waitingSince)) / 60_000));
  const time = formatDurationMinutes(roughMinutes(waited), t);
  return (
    <p
      className={cn(
        'flex items-center gap-2 px-4 py-2 text-sm font-medium',
        tone === 'late'
          ? 'bg-red-500/10 text-red-700 dark:text-red-300'
          : 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
      )}
    >
      <ClockAlert className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0">
        {tone === 'late'
          ? t(`${K}.strip.late`, { time, limit: formatDurationMinutes(slaMinutes, t) })
          : t('operatorHome.todo.left', {
              time,
              left: formatDurationMinutes(minutesLeft(wait.replyBy, now), t),
            })}
      </span>
    </p>
  );
}

/** Faqat bor bo'lsa chiqadigan gaplar: natija, kelishilgan vaqt, «Shu odammi?». */
function Notices({
  request,
  canWork,
  wait,
  onOpen,
}: {
  request: OrderRequest;
  canWork: boolean;
  wait: LeadWait | null;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const open = request.status === 'pending';
  const state = open && (!!request.callbackAt || request.attempts > 0);
  return (
    <div className="grid gap-3 empty:hidden xl:px-4 xl:pt-4">
      {!open ? (
        <div className="rounded-xl border border-border/60 bg-card p-4 xl:p-3">
          <ClosedOutcome request={request} />
        </div>
      ) : null}
      {request.status === 'merged' && request.mergedIntoId ? (
        <Button variant="outline" onClick={() => onOpen(request.mergedIntoId!)}>
          {t(`${K}.duplicates.openMain`)}
        </Button>
      ) : null}
      {state ? (
        <div className="grid gap-1.5 rounded-xl border border-border/60 bg-card p-4 xl:p-3">
          <RequestStateLine
            request={request}
            waitingSince={wait?.waitingSince ?? null}
            replyBy={wait?.replyBy ?? null}
          />
          <OpenState request={request} />
        </div>
      ) : null}
      {open && request.customerMatchCheck ? (
        <MatchCheck request={request} canWork={canWork} />
      ) : null}
      {open ? (
        <RequestDuplicates requestId={request.id} canWork={canWork} onOpen={onOpen} />
      ) : null}
    </div>
  );
}
