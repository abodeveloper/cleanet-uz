import { useState } from 'react';
import { CircleHelp, Clock3, Columns3, Info } from 'lucide-react';
import { BoardGuideDialog } from '@/components/order-requests/BoardGuideDialog';
import { HintTooltip } from '@/components/common';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Button } from '@/components/ui/button';
import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  useInboxBoard,
  type BoardColumn,
  type OrderRequest,
} from '@/modules/order-requests';
import { STAGE_DOT } from '@/modules/order-requests/utils/lead-steps';
import {
  requestDisplayName,
  requestSummary,
} from '@/modules/order-requests/utils/request-text';

const K = 'orderRequests.inbox.board';
const BOARD_DAYS = [7, 30, 90] as const;
type BoardDays = (typeof BOARD_DAYS)[number];
type T = (k: string, p?: Record<string, string | number>) => string;

/**
 * «Bosqichlar» (rahbar va menejer, 2026-11-21) — murojaatlar holat bo'yicha
 * ustunlarda: qayerda tiqilib qolmoqda. Ustun serverdagi `leadStage` dan
 * (ro'yxatdagi bilan BIR qoida). Kartani sudrab bo'lmaydi va bu ATAYLAB:
 * murojaat bosqichdan bosqichga natija yozilganda o'zi o'tadi, aks holda
 * «Buyurtma ochildi» ustunida buyurtmasiz murojaat paydo bo'lardi.
 * Tepada xulosa jumlasi va ochiq murojaatlar taqsimoti (bitta chiziq);
 * rang faqat bosqich NUQTASIDA — kartalar oq.
 */
export function InboxBoardView({
  onOpen,
}: {
  /** `closed` — yopilgan murojaat «Yopilgan» ro'yxatida ochiladi. */
  onOpen: (id: string, closed: boolean) => void;
}) {
  const { t } = useTranslation();
  // Yopilganlar davri (ochiqlari doim hammasi): 7 kun — kundalik ish,
  // 30/90 — oylik natija (2026-11-21, rahbar: «nega faqat 7 kun?»).
  const [days, setDays] = useState<BoardDays>(7);
  const { data, isLoading } = useInboxBoard(true, days);
  // «Qanday ishlaydi?» — tugmadan (hammasi) yoki ustundan (o'sha bosqich).
  const [guide, setGuide] = useState<{ focus: BoardColumn | null } | null>(null);
  if (isLoading || !data) {
    return <div className="flex-1 p-6 text-sm text-muted-foreground">…</div>;
  }
  const count = (k: string) => data.columns.find((c) => c.key === k)?.count ?? 0;
  const openKeys = ['new', 'ai', 'working', 'later'];
  const openTotal = openKeys.reduce((n, k) => n + count(k), 0);
  // «AI gaplashyapti» — AI ishlamaydigan korxonada bo'sh ustun chizilmaydi.
  const columns = data.columns.filter((c) => c.key !== 'ai' || c.count > 0);
  // Xulosa — nol qism aytilmaydi.
  const parts = [
    count('new') ? t(`${K}.verdict.new`, { count: count('new') }) : null,
    count('later') ? t(`${K}.verdict.later`, { count: count('later') }) : null,
  ].filter(Boolean);
  const head = openTotal
    ? t(`${K}.verdict.open`, { count: openTotal })
    : t(`${K}.verdict.none`);
  const verdict = `${head}${parts.length ? `: ${parts.join(', ')}` : ''}.${
    count('converted')
      ? ` ${t(`${K}.verdict.converted`, { count: count('converted'), days: data.days })}`
      : ''
  }`;
  const closedTotal = count('converted') + count('lost');
  const rate = closedTotal ? Math.round((count('converted') / closedTotal) * 100) : null;

  return (
    // `min-w-0`: usiz keng ustunlar butun kartani cho'zib, o'ng chetdagi tugmalar kesilardi.
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-3 border-b border-border/60 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Columns3 className="size-4" />
          </span>
          <div className="min-w-0 space-y-2">
            <p className="font-semibold leading-snug">{verdict}</p>
            {openTotal ? (
              <div className="flex max-w-md flex-col gap-1.5">
                <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-muted">
                  {openKeys.map((k) =>
                    count(k) ? (
                      <span
                        key={k}
                        className={cn('h-full first:rounded-l-full last:rounded-r-full', STAGE_DOT[k])}
                        style={{ width: `${(count(k) / openTotal) * 100}%` }}
                      />
                    ) : null,
                  )}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                  {openKeys.map((k) =>
                    count(k) ? (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span className={cn('size-1.5 rounded-full', STAGE_DOT[k])} />
                        {t(`${K}.col.${k}`)}: {count(k)}
                      </span>
                    ) : null,
                  )}
                </div>
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">{t(`${K}.hint`, { days: data.days })}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 lg:flex-col lg:items-end">
          {rate != null ? (
            <div className="flex items-baseline gap-2 rounded-xl border border-border/70 bg-background px-4 py-2.5 lg:flex-col lg:items-end lg:gap-0">
              <span className="text-2xl font-semibold tabular-nums">{rate}%</span>
              <span className="text-xs text-muted-foreground">
                {t(`${K}.rate`, { days: data.days })}
              </span>
            </div>
          ) : null}
          <div
            role="radiogroup"
            aria-label={t(`${K}.periodLabel`)}
            className="inline-flex rounded-lg border border-border/70 bg-background p-0.5"
          >
            {BOARD_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={days === d}
                onClick={() => setDays(d)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors',
                  days === d
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`${K}.period`, { days: d })}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => setGuide({ focus: null })}>
            <CircleHelp className="size-4" />
            {t('orderRequests.inbox.guide.button')}
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-muted/20 p-3">
        <div
          className="grid h-full min-w-[56rem] gap-2"
          style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
        >
          {columns.map((col) => (
            <section
              key={col.key}
              className="flex min-h-0 min-w-0 flex-col rounded-xl bg-muted/70 dark:bg-muted/40"
            >
              {/* Bosqich nomi to'liq: ikki qatorga tushsa ham hamma ustun boshi bir balandlikda. */}
              <h3 className="flex min-h-13 items-center gap-1.5 py-2 pl-3 pr-2 text-xs font-semibold leading-tight">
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
              </h3>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
                {col.items.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">{t(`${K}.empty`)}</p>
                ) : (
                  col.items.map((r) => (
                    <BoardCard
                      key={r.id}
                      r={r}
                      onOpen={() => onOpen(r.id, r.status !== 'pending')}
                    />
                  ))
                )}
                {col.count > col.items.length ? (
                  <p className="px-1 text-center text-xs text-muted-foreground">
                    {t(`${K}.more`, { count: col.count - col.items.length })}
                  </p>
                ) : null}
              </div>
            </section>
          ))}
        </div>
      </div>
      <BoardGuideDialog
        open={!!guide}
        focus={guide?.focus ?? null}
        days={data.days}
        onClose={() => setGuide(null)}
      />
    </div>
  );
}

