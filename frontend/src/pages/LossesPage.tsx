import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Gavel,
  PackageSearch,
  PackageX,
  Scale,
  SearchX,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ConfirmDialog,
  DateRangeFilter,
  EmptyState,
  ListToolbar,
  PageHeader,
  TableIndexCell,
  TableIndexHead,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useLossCases,
  useLossCounts,
  useMarkLossItemFound,
  useResolveLossCase,
  lastHandledAction,
  lastHandledActionKey,
  foundConfirmWarnings,
  type LossCase,
  type LossListSection,
  type LossResolveOutcome,
} from '@/modules/losses';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';

const SECTIONS: readonly LossListSection[] = ['open', 'closed', 'all'];

const RESOLVE_OUTCOMES: readonly LossResolveOutcome[] = [
  'compensated',
  'written_off',
];

function outcomeBadgeVariant(
  outcome: string | null | undefined,
): 'success' | 'info' | 'muted' | 'outline' {
  switch (outcome) {
    case 'found':
      return 'success';
    case 'compensated':
      return 'info';
    case 'entry_error':
      return 'outline';
    default:
      return 'muted';
  }
}

/** Yopilgan ish — natija + pastki izohlar (tur, sana, xulosa). */
function ClosedResultCell({
  row,
  formatDateTime,
  t,
}: {
  row: LossCase;
  formatDateTime: (value: string) => string;
  t: (key: string, params?: Record<string, string>) => string;
}) {
  return (
    <div className="min-w-[13rem] space-y-1.5">
      {row.outcome ? (
        <Badge variant={outcomeBadgeVariant(row.outcome)}>
          {t(`losses.outcome.${row.outcome}`)}
        </Badge>
      ) : (
        <Badge variant="muted">{t('losses.status.resolved')}</Badge>
      )}

      <p className="text-xs leading-snug text-muted-foreground">
        <span className="text-muted-foreground/80">{t('losses.meta.kind')}: </span>
        <span className="font-medium text-foreground">
          {t(`losses.kind.${row.kind}`)}
        </span>
      </p>
      {row.closedAt ? (
        <p className="text-xs leading-snug tabular-nums text-muted-foreground">
          <span className="text-muted-foreground/80">
            {t('losses.meta.closed')}:{' '}
          </span>
          {formatDateTime(row.closedAt)}
          {row.closedByName ? ` · ${row.closedByName}` : null}
        </p>
      ) : null}
      {row.conclusion ? (
        <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">
          <span className="font-medium text-foreground/80">
            {t('losses.detail.conclusion')}:{' '}
          </span>
          {row.conclusion}
        </p>
      ) : null}
    </div>
  );
}

/** Ochiq ishdagi «qayerda va qachon» — ixcham timeline. */
function OpenTraceCell({
  row,
  handledLabel,
  formatDateTime,
  t,
}: {
  row: LossCase;
  handledLabel: (status: string | null) => string;
  formatDateTime: (value: string) => string;
  t: (key: string, params?: Record<string, string>) => string;
}) {
  return (
    <div className="min-w-[12rem] space-y-2.5">
      <Badge variant="outline">{t(`losses.kind.${row.kind}`)}</Badge>
      <ol className="space-y-0">
        <li className="flex gap-2.5">
          <div className="flex w-2.5 shrink-0 flex-col items-center">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary ring-[2px] ring-primary/20" />
            <span className="mt-1 w-px flex-1 bg-border" />
          </div>
          <div className="min-w-0 pb-2.5">
            <p className="text-xs font-medium leading-snug text-foreground">
              {row.lastSeenAt
                ? handledLabel(row.lastSeenStatus)
                : t('losses.trace.action.unknown')}
            </p>
            {row.lastSeenAt ? (
              <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                {formatDateTime(row.lastSeenAt)}
              </p>
            ) : null}
          </div>
        </li>
        <li className="flex gap-2.5">
          <div className="flex w-2.5 shrink-0 flex-col items-center">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-destructive ring-[2px] ring-destructive/20" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium leading-snug text-foreground">
              {t(`losses.trace.markedByKind.${row.kind}`)}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
              {formatDateTime(row.openedAt)}
            </p>
          </div>
        </li>
      </ol>
    </div>
  );
}

