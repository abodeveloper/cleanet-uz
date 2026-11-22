import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquareWarning, Phone, Star } from 'lucide-react';
import {
  COMPLAINT_RESOLUTIONS,
  useAssignComplaint,
  useComplaintByOrder,
  useQualityComplaint,
  useQualityComplaints,
  useReopenComplaint,
  useResolveComplaint,
  type ComplaintResolution,
  type QualityComplaint,
} from '@/modules/quality-complaints';
import { useOrderRequestAssignees } from '@/modules/order-requests';
import { RatingReasonPicker } from './RatingReasonPicker';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EmptyState, InfoCallout } from '@/components/common';
import { itemNameFromService } from '@/modules/item-labels/item-name';
import { formatPhoneOrDash, toTelHref } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation, useFormatDate } from '@/i18n';

const K = 'qualityComplaints';
const DAY_MS = 24 * 3_600_000;

/** «2 soat», «26 soat», «3 kun» — shikoyat qancha vaqtdan beri ochiq. */
function sinceText(iso: string, t: (k: string, p?: Record<string, string | number>) => string) {
  const h = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000));
  if (h < 1) return t(`${K}.since.now`);
  if (h < 48) return t(`${K}.since.hours`, { count: h });
  return t(`${K}.since.days`, { count: Math.floor(h / 24) });
}

/**
 * «Sifat nazorati → Shikoyatlar» — chapda ro'yxat (ochiq / hal bo'lgan),
 * o'ngda tanlangan shikoyat: kim ishlagan, tarix va yechim (2026-11-21).
 */
