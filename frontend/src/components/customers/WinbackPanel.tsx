import { useMemo, useState } from 'react';
import { useDeclineReasons } from '@/modules/order-requests/hooks/useDeclineReasons';
import { Link, useNavigate } from 'react-router-dom';
import { PhoneCall, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  useOrderRequestAssignees,
  usePlanCustomerCalls,
  useWinbackList,
  type WinbackItem,
  type WinbackState,
} from '@/modules/order-requests';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/common';
import { cn, formatMoney } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { useAuthStore } from '@/stores/auth-store';
import { useManagerAccess } from '@/lib/use-manager-access';
import { useTranslation, useFormatDate } from '@/i18n';
import { rhythmLabel, spanLabel } from '@/modules/order-requests/utils/winback';

const K = 'customers.winback';

/** Holat filtri — «Rejalashtirilgan» ga boshqa ochiq murojaati borlar ham kiradi. */
type StateFilter = 'all' | 'none' | 'planned' | 'talked' | 'declined';
const FILTERS: StateFilter[] = ['all', 'none', 'planned', 'talked', 'declined'];

const DOT: Record<WinbackState, string> = {
  none: 'bg-slate-400',
  planned: 'bg-amber-500',
  open: 'bg-amber-500',
  talked: 'bg-indigo-500',
  declined: 'bg-red-500',
};

function matches(item: WinbackItem, f: StateFilter) {
  if (f === 'all') return true;
  if (f === 'planned') return item.state === 'planned' || item.state === 'open';
  return item.state === f;
}

/**
 * «Mijozlar → Yo'qotilgan» — QAYTARISH ishi shu yerda (2026-11-21, rahbar
 * bilan kelishilgan): ro'yxat, holat va bir nechtasini birdan
 * rejalashtirish. Qo'ng'iroqning o'zi «Murojaatlar» da; «Natijalar» faqat
 * natijani (qaytdi, tushum) ko'rsatadi.
 */
