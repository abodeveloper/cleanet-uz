import { useState } from 'react';
import { useDeclineReasons } from '@/modules/order-requests/hooks/useDeclineReasons';
import { CircleHelp, Clock3, Info } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState, HintTooltip, LoadingState, PageHeader } from '@/components/common';
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { UserAvatar } from '@/components/common/UserAvatar';
import { BoardGuideDialog } from '@/components/order-requests/BoardGuideDialog';
import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { roughMinutes, useInboxBoard, waitTone, type BoardColumn, type BoardItem } from '@/modules/order-requests';
import { WAIT_TONE } from '@/modules/order-requests/utils/inbox-row-state';
import { STAGE_DOT } from '@/modules/order-requests/utils/lead-steps';
import { requestDisplayName, requestSummary } from '@/modules/order-requests/utils/request-text';

const K = 'orderRequests.inbox.board';
const BOARD_DAYS = [7, 30, 90] as const;
type T = (k: string, p?: Record<string, string | number>) => string;

/**
 * «Murojaatlar → Bosqichlar» (rahbar va menejer; 2026-12-26 dan alohida sahifa,
 * ilgari ro'yxat tablari orasida edi). Murojaatlar holat bo'yicha ustunlarda:
 * qayerda tiqilib qolmoqda. Ustun serverdagi `leadStage` dan (ro'yxatdagi bilan BIR
 * qoida). Kartani sudrab bo'lmaydi va bu ATAYLAB: murojaat bosqichdan bosqichga
 * natija yozilganda o'zi o'tadi, aks holda «Buyurtma ochildi» ustunida buyurtmasiz
 * murojaat paydo bo'lardi. Buyurtmaga aylanish foizi bu yerda YO'Q: u natija, joyi —
 * «Murojaatlar bo'yicha» hisoboti. Telefonda ustunlar emas, bitta tanlangan bosqich.
 */
