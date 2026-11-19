import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardList,
  ExternalLink,
  MessageCircleMore,
  Search,
  Settings2,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { InfoCallout } from '@/components/common';
import { InstagramGlyph } from '@/components/common/social-icons';
import { InstagramChatPanel } from '@/components/order-requests/InstagramChatPanel';
import { QuickRepliesDialog } from '@/components/order-requests/QuickRepliesDialog';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatPhoneOrDash } from '@/lib/phone';
import { useManagerAccess } from '@/lib/use-manager-access';
import { cn } from '@/lib/utils';
import {
  CONVERSATION_VIEWS,
  LEAD_STAGES,
  useConversations,
  useOrderRequest,
  type ConversationItem,
  type ConversationView,
} from '@/modules/order-requests';
import { useAuthStore } from '@/stores/auth-store';
import {
  CallDialog,
  ClosedOutcome,
  CustomerContext,
  LeadChips,
  MatchCheck,
} from '@/pages/OrderRequestsPage';

const K = 'orderRequests.inbox';
/** Navbat (ish) ko'rinishlari — qolganlari «Boshqa» ostida. */
const QUEUE_VIEWS: ConversationView[] = ['waiting', 'unassigned', 'mine', 'handoff', 'ai'];
const OTHER_VIEWS: ConversationView[] = ['later', 'open', 'closed'];

/**
 * «Yozishmalar» — Instagram Direct suhbatlari bilan ishlash joyi
 * (2026-11-19, foydalanuvchi bilan kelishilgan; Intercom / HubSpot / Kommo /
 * respond.io naqshi). Chapda ko'rinishlar, keyin suhbatlar ENG UZOQ KUTGAN
 * tartibida, o'rtada suhbat, o'ngda murojaat (bosqich, mas'ul, natija).
 * «Murojaatlar» — qo'ng'iroq navbati, bu yer — yozishma navbati; murojaat
 * bitta, ikkala sahifa uni ikki tomondan ko'rsatadi. Tanlov URL'da
 * (`?view=&id=`). Telefonda — ro'yxat yoki suhbat, «Orqaga» bilan.
 */