export function WinbackPanel() {
  const { t } = useTranslation();
  const { name: reasonName } = useDeclineReasons();
  const { formatDate } = useFormatDate();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role);
  const userId = useAuthStore((s) => s.user?.id);
  const supervisor = role === 'company_admin' || role === 'manager';
  // Rejalashtirish — rahbar, operator va huquqi yoqilgan menejer; kassir faqat ko'radi.
  const managerMay = useManagerAccess().customers;
  const canPlan =
    role === 'company_admin' || role === 'operator' || (role === 'manager' && managerMay);
  const { data, isLoading, isError } = useWinbackList();
  const { data: people } = useOrderRequestAssignees(supervisor);
  const plan = usePlanCustomerCalls();
  const [filter, setFilter] = useState<StateFilter>('all');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [owner, setOwner] = useState<string>('');

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (i) =>
        matches(i, filter) &&
        (!needle ||
          i.name.toLowerCase().includes(needle) ||
          (i.phone ?? '').includes(needle.replace(/\D/g, '') || '~')),
    );
  }, [data, filter, q]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pickable = items.filter((i) => i.state === 'none' || i.state === 'declined');
  const allPicked = pickable.length > 0 && pickable.every((i) => picked.has(i.id));

  const submit = async (ids: string[]) => {
    const res = await plan.mutateAsync({
      customerIds: ids,
      ...(supervisor && owner && owner !== userId ? { ownerId: owner } : {}),
    });
    setPicked(new Set());
    toast.success(
      res.created > 0 ? t(`${K}.planned`, { count: res.created }) : t(`${K}.alreadyOpen`),
    );
    if (ids.length === 1 && res.requestIds[0] && (!owner || owner === userId)) {
      navigate(`/order-requests?scope=mine&view=due&id=${res.requestIds[0]}`);
    }
  };

  const counts: Record<StateFilter, number> = {
    all: data?.total ?? 0,
    none: data?.states.none ?? 0,
    planned: data?.states.planned ?? 0,
    talked: data?.states.talked ?? 0,
    declined: data?.states.declined ?? 0,
  };

  return (
    <div className="space-y-4">
      {/* Xulosa — avval so'z bilan. */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-base font-semibold">
            {data
              ? data.total === 0
                ? t(`${K}.verdictNone`)
                : counts.none > 0
                  ? t(`${K}.verdict`, { total: data.total, none: counts.none })
                  : t(`${K}.verdictAllCalled`, { total: data.total })
              : ' '}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(`${K}.rule`)}
            {data && data.returned.count > 0
              ? data.returned.revenue == null
                ? ` ${t(`${K}.returnedCount`, { count: data.returned.count })}`
                : ` ${t(`${K}.returned`, {
                    count: data.returned.count,
                    revenue: formatMoney(data.returned.revenue),
                  })}`
              : ''}
          </p>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="radiogroup"
          aria-label={t(`${K}.filterLabel`)}
          className="flex flex-wrap gap-1.5"
        >
          {FILTERS.map((f) => {
            const active = f === filter;
            return (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFilter(f)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
                  active
                    ? 'border-primary/40 bg-primary/10 font-medium text-primary'
                    : 'border-border/70 bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {f !== 'all' ? (
                  <span aria-hidden className={cn('size-2 rounded-full', DOT[f as WinbackState])} />
                ) : null}
                {t(`${K}.filter.${f}`)}
                <span
                  className={cn(
                    'min-w-[1.5rem] rounded-full px-1.5 text-center text-xs tabular-nums',
                    active ? 'bg-primary/15' : 'bg-muted',
                  )}
                >
                  {data ? counts[f] : ' '}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t(`${K}.search`)}
            className="pl-8"
          />
        </div>
      </div>

      {/* Belgilash paneli — joyi doim band: paydo bo'lganda jadval siljimasin. */}
      {canPlan ? (
        <div
          className={cn(
            'flex min-h-[3.25rem] flex-wrap items-center gap-3 rounded-xl px-4 py-2 text-sm transition-colors',
            picked.size
              ? 'bg-foreground text-background'
              : 'border border-dashed border-border text-muted-foreground',
          )}
        >
          {picked.size ? (
            <>
              <b>{t(`${K}.picked`, { count: picked.size })}</b>
              <span className="opacity-75">{t(`${K}.pickedHint`)}</span>
              <span className="flex-1" />
              {supervisor ? (
                <Select value={owner || userId || ''} onValueChange={setOwner}>
                  <SelectTrigger
                    aria-label={t(`${K}.owner`)}
                    className="h-9 w-56 border-background/30 bg-transparent text-background"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(people ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {t(`${K}.ownerIs`, {
                          name: p.id === userId ? t(`${K}.me`) : p.fullName,
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
              <Button size="sm" disabled={plan.isPending} onClick={() => void submit([...picked])}>
                <PhoneCall className="size-4" />
                {t(`${K}.plan`)}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-background hover:bg-background/10 hover:text-background"
                onClick={() => setPicked(new Set())}
              >
                <X className="size-4" />
                {t('common.actions.cancel')}
              </Button>
            </>
          ) : (
            <span>{t(`${K}.pickHint`)}</span>
          )}
        </div>
      ) : null}

      <Card className="overflow-hidden p-0">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState bare title={t(`${K}.loadError`)} />
        ) : items.length === 0 ? (
          <EmptyState bare title={t(data?.total ? `${K}.emptyFiltered` : `${K}.empty`)} />
        ) : (
          <Table phone="cards" phoneHideEmpty>
            <TableHeader>
              <TableRow>
                {canPlan ? (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label={t(`${K}.pickAll`)}
                      checked={allPicked}
                      disabled={!pickable.length}
                      onCheckedChange={(v) =>
                        setPicked(v ? new Set(pickable.map((i) => i.id)) : new Set())
                      }
                    />
                  </TableHead>
                ) : null}
                <TableHead>{t(`${K}.col.customer`)}</TableHead>
                <TableHead>{t(`${K}.col.rhythm`)}</TableHead>
                <TableHead>{t(`${K}.col.last`)}</TableHead>
                <TableHead className="text-right">{t(`${K}.col.total`)}</TableHead>
                <TableHead>{t(`${K}.col.state`)}</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">{t('common.fields.actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => {
                const canPick = i.state === 'none' || i.state === 'declined';
                return (
                  <TableRow key={i.id} className={cn(picked.has(i.id) && 'bg-primary/5')}>
                    {canPlan ? (
                      <TableCell>
                        <Checkbox
                          aria-label={i.name}
                          checked={picked.has(i.id)}
                          disabled={!canPick}
                          onCheckedChange={() => toggle(i.id)}
                        />
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <Link
                        to={`/customers/${i.id}`}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {i.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {formatPhoneOrDash(i.phone)}
                        {i.address ? `, ${i.address}` : ''}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {rhythmLabel(i.typicalGapDays, t)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {i.lastOrderAt ? formatDate(i.lastOrderAt) : '—'}
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        {t(`${K}.overdue`, {
                          span: spanLabel(i.overdueDays, t),
                        })}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      {t(`${K}.ordersCount`, { count: i.orders })}
                      <p className="text-xs text-muted-foreground">{formatMoney(i.spent)}</p>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2 text-sm">
                        <span
                          aria-hidden
                          className={cn('size-2 shrink-0 rounded-full', DOT[i.state])}
                        />
                        <span>
                          {t(`${K}.state.${i.state}`)}
                          {i.request?.ownerName && i.state !== 'none' ? (
                            <span className="text-muted-foreground">
                              {', '}
                              {i.request.ownerName}
                            </span>
                          ) : null}
                          {i.state === 'declined' && i.request?.declineReason ? (
                            <span className="block text-xs text-muted-foreground">
                              {reasonName(i.request.declineReason)}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {i.request && i.state !== 'declined' ? (
                        <Button asChild size="sm" variant="ghost">
                          <Link to={`/order-requests?scope=all&id=${i.request.id}`}>
                            {t(`${K}.openRequest`)}
                          </Link>
                        </Button>
                      ) : !canPlan ? null : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={plan.isPending}
                          onClick={() => void submit([i.id])}
                        >
                          <PhoneCall className="size-4" />
                          {t(`${K}.planOne`)}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