/** Sof zarar — asosiy summa + bitta tiniq hisob qatori. */
function NetLossCell({
  closed,
  net,
  compensated,
  penalty,
  outcome,
  t,
}: {
  closed: boolean;
  net: number;
  compensated: number;
  penalty: number;
  outcome: string | null;
  t: (key: string, params?: Record<string, string>) => string;
}) {
  const noFinancialLoss =
    closed &&
    (outcome === 'found' ||
      outcome === 'entry_error' ||
      (Math.abs(net) < 0.01 && compensated < 0.01 && penalty < 0.01));
  const hasComp = compensated > 0.01;
  const hasPenalty = penalty > 0.01;
  const hasMoney = hasComp || hasPenalty;

  if (noFinancialLoss || (!hasMoney && closed)) {
    return (
      <span className="inline-flex items-center justify-end gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
        {t('losses.netLossNone')}
      </span>
    );
  }

  if (!hasMoney) {
    return (
      <span className="text-sm text-muted-foreground">
        {t('losses.netLossPending')}
      </span>
    );
  }

  const settled = Math.abs(net) < 0.01;
  const breakdown =
    hasComp && hasPenalty
      ? t('losses.netLossHint', {
          compensated: formatMoney(compensated),
          penalty: formatMoney(penalty),
        })
      : hasComp
        ? `${t('losses.meta.compensation')} ${formatMoney(compensated)}`
        : `${t('losses.meta.penalty')} ${formatMoney(penalty)}`;

  return (
    <div className="text-right">
      <p
        className={cn(
          'text-base font-semibold tabular-nums tracking-tight',
          settled ? 'text-muted-foreground' : 'text-destructive',
        )}
      >
        {formatMoney(net)}
      </p>
      <p className="mt-0.5 max-w-[14rem] text-[11px] leading-snug text-muted-foreground tabular-nums">
        {breakdown}
      </p>
    </div>
  );
}

/**
 * YO'QOTISHLAR — navbat.
 *
 * Tafsilot, tovon va jarima ALOHIDA sahifada (`/losses/:id`). Modalga
 * tiqish chalkash qilib qo'yardi; buyum detail esa boshqa savolga
 * javob beradi (o'lchov, jamoa, tarix).
 *
 * «Nima bo'ldi» — `losses.kind` (ish turi). Buyumdagi `TerminalItemBadge`
 * bu yerda CHIZILMAYDI: u bilan kind bir xil matnni ikki marta chiqarardi
 * va jadval xunuk bo'lib qolardi. Ochiq ishda tur «Qayerda va qachon»
 * ustunida; yopilgan ishda esa ustun «Natija» — outcome + yopilgan sana.
 */