export function ComplaintsPanel() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') === 'resolved' ? 'resolved' : 'open';
  const { data: list, isLoading } = useQualityComplaints(status);
  const byOrder = useComplaintByOrder(params.get('order'));
  const selected = params.get('id') ?? byOrder.data?.id ?? null;
  // Sahifa ochilgan payt — «24 soatdan oshgan» hukmi render paytida soat so'ramasin.
  const [now] = useState(() => Date.now());

  // Bildirishnomadan `?order=` bilan kelinsa — id ga almashtiriladi.
  useEffect(() => {
    if (byOrder.data?.id && !params.get('id')) {
      const p = new URLSearchParams(params);
      p.delete('order');
      p.set('id', byOrder.data.id);
      setParams(p, { replace: true });
    }
  }, [byOrder.data, params, setParams]);

  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true });
  };
  const open = list?.filter((c) => c.status === 'open') ?? [];
  const unowned = open.filter((c) => !c.owner).length;
  const stale = open.filter((c) => now - new Date(c.createdAt).getTime() > DAY_MS).length;

  return (
    <div className="space-y-4">
      {status === 'open' ? (
        <p className="text-sm text-foreground/80">
          {list
            ? open.length === 0
              ? t(`${K}.verdictNone`)
              : [
                  t(`${K}.verdictOpen`, { count: open.length }),
                  unowned ? t(`${K}.verdictUnowned`, { count: unowned }) : null,
                  stale ? t(`${K}.verdictStale`, { count: stale }) : null,
                ]
                  .filter(Boolean)
                  .join(' ')
            : ' '}
        </p>
      ) : null}
      <Card className="flex min-h-[32rem] overflow-hidden p-0">
        <section className="flex w-full flex-col border-r border-border/60 md:w-[22rem] md:shrink-0">
          <div className="flex gap-1.5 border-b border-border/60 p-3">
            {(['open', 'resolved'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => set({ status: s === 'open' ? null : s, id: null })}
                className={cn(
                  'h-8 rounded-full border px-3 text-sm transition-colors',
                  status === s
                    ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                    : 'border-border/70 text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`${K}.status.${s}`)}
              </button>
            ))}
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
            {isLoading ? (
              Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="space-y-2 p-4">
                  <Skeleton className="h-3.5 w-2/5" />
                  <Skeleton className="h-3 w-3/4" />
                </li>
              ))
            ) : !list?.length ? (
              <li className="p-6 text-center text-sm text-muted-foreground">
                {/* Rasm o'ng tomonda — yonma-yon ikki bir xil rasm bo'lmasin. */}
                {t(`${K}.empty.${status}`)}
              </li>
            ) : (
              list.map((c) => (
                <ComplaintRow
                  key={c.id}
                  c={c}
                  active={c.id === selected}
                  now={now}
                  onPick={() => set({ id: c.id, order: null })}
                />
              ))
            )}
          </ul>
        </section>
        {selected ? (
          // `key` — boshqa shikoyat tanlansa forma holati yangidan boshlanadi.
          <ComplaintDetail key={selected} id={selected} />
        ) : (
          <div className="hidden flex-1 items-center justify-center bg-muted/20 p-6 md:flex">
            {/* Rasm HOLATGA qarab: shikoyat yo'q — qalqon, bor — «tanlang». */}
            {list && list.length === 0 ? (
              <EmptyState
                bare
                scene="complaintsEmpty"
                title={t(`${K}.empty.${status}`)}
                description={status === 'open' ? t(`${K}.emptyOpenHint`) : undefined}
              />
            ) : (
              <EmptyState
                bare
                scene="pickItem"
                title={t(`${K}.pick`)}
                description={t(`${K}.pickHint`)}
              />
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

function ComplaintRow({
  c,
  active,
  now,
  onPick,
}: {
  c: QualityComplaint;
  active: boolean;
  now: number;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const old = c.status === 'open' && now - new Date(c.createdAt).getTime() > DAY_MS;
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className={cn(
          'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40',
          active && 'bg-primary/5',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'mt-1.5 size-2 shrink-0 rounded-full',
            c.status === 'resolved' ? 'bg-slate-400' : old ? 'bg-red-500' : 'bg-amber-500',
          )}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-medium">
              {c.customer?.fullName ?? t('customers.unknownName')}
              {c.order.orderNumber ? ` · № ${c.order.orderNumber}` : ''}
            </span>
            <span className={cn('shrink-0 text-xs', old ? 'text-red-600' : 'text-muted-foreground')}>
              {c.status === 'open'
                ? sinceText(c.createdAt, t)
                : t(`${K}.resolution.${c.resolution}`)}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">
            {c.reason ? t(`ratingReasons.${c.reason}`) : t(`${K}.noReason`)}
            {c.botComment ? ` · «${c.botComment}»` : ''}
          </span>
          <span className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
            {c.botRating ? (
              <span className="rounded bg-muted px-1.5 py-0.5">
                {t(`${K}.botTag`, { rating: c.botRating })}
              </span>
            ) : null}
            {c.fromCall ? (
              <span className="rounded bg-muted px-1.5 py-0.5">{t(`${K}.callTag`)}</span>
            ) : null}
            {c.fromStaff ? (
              <span className="rounded bg-muted px-1.5 py-0.5">{t(`${K}.staffTag`)}</span>
            ) : null}
            {c.handoverSaidOk ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                {t(`${K}.saidOkTag`)}
              </span>
            ) : null}
            <span className="rounded bg-muted px-1.5 py-0.5">
              {c.owner ? t(`${K}.ownerTag`, { name: c.owner.fullName }) : t(`${K}.noOwner`)}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

function ComplaintDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const userId = useAuthStore((s) => s.user?.id);
  const canAct = role === 'company_admin' || role === 'manager';
  const { data: c } = useQualityComplaint(id);
  const { data: people } = useOrderRequestAssignees(canAct);
  const assign = useAssignComplaint();
  const resolve = useResolveComplaint();
  const reopen = useReopenComplaint();
  const [resolution, setResolution] = useState<ComplaintResolution | null>(null);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [reopening, setReopening] = useState(false);

  if (!c) {
    return (
      <div className="flex-1 space-y-3 p-6">
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }
  const tel = toTelHref(c.customer?.phoneNumber ?? null);
  const needNote = resolution === 'unfounded' && !note.trim();
  const items = c.staff?.items ?? [];
  const drivers = c.staff?.drivers ?? [];
  const problemCount = items.filter((i) => i.problem).length;

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 p-5">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            {c.status === 'open'
              ? t(`${K}.openSince`, { since: sinceText(c.createdAt, t) })
              : t(`${K}.resolvedAt`, { at: c.resolvedAt ? formatDateTime(c.resolvedAt) : '—' })}
          </p>
          <h2 className="mt-0.5 text-lg font-semibold">
            {c.customer?.fullName ?? t('customers.unknownName')}
            {' — '}
            {c.reason ? t(`ratingReasons.${c.reason}`) : t(`${K}.noReason`)}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <Link to={`/orders/${c.order.id}`} className="hover:text-primary hover:underline">
              {t(`${K}.orderLink`, { number: c.order.orderNumber ?? '—' })}
            </Link>
            {c.customer ? (
              <>
                {' · '}
                <Link to={`/customers/${c.customer.id}`} className="hover:text-primary hover:underline">
                  {formatPhoneOrDash(c.customer.phoneNumber)}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tel ? (
            <Button asChild size="sm" variant="outline">
              <a href={tel}>
                <Phone className="size-4" />
                {t(`${K}.call`)}
              </a>
            </Button>
          ) : null}
          {canAct && c.status === 'open' ? (
            <Select
              value={c.owner?.id ?? ''}
              onValueChange={(v) => assign.mutate({ id: c.id, ownerId: v })}
            >
              <SelectTrigger aria-label={t(`${K}.owner`)} className="h-9 w-52">
                <SelectValue placeholder={t(`${K}.take`)} />
              </SelectTrigger>
              <SelectContent>
                {(people ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {t(`${K}.ownerTag`, {
                      name: p.id === userId ? t(`${K}.me`) : p.fullName,
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      </div>

      <div className="space-y-5 p-5">
        {c.handoverSaidOk ? (
          <InfoCallout tone="warning" title={t(`${K}.saidOkTitle`)}>
            {t(`${K}.saidOkText`)}
          </InfoCallout>
        ) : null}

        {/* Kim ishlagan — buyumma-buyum, ulushi bilan (ish haqi bilan bir manba). */}
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {t(`${K}.itemsTitle`)}
            {items.length
              ? ` · ${
                  problemCount
                    ? t(`${K}.itemsProblem`, { count: problemCount, total: items.length })
                    : t(`${K}.itemsWhole`, { total: items.length })
                }`
              : ''}
          </p>
          {items.length ? (
            <div className="grid gap-2">
              {items.map((it) => (
                <ComplaintItemCard key={it.id} item={it} highlight={it.problem} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t(`${K}.staffNone`)}</p>
          )}
          {drivers.length ? (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {drivers.map((d) => (
                <div key={`${d.role}-${d.id}`} className="rounded-lg bg-muted/60 px-3 py-2">
                  <p className="text-xs text-muted-foreground">{t(`${K}.staffRole.${d.role}`)}</p>
                  <p className="truncate text-sm font-medium">{d.name}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t(`${K}.historyTitle`)}</p>
          <ol className="space-y-2.5">
            {c.log.map((e, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  {e.kind === 'bot' ? (
                    <Star className="size-3.5" />
                  ) : e.kind === 'call' ? (
                    <Phone className="size-3.5" />
                  ) : (
                    <MessageSquareWarning className="size-3.5" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="text-xs text-muted-foreground">{formatDateTime(e.at)}</span>
                  <span className="block">
                    {t(e.kind === 'call' && e.rating ? `${K}.log.callRated` : `${K}.log.${e.kind}`, {
                      name: e.byName ?? '—',
                      rating: e.rating ?? '',
                      text: e.text ?? '',
                    })}
                  </span>
                  {e.text && (e.kind === 'bot' || e.kind === 'call' || e.kind === 'handover' || e.kind === 'manual' || e.kind === 'resolved' || e.kind === 'reopened') ? (
                    <span className="block text-muted-foreground">«{e.text}»</span>
                  ) : null}
                </span>
              </li>
            ))}
            {c.botComment && !c.log.some((e) => e.kind === 'bot' && e.text) ? (
              <li className="pl-9 text-sm text-muted-foreground">«{c.botComment}»</li>
            ) : null}
          </ol>
        </div>

        {c.status === 'resolved' ? (
          <div className="rounded-lg border border-border/70 p-4">
            <p className="text-sm font-medium">
              {t(`${K}.resolvedWith`, { resolution: t(`${K}.resolution.${c.resolution}`) })}
            </p>
            {c.resolutionNote ? (
              <p className="mt-1 text-sm text-muted-foreground">«{c.resolutionNote}»</p>
            ) : null}
            {canAct && reopening ? (
              <div className="mt-3 space-y-2">
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t(`${K}.reopenAsk`)}
                  rows={2}
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={!note.trim() || reopen.isPending}
                    onClick={() =>
                      reopen.mutate(
                        { id: c.id, note: note.trim() },
                        { onSuccess: () => setReopening(false) },
                      )
                    }
                  >
                    {t(`${K}.reopen`)}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setReopening(false)}>
                    {t('common.actions.cancel')}
                  </Button>
                </div>
              </div>
            ) : canAct ? (
              <Button
                className="mt-3"
                size="sm"
                variant="outline"
                onClick={() => {
                  setNote('');
                  setReopening(true);
                }}
              >
                {t(`${K}.reopen`)}
              </Button>
            ) : null}
          </div>
        ) : canAct ? (
          <div className="space-y-3">
            <p className="text-sm font-medium">{t(`${K}.howResolved`)}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {COMPLAINT_RESOLUTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={resolution === r}
                  onClick={() => setResolution(r)}
                  className={cn(
                    'rounded-lg border px-3 py-2.5 text-left transition-colors',
                    resolution === r
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border hover:bg-muted/40',
                  )}
                >
                  <span className="block text-sm font-medium">{t(`${K}.resolution.${r}`)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t(`${K}.resolutionHint.${r}`)}
                  </span>
                </button>
              ))}
            </div>
            {!c.reason ? (
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">{t(`${K}.reasonLabel`)}</span>
                <RatingReasonPicker value={reason} onChange={setReason} />
              </div>
            ) : null}
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t(
                resolution === 'unfounded' ? `${K}.notePlaceholderRequired` : `${K}.notePlaceholder`,
              )}
              rows={3}
            />
            {resolution === 'rewash' ? (
              <p className="text-xs text-muted-foreground">
                {t(`${K}.rewashHint`)}{' '}
                {c.customer ? (
                  <Link
                    to={`/orders/new?customerId=${c.customer.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {t(`${K}.rewashOpen`)}
                  </Link>
                ) : null}
              </p>
            ) : resolution === 'discount' ? (
              <p className="text-xs text-muted-foreground">{t(`${K}.discountHint`)}</p>
            ) : null}
            <Button
              disabled={!resolution || needNote || resolve.isPending}
              onClick={() =>
                resolution &&
                resolve.mutate({
                  id: c.id,
                  resolution,
                  note: note.trim() || undefined,
                  reason: reason || undefined,
                })
              }
            >
              {t(`${K}.close`)}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t(`${K}.readOnly`)}</p>
        )}
      </div>
    </div>
  );
}

const ROLE_ORDER = ['washer', 'on_site_washer', 'packager'];

/** Bitta buyum: kim yuvgan va qadoqlagan, rol ichidagi ulushi bilan. */
function ComplaintItemCard({
  item,
  highlight,
}: {
  item: NonNullable<QualityComplaint['staff']>['items'][number];
  highlight: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2.5',
        highlight
          ? 'border-red-300 bg-red-50/60 dark:border-red-500/40 dark:bg-red-500/10'
          : 'border-border/70',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">
          {itemNameFromService(item.name) ?? t(`${K}.itemFallback`)} · № {item.shortId}
        </span>
        {highlight ? (
          <span className="shrink-0 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300">
            {t(`${K}.itemProblemTag`)}
          </span>
        ) : null}
      </div>
      {item.workers.length ? (
        <ul className="mt-1.5 space-y-0.5 text-sm">
          {[...item.workers]
            .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
            .map((w) => (
            <li key={`${w.role}-${w.id}`} className="flex justify-between gap-2">
              <span className="min-w-0 truncate">
                <span className="text-muted-foreground">{t(`${K}.staffRole.${w.role}`)} — </span>
                {w.name}
              </span>
              {w.share < 100 ? (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {t(`${K}.shareOf`, { share: w.share })}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">{t(`${K}.itemNoWork`)}</p>
      )}
    </div>
  );
}