export function ConversationsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const rawView = params.get('view');
  const view: ConversationView = CONVERSATION_VIEWS.includes(rawView as ConversationView)
    ? (rawView as ConversationView)
    : 'waiting';
  const selectedId = params.get('id');
  const [q, setQ] = useState('');
  const { data, isLoading } = useConversations(view, q.trim());
  const items = data?.items ?? [];
  const counts = data?.counts;
  const [quickOpen, setQuickOpen] = useState(false);
  const role = useAuthStore((s) => s.user?.role);
  const canEditQuick = role === 'company_admin' || role === 'manager';

  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  };

  return (
    <div
      // Sarlavha (h-14 / sm:h-16) + main bo'shlig'i (2rem) + telefonda pastki
      // menyu (~4.1rem, `AssistantPage` bilan bir o'lchov) va AI tugmasi (3.5rem).
      className="flex h-[calc(100dvh-9rem-4.1rem-env(safe-area-inset-bottom))] min-h-[28rem] flex-col gap-3 sm:h-[calc(100dvh-9.5rem-4.1rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-6rem)]"
    >
      <div className="flex items-center gap-3">
        <h1 className="flex-1 text-xl font-semibold tracking-tight">{t(`${K}.title`)}</h1>
        {canEditQuick ? (
          <Button variant="outline" size="sm" onClick={() => setQuickOpen(true)}>
            <Settings2 className="size-4" />
            {t(`${K}.quickReplies`)}
          </Button>
        ) : null}
      </div>

      <Card className="flex min-h-0 flex-1 overflow-hidden p-0">
        {/* 1. Ko'rinishlar */}
        <nav
          aria-label={t(`${K}.viewsLabel`)}
          className={cn(
            'w-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border/60 p-2 2xl:flex',
            'hidden',
          )}
        >
          <ViewGroup label={t(`${K}.group.queue`)} />
          {QUEUE_VIEWS.map((v) => (
            <ViewLink key={v} view={v} active={view === v} count={counts?.[v as keyof typeof counts]} onPick={() => set({ view: v, id: null })} />
          ))}
          <ViewGroup label={t(`${K}.group.other`)} />
          {OTHER_VIEWS.map((v) => (
            <ViewLink
              key={v}
              view={v}
              active={view === v}
              count={v === 'closed' ? undefined : counts?.[v as keyof typeof counts]}
              onPick={() => set({ view: v, id: null })}
            />
          ))}
          {data && data.slaMinutes > 0 ? (
            <p className="mt-auto rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
              {t(`${K}.sla`, { minutes: data.slaMinutes })}
            </p>
          ) : null}
        </nav>

        {/* 2. Ro'yxat */}
        <section
          className={cn(
            'flex w-full shrink-0 flex-col border-r border-border/60 md:w-72',
            selectedId && 'hidden md:flex',
          )}
        >
          <div className="space-y-2 border-b border-border/60 p-3">
            {/* Telefonda va o'rta ekranda ko'rinishlar — tanlov. */}
            <select
              aria-label={t(`${K}.viewsLabel`)}
              value={view}
              onChange={(e) => set({ view: e.target.value, id: null })}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm 2xl:hidden"
            >
              {CONVERSATION_VIEWS.map((v) => (
                <option key={v} value={v}>
                  {t(`${K}.view.${v}`)}
                  {v !== 'closed' && counts ? ` (${counts[v as keyof typeof counts]})` : ''}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t(`${K}.search`)}
                className="pl-8"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {view === 'closed' ? t(`${K}.sortRecent`) : t(`${K}.sortWaiting`)}
            </p>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
            {isLoading ? (
              <li className="p-4 text-sm text-muted-foreground">…</li>
            ) : items.length === 0 ? (
              <li className="p-6 text-center text-sm text-muted-foreground">
                {t(`${K}.empty.${view}`)}
              </li>
            ) : (
              items.map((c) => (
                <ConversationRow
                  key={c.id}
                  item={c}
                  slaMinutes={data?.slaMinutes ?? 0}
                  active={c.id === selectedId}
                  onPick={() => set({ id: c.id })}
                />
              ))
            )}
          </ul>
        </section>

        {/* 3–4. Suhbat va murojaat */}
        {selectedId ? (
          <Conversation id={selectedId} onBack={() => set({ id: null })} />
        ) : (
          <div className="hidden flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground md:flex">
            <div className="space-y-2">
              <MessageCircleMore className="mx-auto size-8 opacity-50" />
              <p>{t(`${K}.pick`)}</p>
            </div>
          </div>
        )}
      </Card>

      {quickOpen ? <QuickRepliesDialog onClose={() => setQuickOpen(false)} /> : null}
    </div>
  );
}

function ViewGroup({ label }: { label: string }) {
  return (
    <p className="mt-2 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground first:mt-0">
      {label}
    </p>
  );
}

function ViewLink({
  view,
  active,
  count,
  onPick,
}: {
  view: ConversationView;
  active: boolean;
  count?: number;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  // «Operator kerak» va «Javob kutmoqda» — ish; soni rangli.
  const strong = (view === 'waiting' || view === 'handoff') && (count ?? 0) > 0;
  return (
    <button
      type="button"
      onClick={onPick}
      className={cn(
        'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
        active ? 'bg-primary/10 font-medium text-foreground' : 'hover:bg-muted',
      )}
    >
      <span className="flex-1">{t(`${K}.view.${view}`)}</span>
      {count ? (
        <span
          className={cn(
            'rounded-full px-1.5 text-xs tabular-nums',
            strong
              ? view === 'handoff'
                ? 'bg-amber-100 font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                : 'bg-primary font-semibold text-primary-foreground'
              : 'text-muted-foreground',
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

/** Kutish matni qisqa: «22 daq», «3 soat», «2 kun». */
function waitShort(
  since: string,
  now: number,
  t: (k: string, p?: Record<string, string | number>) => string,
) {
  const minutes = Math.max(0, Math.round((now - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return t(`${K}.wait.minutes`, { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(`${K}.wait.hours`, { count: hours });
  return t(`${K}.wait.days`, { count: Math.floor(hours / 24) });
}

function ConversationRow({
  item,
  slaMinutes,
  active,
  onPick,
}: {
  item: ConversationItem;
  slaMinutes: number;
  active: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const userId = useAuthStore((s) => s.user?.id);
  const now = useNow();
  const last = item.lastMessage;
  const name = item.name || (item.username ? `@${item.username}` : t('orderRequests.call.unknownName'));
  const waitedMin = item.waitingSince
    ? (now - new Date(item.waitingSince).getTime()) / 60_000
    : 0;
  // Muddat sozlangan: oshgan — qizil, yarmidan o'tgan — sariq; sozlanmagan — neytral.
  const waitTone = !item.waitingSince
    ? ''
    : slaMinutes > 0 && waitedMin >= slaMinutes
      ? 'bg-destructive/10 text-destructive font-semibold'
      : slaMinutes > 0 && waitedMin >= slaMinutes / 2
        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold'
        : 'bg-muted text-muted-foreground';
  const lastAt = last ? new Date(last.sentAt) : null;
  const today = lastAt && lastAt.toDateString() === new Date(now).toDateString();
  const preview = !last
    ? ''
    : last.text
      ? last.text
      : last.hasAttachment
        ? t('orderRequests.instagram.attachment')
        : '';

  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className={cn(
          'flex w-full gap-2.5 px-3 py-2.5 text-left',
          active ? 'bg-primary/10' : 'hover:bg-muted/60',
        )}
      >
        <Avatar src={item.profilePic} name={name} />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex items-baseline gap-2">
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-sm',
                item.waitingSince ? 'font-semibold' : 'font-medium',
              )}
            >
              {name}
            </span>
            {lastAt ? (
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {today ? formatTimeOfDay(last!.sentAt, locale) : formatDate(last!.sentAt)}
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              'block truncate text-xs',
              item.waitingSince ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {last && last.direction === 'out'
              ? `${last.byAi ? t(`${K}.prefixAi`) : t(`${K}.prefixYou`)}: `
              : ''}
            {preview}
          </span>
          <span className="flex flex-wrap gap-1 pt-0.5 text-[11px]">
            {item.waitingSince ? (
              <span className={cn('rounded-full px-1.5', waitTone)}>
                {waitShort(item.waitingSince, now, t)}
              </span>
            ) : null}
            {item.handoff ? (
              <span className="rounded-full bg-amber-100 px-1.5 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                {t('orderRequests.instagram.handoffChip')}
              </span>
            ) : null}
            {item.aiActive ? (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 text-primary">
                <Sparkles className="size-3" />
                AI
              </span>
            ) : null}
            {item.status === 'pending' ? (
              <span className="rounded-full bg-muted px-1.5 text-muted-foreground">
                {item.owner
                  ? item.owner.id === userId
                    ? t('orderRequests.ownerMe')
                    : item.owner.fullName
                  : t(`${K}.unassigned`)}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}

function Avatar({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  const initials = name.replace('@', '').slice(0, 2).toUpperCase();
  return src && !broken ? (
    <img
      src={src}
      alt=""
      onError={() => setBroken(true)}
      className="size-10 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
      {initials}
    </span>
  );
}

/** O'rtada suhbat, o'ngda murojaat kartasi. */
function Conversation({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useTranslation();
  const { data: request, isLoading } = useOrderRequest(id);
  const { customers: canWork } = useManagerAccess();
  const [calling, setCalling] = useState(false);
  // Kichik ekranda murojaat paneli suhbat ustida ochiladi.
  const [leadOpen, setLeadOpen] = useState(false);
  if (isLoading || !request) {
    return <div className="flex-1 p-6 text-sm text-muted-foreground">…</div>;
  }
  const name =
    request.customer.fullName ||
    (request.instagram?.username ? `@${request.instagram.username}` : t('orderRequests.call.unknownName'));
  const open = request.status === 'pending';

  return (
    <div className="relative flex min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col bg-muted/20">
        <header className="flex items-center gap-2.5 border-b border-border/60 bg-background px-3 py-2">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label={t(`${K}.back`)}>
            <ArrowLeft className="size-4" />
          </Button>
          <Avatar src={request.instagram?.profilePic ?? null} name={name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
              <InstagramGlyph className="size-3" />
              {request.instagram?.username ? `@${request.instagram.username}` : 'Instagram'}
              {request.customer.phoneNumber ? ` · ${formatPhoneOrDash(request.customer.phoneNumber)}` : ''}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="xl:hidden"
            onClick={() => setLeadOpen((v) => !v)}
          >
            <ClipboardList className="size-4" />
            {t(`${K}.lead`)}
          </Button>
        </header>
        <div className="min-h-0 flex-1">
          <InstagramChatPanel request={request} canWork={canWork} fill />
        </div>
      </div>

      {/* 4. Murojaat — keng ekranda */}
      <aside
        className={cn(
          'w-72 shrink-0 flex-col gap-3 overflow-y-auto border-l border-border/60 bg-background p-3 pb-16 xl:static xl:flex',
          leadOpen ? 'absolute inset-y-0 right-0 z-20 flex w-full max-w-sm shadow-xl' : 'hidden',
        )}
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">{t(`${K}.lead`)}</p>
          <Button
            variant="ghost"
            size="sm"
            className="xl:hidden"
            onClick={() => setLeadOpen(false)}
          >
            {t(`${K}.closePanel`)}
          </Button>
        </div>
        {request.stage ? <StageBar stage={request.stage} /> : null}
        <div className="flex flex-wrap items-center gap-1.5">
          <LeadChips request={request} canWork={canWork} />
          <CustomerContext request={request} />
        </div>
        {open && request.customerMatchCheck ? (
          <MatchCheck request={request} canWork={canWork} />
        ) : null}
        <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-2 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">{t(`${K}.fact.phone`)}</dt>
          <dd className="tabular-nums">
            {request.customer.phoneNumber
              ? formatPhoneOrDash(request.customer.phoneNumber)
              : <span className="text-muted-foreground">{t(`${K}.fact.none`)}</span>}
          </dd>
          <dt className="text-muted-foreground">{t('orderRequests.rows.services')}</dt>
          <dd>
            {request.services.length
              ? request.services.map((s) => s.name).join(', ')
              : <span className="text-muted-foreground">{t(`${K}.fact.none`)}</span>}
          </dd>
          <dt className="text-muted-foreground">{t(`${K}.fact.when`)}</dt>
          <dd>{t(`orderRequests.when.${request.preferredWhen}`)}</dd>
          <dt className="text-muted-foreground">{t('orderRequests.rows.address')}</dt>
          <dd>
            {request.addressText ?? request.customer.address ?? (
              <span className="text-muted-foreground">{t(`${K}.fact.none`)}</span>
            )}
          </dd>
        </dl>
        {request.comment ? (
          <InfoCallout tone="info" title={t('orderRequests.rows.comment')}>
            {request.comment}
          </InfoCallout>
        ) : null}
        <div className="mt-auto grid gap-2 pt-2">
          {open ? (
            canWork ? (
              <Button onClick={() => setCalling(true)}>
                <ClipboardList className="size-4" />
                {t('orderRequests.actions.recordOutcome')}
              </Button>
            ) : null
          ) : (
            <ClosedOutcome request={request} />
          )}
          {request.customer.id ? (
            <Button variant="outline" asChild>
              <Link to={`/customers/${request.customer.id}`}>
                <ExternalLink className="size-4" />
                {t(`${K}.openCustomer`)}
              </Link>
            </Button>
          ) : null}
        </div>
      </aside>

      {calling ? <CallDialog request={request} onClose={() => setCalling(false)} /> : null}
    </div>
  );
}

function StageBar({ stage }: { stage: (typeof LEAD_STAGES)[number] }) {
  const { t } = useTranslation();
  const at = LEAD_STAGES.indexOf(stage);
  // Nomlar oltita tor ustunga sig'maydi — faqat joriy bosqich yoziladi.
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        {t(`${K}.stage`)}:{' '}
        <span className="font-medium text-foreground">
          {t(`orderRequests.pipeline.${stage}`)}
        </span>
      </p>
      <div className="flex gap-1" aria-hidden>
        {LEAD_STAGES.map((s, i) => (
          <span
            key={s}
            className={cn('h-1 flex-1 rounded-full', i <= at ? 'bg-primary' : 'bg-muted')}
          />
        ))}
      </div>
    </div>
  );
}