export function LossesPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus } = useLabels();

  const [section, setSection] = useUrlTabs<LossListSection>(
    'section',
    SECTIONS,
    'open',
  );
  const { search, setSearch, filters, setFilters, params, hasActiveFilters, clearAll } =
    useListFilters({ period: '', dateFrom: '', dateTo: '' });

  const stageLabel = (status: string | null) =>
    status
      ? ((orderStatus as Record<string, string>)[status] ?? status)
      : null;

  const handledLabel = (status: string | null) => {
    const action = lastHandledAction(status);
    if (action === 'fallback') {
      return t(lastHandledActionKey(status), {
        stage: stageLabel(status) ?? status ?? '',
      });
    }
    return t(lastHandledActionKey(status));
  };

  const counts = useLossCounts();
  const list = useLossCases({ section, ...params });
  const resolve = useResolveLossCase();
  const markFound = useMarkLossItemFound();

  const [resolving, setResolving] = useState<LossCase | null>(null);
  const [finding, setFinding] = useState<LossCase | null>(null);
  const [outcome, setOutcome] = useState<LossResolveOutcome>('compensated');
  const [conclusion, setConclusion] = useState('');

  const rows = list.data?.items ?? [];

  const submitResolve = async () => {
    if (!resolving || conclusion.trim().length < 3) return;
    await resolve.mutateAsync({
      id: resolving.id,
      data: { outcome, conclusion: conclusion.trim() },
    });
    setResolving(null);
    setConclusion('');
    toast.success(t('losses.toast.resolved'));
  };

  const submitFound = async () => {
    if (!finding) return;
    await markFound.mutateAsync(finding.itemId);
    setFinding(null);
    toast.success(t('toast.orders.itemFound'));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('losses.title')}
        description={t('losses.subtitle')}
        icon={PackageX}
      />

      <Tabs
        value={section}
        onValueChange={(value) => setSection(value as LossListSection)}
      >
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="open" className={segmentTabsTrigger}>
              <PackageSearch className="size-4 shrink-0 opacity-70" />
              {t('losses.sections.open')}
              {counts.data?.open ? (
                <span className={segmentTabsCountBadge}>
                  {counts.data.open}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="closed" className={segmentTabsTrigger}>
              <CheckCircle2 className="size-4 shrink-0 opacity-70" />
              {t('losses.sections.closed')}
              {counts.data?.closed ? (
                <span className={segmentTabsCountBadge}>
                  {counts.data.closed}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="all" className={segmentTabsTrigger}>
              <Scale className="size-4 shrink-0 opacity-70" />
              {t('losses.sections.all')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {section === 'open' && counts.data?.overdue ? (
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="danger" className="gap-1">
            <Gavel className="size-3" aria-hidden />
            {t('losses.counts.overdue', { count: counts.data.overdue })}
          </Badge>
        </div>
      ) : null}

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('losses.searchPlaceholder')}
        dateFilter={
          <DateRangeFilter
            value={{
              period: filters.period,
              dateFrom: filters.dateFrom,
              dateTo: filters.dateTo,
            }}
            onChange={setFilters}
          />
        }
      />

      {list.isLoading && rows.length === 0 ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : rows.length === 0 ? (
        hasActiveFilters || search ? (
          <EmptyState
            icon={SearchX}
            title={t('common.emptyFiltered.title')}
            description={t('common.emptyFiltered.description')}
            action={
              <Button variant="outline" onClick={clearAll}>
                {t('common.filters.clear')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={PackageSearch}
            title={t(`losses.empty.${section}.title`)}
            description={t(`losses.empty.${section}.description`)}
          />
        )
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableIndexHead />
                    <TableHead>{t('losses.columns.item')}</TableHead>
                    <TableHead>{t('losses.columns.order')}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {t('losses.columns.customer')}
                    </TableHead>
                    <TableHead className="min-w-48 whitespace-nowrap">
                      {section === 'closed'
                        ? t('losses.columns.result')
                        : section === 'open'
                          ? t('losses.columns.trace')
                          : t('losses.columns.caseInfo')}
                    </TableHead>
                    <TableHead className="text-right whitespace-nowrap">
                      {t('losses.columns.netLoss')}
                    </TableHead>
                    <TableHead className="sticky right-0 z-10 w-0 bg-muted/40 text-right whitespace-nowrap backdrop-blur-sm dark:bg-muted/20">
                      {t('common.fields.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => {
                    const closed = row.status === 'resolved';
                    const compensated = Number(row.compensatedAmount);
                    const penalty = Number(row.penaltyAmount);
                    const net = Number(row.netLoss);

                    return (
                      <TableRow key={row.id}>
                        <TableIndexCell index={index} rowOffset={0} />
                        <TableCell>
                          <Link
                            to={`/losses/${row.id}`}
                            className="font-medium tabular-nums text-primary hover:underline"
                          >
                            {row.shortId}
                          </Link>
                          {row.serviceName ? (
                            <p className="text-xs text-muted-foreground">
                              {row.serviceName}
                            </p>
                          ) : null}
                          {row.overdue && !closed ? (
                            <p className="mt-0.5 text-[11px] font-medium text-destructive">
                              {t('losses.overdue')}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/orders/${row.orderId}`}
                            className="font-medium tabular-nums text-primary hover:underline"
                          >
                            #{row.orderNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {row.customerName ?? '—'}
                        </TableCell>
                        <TableCell className="min-w-48 align-top">
                          {closed ? (
                            <ClosedResultCell
                              row={row}
                              formatDateTime={formatDateTime}
                              t={t}
                            />
                          ) : (
                            <OpenTraceCell
                              row={row}
                              handledLabel={handledLabel}
                              formatDateTime={formatDateTime}
                              t={t}
                            />
                          )}
                        </TableCell>
                        <TableCell className="text-right align-top">
                          <NetLossCell
                            closed={closed}
                            net={net}
                            compensated={compensated}
                            penalty={penalty}
                            outcome={row.outcome}
                            t={t}
                          />
                        </TableCell>
                        <TableCell className="sticky right-0 z-10 bg-card text-right whitespace-nowrap dark:bg-card">
                          <div className="inline-flex items-center justify-end gap-1">
                            {!closed && row.itemStatus === 'lost' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={markFound.isPending}
                                onClick={() => setFinding(row)}
                                className="gap-1.5"
                              >
                                <PackageSearch className="size-3.5 shrink-0" />
                                <span className="hidden min-[480px]:inline">
                                  {t('losses.actions.found')}
                                </span>
                              </Button>
                            ) : null}
                            {!closed ? (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setResolving(row);
                                  setOutcome(
                                    Number(row.compensatedAmount) > 0
                                      ? 'compensated'
                                      : 'written_off',
                                  );
                                  setConclusion('');
                                }}
                                className="gap-1.5"
                              >
                                <Gavel className="size-3.5 shrink-0" />
                                <span className="hidden min-[480px]:inline">
                                  {t('losses.actions.resolve')}
                                </span>
                              </Button>
                            ) : null}
                            <Button size="sm" variant="ghost" asChild>
                              <Link to={`/losses/${row.id}`}>
                                {t('losses.actions.detail')}
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={finding !== null}
        onOpenChange={(open) => {
          if (!open) setFinding(null);
        }}
        title={t('losses.foundConfirm.title')}
        description={t('losses.foundConfirm.description', {
          shortId: finding?.shortId ?? '',
          orderNumber: finding?.orderNumber ?? '',
        })}
        confirmLabel={t('losses.actions.found')}
        confirmVariant="default"
        isLoading={markFound.isPending}
        onConfirm={() => void submitFound()}
      >
        {finding
          ? foundConfirmWarnings({
              compensatedAmount: finding.compensatedAmount,
              penaltyAmount: finding.penaltyAmount,
              orderStatus: finding.orderStatus,
            }).map((key) => (
              <p
                key={key}
                className="rounded-lg border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100"
              >
                {t(
                  `losses.foundConfirm.${
                    key === 'money' ? 'moneyWarning' : 'orderReopenWarning'
                  }`,
                )}
              </p>
            ))
          : null}
      </ConfirmDialog>

      <Dialog
        open={resolving !== null}
        onOpenChange={(open) => {
          if (!open) setResolving(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('losses.resolve.title')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="rounded-lg border border-amber-200/70 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
              {t('losses.resolve.moneyHint')}
            </p>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t('losses.resolve.outcomeLabel')}
              </p>
              <div className="grid gap-2">
                {RESOLVE_OUTCOMES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setOutcome(value)}
                    className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                      outcome === value
                        ? 'border-primary bg-primary/5'
                        : 'border-input hover:bg-muted/50'
                    }`}
                  >
                    <span className="font-medium">
                      {t(`losses.outcome.${value}`)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(`losses.resolve.hint.${value}`)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t('losses.resolve.conclusionLabel')}
                <span className="text-destructive"> *</span>
              </label>
              <textarea
                rows={3}
                value={conclusion}
                onChange={(e) => setConclusion(e.target.value)}
                placeholder={t('losses.resolve.conclusionPlaceholder')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolving(null)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              disabled={conclusion.trim().length < 3 || resolve.isPending}
              onClick={() => void submitResolve()}
            >
              {t('losses.resolve.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