export function LeadStagesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const phone = useMediaQuery('(max-width: 767px)');
  // Yopilganlar davri (ochiqlari doim hammasi): 7 kun — kundalik ish,
  // 30/90 — oylik natija (2026-11-21, rahbar: «nega faqat 7 kun?»).
  const [days, setDays] = useState<(typeof BOARD_DAYS)[number]>(7);
  const { data, isError, refetch } = useInboxBoard(true, days);
  // «Qanday ishlaydi?» — tugmadan (hammasi) yoki ustundan (o'sha bosqich).
  const [guide, setGuide] = useState<{ focus: BoardColumn | null } | null>(null);
  const [picked, setPicked] = useState<BoardColumn | null>(null);
  if (!data) {
    return (
      <>
        <PageHeader title={t('nav.leadStages')} />
        {isError ? (
          <EmptyState
            title={t('orderRequests.overview.loadError')}
            action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>}
          />
        ) : (
          <LoadingState />
        )}
      </>
    );
  }
  const count = (k: BoardColumn) => data.columns.find((c) => c.key === k)?.count ?? 0;
  const open = count('new') + count('ai') + count('working') + count('later');
  // «AI gaplashyapti» — AI ishlamaydigan korxonada bo'sh ustun chizilmaydi.
  const columns = data.columns.filter((c) => c.key !== 'ai' || c.count > 0);
  const title = open
    ? count('new')
      ? t(`${K}.title.new`, { count: open, fresh: count('new') })
      : t(`${K}.title.open`, { count: open })
    : t(`${K}.title.none`);
  const openLead = (r: BoardItem) =>
    navigate(`/order-requests?scope=all${r.status === 'pending' ? '' : '&view=closed'}&id=${r.id}`);
  const cards = (col: (typeof columns)[number]) => (
    <>
      {col.items.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t(`${K}.empty`)}</p>
      ) : (
        col.items.map((r) => (
          <BoardCard key={r.id} r={r} onOpen={() => openLead(r)} />
        ))
      )}
      {col.count > col.items.length ? (
        <p className="px-1 text-center text-xs text-muted-foreground">
          {t(`${K}.more`, { count: col.count - col.items.length })}
        </p>
      ) : null}
    </>
  );
  const shown = columns.find((c) => c.key === picked) ?? columns.find((c) => c.count > 0) ?? columns[0]!;
  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={t(`${K}.hint`)}
        action={
            <Tabs value={String(days)} onValueChange={(v) => setDays(Number(v) as (typeof BOARD_DAYS)[number])}>
              <div className={segmentTabsShell}>
                <TabsList aria-label={t(`${K}.periodLabel`)} className={segmentTabsList}>
                  {BOARD_DAYS.map((d) => (
                    <TabsTrigger key={d} value={String(d)} className={segmentTabsTrigger}>
                      {t(`${K}.period`, { days: d })}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
            </Tabs>
        }
        help={(compact) => (
          <Button
            variant={compact ? 'ghost' : 'outline'}
            size={compact ? 'icon' : 'default'}
            aria-label={t('orderRequests.inbox.guide.button')}
            onClick={() => setGuide({ focus: null })}
          >
            <CircleHelp className="size-4" />
            {compact ? null : t('orderRequests.inbox.guide.button')}
          </Button>
        )}
      />
      {phone ? (
        <div className="space-y-3">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {columns.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={c.key === shown.key}
                onClick={() => setPicked(c.key)}
                className={cn(
                  'flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium',
                  c.key === shown.key ? 'border-foreground bg-foreground text-background' : 'border-border bg-card',
                )}
              >
                <span className={cn('size-2 rounded-full', STAGE_DOT[c.key])} aria-hidden />
                {t(`${K}.col.${c.key}`)}
                <span className="tabular-nums opacity-70">{c.count}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-2">{cards(shown)}</div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div
            className="grid h-[calc(100dvh-14rem)] min-h-[24rem] min-w-[56rem] gap-2"
            style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
          >
            {columns.map((col) => (
              <section key={col.key} className="flex min-h-0 min-w-0 flex-col rounded-xl bg-muted/70 dark:bg-muted/40">
                {/* Bosqich nomi to'liq: ikki qatorga tushsa ham hamma ustun boshi bir balandlikda. */}
                <h2 className="flex min-h-13 items-center gap-1.5 py-2 pl-3 pr-2 text-xs font-semibold leading-tight">
                  <span className={cn('size-2 shrink-0 rounded-full', STAGE_DOT[col.key])} />
                  <span className="min-w-0 flex-1 break-words">{t(`${K}.col.${col.key}`)}</span>
                  <HintTooltip label={t('orderRequests.inbox.guide.columnHint')}>
                    <button
                      type="button"
                      aria-label={t('orderRequests.inbox.guide.columnHint')}
                      onClick={() => setGuide({ focus: col.key })}
                      className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    >
                      <Info className="size-3.5" />
                    </button>
                  </HintTooltip>
                  <span className="rounded-full bg-background px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground shadow-sm">
                    {col.count}
                  </span>
                </h2>
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">{cards(col)}</div>
              </section>
            ))}
          </div>
        </div>
      )}
      <BoardGuideDialog open={!!guide} focus={guide?.focus ?? null} days={data.days} onClose={() => setGuide(null)} />
    </div>
  );
}

function BoardCard({ r, onOpen }: { r: BoardItem; onOpen: () => void }) {
  const { t } = useTranslation();
  const { name: reasonName } = useDeclineReasons();
  const now = useNow();
  const { formatDate, locale } = useFormatDate();
  const name = requestDisplayName(r, t);
  const when = (iso: string) =>
    new Date(iso).toDateString() === new Date(now).toDateString()
      ? formatTimeOfDay(iso, locale)
      : formatDate(iso);
  const meta = cardMeta(r, now, t, when, reasonName);
  const owner = r.owner?.fullName ?? null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="grid min-w-0 grid-cols-1 gap-2 rounded-lg border border-border bg-card p-2.5 text-left shadow-sm transition hover:-translate-y-px hover:border-border hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <span className="flex min-w-0 items-start gap-2.5">
        <LeadAvatar
          name={name}
          src={r.instagram?.profilePic ?? null}
          source={r.source}
          size="sm"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold leading-tight">{name}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {requestSummary(r, t)}
          </span>
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-2 border-t border-border/50 pt-2 text-[11px] text-muted-foreground">
        {meta ? (
          <span
            className={cn(
              'inline-flex min-w-0 items-center gap-1',
              meta.tone,
              meta.strong && 'font-semibold text-foreground',
            )}
          >
            {meta.icon ? <Clock3 className="size-3 shrink-0" /> : null}
            <span className="truncate">{meta.text}</span>
          </span>
        ) : null}
        {r.status === 'pending' ? (
          owner ? (
            <span title={owner} className="ml-auto shrink-0">
              <UserAvatar
                avatarUrl={r.owner?.avatarUrl}
                fullName={owner}
                className="size-5"
                fallbackClassName="bg-primary/10 text-[10px] font-semibold text-primary"
              />
            </span>
          ) : (
            <span
              title={t('orderRequests.inbox.unassigned')}
              className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-[10px] font-semibold text-muted-foreground"
            >
              ?
            </span>
          )
        ) : null}
      </span>
    </button>
  );
}

/** Kartaning pastki qatori: ustunga qarab eng kerakli bitta fakt. */
function cardMeta(
  r: BoardItem,
  now: number,
  t: T,
  when: (iso: string) => string,
  reasonName: (code: string) => string,
): { text: string; tone?: string; strong?: boolean; icon?: boolean } | null {
  if (r.status === 'converted') {
    return r.order?.orderNumber != null
      ? { text: `№\u00a0${r.order.orderNumber}`, strong: true }
      : { text: t('orderRequests.closed.converted') };
  }
  if (r.status === 'not_order') return { text: t('orderRequests.notOrder.title') };
  if (r.status === 'declined') {
    return {
      text: r.declineReason
        ? reasonName(r.declineReason)
        : t('orderRequests.closed.declined'),
    };
  }
  if (r.status === 'fake') return { text: t('orderRequests.closed.fake') };
  if (r.status === 'unreachable')
    return {
      text:
        r.declineReason === 'silent'
          ? t('orderRequests.declineReasons.silent')
          : t('orderRequests.closed.unreachable', { count: r.attempts }),
    };
  if (r.status === 'cancelled') {
    return {
      text: r.declineReason
        ? `${t('orderRequests.closed.cancelled')} — ${reasonName(r.declineReason)}`
        : t('orderRequests.closed.cancelled'),
    };
  }
  // Kim kutib qolgani kartaning o'zida: ustun nomi buni aytmaydi («Ishlanmoqda» dagi
  // mijoz ham javob kutayotgan bo'lishi mumkin).
  if (r.waitingSince) {
    const minutes = Math.max(1, Math.round((now - Date.parse(r.waitingSince)) / 60_000));
    return {
      text: t(`${K}.waits`, { time: formatDurationMinutes(roughMinutes(minutes), t) }),
      tone: WAIT_TONE[waitTone(r, now)],
      icon: true,
    };
  }
  if (r.callbackAt) {
    return {
      text: t('orderRequests.inbox.dueAt', { time: when(r.callbackAt) }),
      tone: new Date(r.callbackAt).getTime() <= now ? WAIT_TONE.late : undefined,
      icon: true,
    };
  }
  return { text: when(r.createdAt), icon: true };
}