function BoardCard({ r, onOpen }: { r: OrderRequest; onOpen: () => void }) {
  const { t } = useTranslation();
  const now = useNow();
  const { formatDate, locale } = useFormatDate();
  const name = requestDisplayName(r, t);
  const when = (iso: string) =>
    new Date(iso).toDateString() === new Date(now).toDateString()
      ? formatTimeOfDay(iso, locale)
      : formatDate(iso);
  const meta = cardMeta(r, now, t, when);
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
              meta.late && 'font-semibold text-destructive',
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
  r: OrderRequest,
  now: number,
  t: T,
  when: (iso: string) => string,
): { text: string; late?: boolean; strong?: boolean; icon?: boolean } | null {
  if (r.status === 'converted') {
    return r.order?.orderNumber != null
      ? { text: `№\u00a0${r.order.orderNumber}`, strong: true }
      : { text: t('orderRequests.closed.converted') };
  }
  if (r.status === 'not_order') return { text: t('orderRequests.notOrder.title') };
  if (r.status === 'declined') {
    return {
      text: r.declineReason
        ? t(`orderRequests.declineReasons.${r.declineReason}`)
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
        ? `${t('orderRequests.closed.cancelled')} — ${t(`orderRequests.declineReasons.${r.declineReason}`)}`
        : t('orderRequests.closed.cancelled'),
    };
  }
  if (r.callbackAt) {
    return {
      text: t('orderRequests.inbox.dueAt', { time: when(r.callbackAt) }),
      late: new Date(r.callbackAt).getTime() <= now,
      icon: true,
    };
  }
  return { text: when(r.createdAt), icon: true };
}
