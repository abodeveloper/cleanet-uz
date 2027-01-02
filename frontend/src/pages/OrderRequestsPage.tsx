import { useCallback, useEffect, useState } from 'react';
import { MessageSquareText, PhoneCall, Search, SearchX, X } from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { EmptyState, PageHeader } from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { BulkAssignBar } from '@/components/order-requests/AssignRequestMenu';
import { CallStartDialog } from '@/components/order-requests/CallStartDialog';
import { InboxFilter } from '@/components/order-requests/InboxFilter';
import { InboxListLoading } from '@/components/order-requests/InboxListLoading';
import { InboxRow } from '@/components/order-requests/InboxRow';
import { LeadHoldersPanel } from '@/components/order-requests/LeadHoldersPanel';
import { RequestWorkspace } from '@/components/order-requests/RequestWorkspace';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTranslation } from '@/i18n';
import { useManagerAccess } from '@/lib/use-manager-access';
import { cn } from '@/lib/utils';
import {
  INBOX_CHANNELS,
  INBOX_SCOPES,
  useInbox,
  useInboxCounts,
  type InboxChannel,
  type InboxGroup,
  type InboxItem,
  type InboxScope,
} from '@/modules/order-requests';
import { INBOX_VIEW_DOT } from '@/modules/order-requests/utils/inbox-row-state';
import { useAuthStore } from '@/stores/auth-store';

const K = 'orderRequests.inbox';
const PAGE = 40;
/** Tabdagi son — JAVOB KERAK bo'lganlar, shuning uchun qizil; 0 yozilmaydi: «Hammasi 0» ochiq murojaat yo'q deb o'qilardi. */
const NEED_BADGE =
  'min-w-[1.25rem] px-1 bg-destructive text-white group-data-[state=active]:bg-destructive group-data-[state=active]:text-white dark:group-data-[state=active]:bg-destructive dark:group-data-[state=active]:text-white';

/**
 * «Murojaatlar» — mijoz bilan ishlashning BITTA joyi (2026-11-19); menyuda
 * «Suhbatlar»: nazorat (`LeadOverviewPage`, `LeadStagesPage`)
 * 2026-12-26 da alohida sahifalarga chiqdi. Ko'rinishi egasi tasdiqlagan maket
 * bo'yicha (2026-12-25): ro'yxat ustida BITTA tab qatori — kimniki, sonlari — JAVOB KERAK
 * bo'lganlar (menyudagi son bilan bitta qoida); holatlar tab emas, ro'yxat ichida sarlavha, birinchi navbatdagi ish
 * doim tepada; kanal va yopilganlar filtr tugmasida. Ilgari ikki tab qatori
 * oltita holat bilan: operator qaysi tabda ish borligini qidirib yurardi.
 *
 * Tanlov URL'da (`?scope=&view=closed&channel=&owner=&id=&person=1`). Telefonda
 * odamni ochish — tarixga yangi qadam: «orqaga» ro'yxatga qaytaradi.
 */
export function OrderRequestsPage() {
  const [params] = useSearchParams();
  const role = useAuthStore((s) => s.user?.role);
  const supervisor = role === 'company_admin' || role === 'manager';
  // «Jamoa» va «Bosqichlar» shu sahifaning ko'rinishi edi — eski havolalar.
  const mode = params.get('mode');
  if (supervisor && mode === 'team') return <Navigate to="/order-requests/overview" replace />;
  if (mode === 'stages') return <Navigate to="/order-requests/stages" replace />;
  return <LeadChats supervisor={supervisor} />;
}

function LeadChats({ supervisor }: { supervisor: boolean }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  // Menyudan ochilganda (manzilda tanlov yo'q) server aytgan doiraga BIR MARTA
  // o'tiladi: menyu belgisi sanagan ish ko'rinadigan joy.
  const bare = params.size === 0;
  const landing = useInboxCounts(bare);
  const start = bare ? landing.data?.start : undefined;
  useEffect(() => {
    if (start) setParams({ scope: start.scope }, { replace: true });
  }, [start, setParams]);
  const landingPending = bare && (landing.isPending || Boolean(start));

  const { customers: canWork } = useManagerAccess();
  const phone = useMediaQuery('(max-width: 767px)');

  // Eski havolalardagi `view=waiting|due|open…` — endi bitta ochiq ro'yxat.
  const closed = params.get('view') === 'closed';
  const rawChannel = params.get('channel') ?? '';
  const channel: InboxChannel | '' = (INBOX_CHANNELS as readonly string[]).includes(rawChannel)
    ? (rawChannel as InboxChannel)
    : '';
  const selectedId = params.get('id');
  const rawScope = params.get('scope') ?? (params.get('view') === 'mine' ? 'mine' : '');
  const scope: InboxScope = (INBOX_SCOPES as readonly string[]).includes(rawScope)
    ? (rawScope as InboxScope)
    : // Xabarnomadagi havola (`?id=`) boshqa operatorniki bo'lishi mumkin.
      supervisor || selectedId
      ? 'all'
      : 'mine';
  const rawOwner = params.get('owner') ?? '';
  const owner =
    supervisor && scope === 'all' && /^(none|[0-9a-f-]{36})$/i.test(rawOwner) ? rawOwner : '';

  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [size, setSize] = useState<{ key: string; limit: number } | null>(null);
  const listKey = [scope, closed, channel, owner, q.trim()].join('|');
  const limit = size?.key === listKey ? size.limit : PAGE;
  const { data, isLoading, isPlaceholderData } = useInbox({
    view: closed ? 'closed' : 'active',
    channel,
    q: q.trim(),
    owner,
    scope,
    limit,
  });
  // Boshqa doiraning qatorlari yangi tab ostida ko'rsatilmaydi — skelet;
  // «Yana ko'rsatish» da esa ro'yxat joyida turadi.
  const listLoading = isLoading || landingPending || (isPlaceholderData && limit === PAGE);
  const items = listLoading ? [] : (data?.items ?? []);
  const slaMinutes = data?.slaMinutes ?? 0;

  // Belgilash rejimi — bir nechtasini birdan boshqa xodimga berish.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const togglePick = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev ?? []);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const callParam = params.get('call');
  const [callOpen, setCallOpen] = useState(false);

  const set = useCallback(
    (patch: Record<string, string | null>, push = false) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v) p.set(k, v);
            else p.delete(k);
          }
          return p;
        },
        { replace: !push },
      ),
    [setParams],
  );
  const onMine = useCallback(() => {
    if (scope === 'unowned') set({ scope: 'mine' });
  }, [scope, set]);

  const filtered = !!(q.trim() || owner || channel || closed);
  const clearFilters = () => {
    setQ('');
    set({ owner: null, channel: null, view: null });
  };

  // Bu tabda ochiq murojaat yo'q: bo'sh rasm o'rniga ular hozir kimda ekani.
  const idle = !filtered && !listLoading && items.length === 0;
  // Korxonada bitta ham ochiq murojaat bo'lmasa «kimda» ro'yxati ham yo'q.
  const elsewhere = idle && !!data?.counts.scopes.all;
  const holders = (
    <LeadHoldersPanel onOpen={({ scope: to, id }) => set({ scope: to, id, person: null }, phone && !!id)} />
  );

  const pickTab = (v: string) => {
    setPicked(null);
    set({ scope: v, owner: null, id: null, person: null });
  };
  // Kompyuterda sahifa bo'sh ochilmaydi: birinchi navbatdagi mijozning yozishmasi
  // tayyor turadi. Manzilga yoziladi — ro'yxat har 10 soniyada qayta tartiblanganda
  // ochiq suhbat almashib ketmasin. Ochish murojaatni OLMAYDI.
  const first = items[0];
  const autoOpen =
    !phone && !selectedId && !filtered && !picked && (first?.inbox.group === 'waiting' || first?.inbox.group === 'due')
      ? first.id
      : null;
  useEffect(() => {
    if (autoOpen) set({ id: autoOpen });
  }, [autoOpen, set]);
  const filter = (
    <InboxFilter
      closed={closed}
      channel={channel}
      owner={owner}
      supervisor={supervisor}
      canPickOwner={scope === 'all'}
      data={data}
      onChange={(patch) => set({ ...patch, id: null, person: null } as Record<string, string | null>)}
      onPick={
        supervisor && !closed && items.length > 1 ? () => setPicked(new Set()) : undefined
      }
    />
  );
  const search = (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={q}
        autoFocus={phone}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t(`${K}.search`)}
        aria-label={t(`${K}.search`)}
        className="pl-9"
      />
    </div>
  );

  return (
    <div
      className={cn(
        'flex min-h-[26rem] flex-col gap-3 sm:gap-4',
        'h-[calc(100dvh-5.5rem-var(--tabbar-height))] lg:h-[calc(100dvh-6rem)]',
      )}
    >
      {/* Balandlik hisobli sahifa: oradagi masofa `gap` dan, sarlavhaning o'z pastki joyi ortiqcha. */}
      <div className="[&>div]:mb-0">
        <PageHeader
          title={t('nav.leadChats')}
          description={t(`${K}.about`)}
          icon={MessageSquareText}
          help={(compact) => <StaffGuideButton now={{ operator: 'wrote' }} compact={compact} />}
          inline={
            <>
              {phone ? (
                <Button
                  variant="outline"
                  size="icon"
                  className="size-11"
                  aria-label={t(`${K}.search`)}
                  aria-expanded={searching}
                  onClick={() => {
                    if (searching) setQ('');
                    setSearching((v) => !v);
                  }}
                >
                  {searching ? <X className="size-5" /> : <Search className="size-5" />}
                </Button>
              ) : null}
              {phone ? filter : null}
              {canWork ? (
                <Button
                  className="h-11 max-md:size-11 max-md:p-0"
                  aria-label={t(`${K}.callStart.button`)}
                  onClick={() => setCallOpen(true)}
                >
                  <PhoneCall className="size-[18px]" />
                  <span className="max-md:sr-only">{t(`${K}.callStart.button`)}</span>
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      <Card className="flex min-h-0 flex-1 overflow-hidden p-0 max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0">
            <section
              aria-label={t('orderRequests.title')}
              className="flex w-full shrink-0 flex-col border-r border-border/60 md:w-[21rem] 2xl:w-[22rem]"
            >
              {/* Tab ro'yxatni saralaydi — joyi ro'yxat ustida (egasi, 2026-12-27);
                  sarlavha yonida u sahifa bo'limidek o'qilardi. */}
              <div className="space-y-2.5 border-b border-border/60 p-2.5">
                <Tabs value={scope} onValueChange={pickTab}>
                  <div className={cn(segmentTabsShell, 'sm:w-full shadow-none')}>
                    <TabsList aria-label={t(`${K}.scope.label`)} className={cn(segmentTabsList, 'gap-0.5')}>
                      {INBOX_SCOPES.map((s) => (
                        <TabsTrigger key={s} value={s} className={cn(segmentTabsTrigger, 'gap-1 px-1 text-[13px] max-sm:gap-1 max-sm:px-1 sm:px-1')}>
                          {t(`${K}.scope.${s}`)}
                          {data?.counts.todo[s] ? (
                            <span className={cn(segmentTabsCountBadge, NEED_BADGE)}>{data.counts.todo[s]}</span>
                          ) : null}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </div>
                </Tabs>
                {!phone || searching ? (
                  <div className="flex items-center gap-2">
                    {search}
                    {phone ? null : filter}
                  </div>
                ) : null}
              </div>
              {picked ? (
                <div className="border-b border-border/60 px-4 py-2">
                  <BulkAssignBar
                    ids={[...picked]}
                    onDone={() => setPicked(null)}
                    onCancel={() => setPicked(null)}
                  />
                </div>
              ) : null}
              {!closed && !filtered && !listLoading && items.length && data ? (
                <p className="border-b border-border/60 px-4 py-2 text-[13px] text-muted-foreground">
                  {data.counts.todo[scope] ? (
                    <span className="font-semibold text-red-700 dark:text-red-400">
                      {t(`${K}.openLine.need`, { count: data.counts.todo[scope] })}
                    </span>
                  ) : (
                    t(`${K}.openLine.none`)
                  )}
                  , {t(`${K}.openLine.open`, { count: data.counts.scopes[scope] })}
                </p>
              ) : null}
              <div className="min-h-0 flex-1 overflow-y-auto">
                {listLoading ? (
                  <ul className="divide-y divide-border/50">
                    <InboxListLoading />
                  </ul>
                ) : phone && elsewhere ? (
                  <div className="px-4 py-5">{holders}</div>
                ) : items.length === 0 ? (
                  <EmptyState
                    bare
                    icon={filtered ? SearchX : undefined}
                    title={t(closed ? `${K}.empty.closed` : `${K}.empty.${scope}`)}
                    description={filtered ? t(`${K}.emptyFiltered`) : idle ? t(`${K}.newSound`) : undefined}
                    action={
                      filtered ? (
                        <Button variant="outline" size="sm" onClick={clearFilters}>
                          {t(`${K}.clearFilters`)}
                        </Button>
                      ) : scope === 'mine' && data?.counts.todo.unowned ? (
                        <Button variant="outline" size="sm" onClick={() => pickTab('unowned')}>
                          {t(`${K}.empty.toUnowned`, { count: data.counts.todo.unowned })}
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  groupRows(items).map(({ group, rows }) => (
                    <section key={group ?? 'closed'} className="group/list">
                      {group ? (
                        <h2 className="sticky top-0 z-[1] flex min-h-9 items-center gap-2 border-y border-border/60 bg-background px-4 py-1.5 text-[13px] font-semibold group-first/list:border-t-0">
                          <span
                            aria-hidden
                            className={cn('size-2 shrink-0 rounded-full', INBOX_VIEW_DOT[group])}
                          />
                          <span className="shrink-0">{t(`${K}.groupTitle.${group}`)}</span>
                          {group === 'waiting' && rows.length > 1 ? (
                            <span className="min-w-0 truncate font-normal text-muted-foreground">
                              {t(`${K}.groupTitle.oldestFirst`)}
                            </span>
                          ) : null}
                        </h2>
                      ) : null}
                      <ul className="divide-y divide-border/50">
                        {rows.map((item) => (
                          <InboxRow
                            key={item.id}
                            item={item}
                            active={item.id === selectedId}
                            showOwner={scope === 'all'}
                            checked={picked ? picked.has(item.id) : undefined}
                            onPick={() =>
                              picked
                                ? togglePick(item.id)
                                : set({ id: item.id, person: null }, phone)
                            }
                          />
                        ))}
                      </ul>
                    </section>
                  ))
                )}
                {!listLoading && data?.hasMore ? (
                  <div className="p-3">
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={isPlaceholderData || limit >= 200}
                      onClick={() => setSize({ key: listKey, limit: Math.min(200, limit + PAGE) })}
                    >
                      {t(limit >= 200 ? `${K}.useSearch` : `${K}.showMore`)}
                    </Button>
                  </div>
                ) : null}
              </div>
            </section>

            {selectedId ? (
              <RequestWorkspace
                id={selectedId}
                wait={items.find((i) => i.id === selectedId)?.inbox ?? null}
                slaMinutes={slaMinutes}
                person={params.get('person') === '1'}
                onPerson={(on) => set({ person: on ? '1' : null }, on)}
                onBack={() => set({ id: null, person: null, order: null })}
                onOpen={(id) => set({ id, person: null })}
                onMine={onMine}
                openOrder={params.get('order') === '1'}
                onOrderClosed={() => set({ order: null })}
                onOutcome={() => {
                  // Telefonda ish tugadi — ro'yxatga; kompyuterda natija ko'rinib turadi.
                  if (phone) set({ id: null, person: null });
                }}
                onSaved={() =>
                  // Buyurtma ochildi — murojaat yopildi: kompyuterda keyingisi,
                  // telefonda ro'yxat (keyingi odam so'ralmay ochilib qolmasin).
                  set({
                    id: phone ? null : (items.find((i) => i.id !== selectedId)?.id ?? null),
                    person: null,
                    order: null,
                  })
                }
              />
            ) : (
              <div className="hidden min-w-0 flex-1 items-center justify-center overflow-y-auto bg-muted/20 p-6 md:flex">
                {elsewhere ? (
                  holders
                ) : (
                <EmptyState
                  bare
                  scene="pickChat"
                  title={t(idle ? `${K}.holders.clear` : `${K}.pick`)}
                  description={t(idle ? 'operatorHome.clear' : `${K}.pickHint`)}
                />
                )}
              </div>
            )}
      </Card>

      {callOpen || (callParam && canWork) ? (
        <CallStartDialog
          // `new` — raqamsiz havola (qo'ng'iroqlar jurnalidagi tugma): oyna bo'sh ochiladi.
          initialPhone={callParam === 'new' ? '' : (callParam ?? '')}
          auto={!!callParam && params.get('auto') === '1'}
          onClose={() => {
            setCallOpen(false);
            set({ call: null, auto: null });
          }}
          onOpened={(id, order) => {
            setCallOpen(false);
            // Murojaat boshqa operatorniki bo'lishi ham mumkin — «Hammasi».
            set(
              {
                call: null,
                auto: null,
                scope: 'all',
                view: null,
                channel: null,
                owner: null,
                person: null,
                id,
                order: order ? '1' : null,
              },
              phone,
            );
          }}
        />
      ) : null}
    </div>
  );
}

/** Server tartibi saqlanadi: ketma-ket kelgan bir xil holat — bitta sarlavha. */
function groupRows(items: InboxItem[]) {
  const out: { group: InboxGroup | null; rows: InboxItem[] }[] = [];
  for (const item of items) {
    const group = item.inbox.group ?? null;
    const last = out.at(-1);
    if (last && last.group === group) last.rows.push(item);
    else out.push({ group, rows: [item] });
  }
  return out;
}
