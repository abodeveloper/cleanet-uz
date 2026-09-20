import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift, HandCoins, Receipt, Scale, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import { EmptyState, IconActionButton, LoadingState } from '@/components/common';
import { Pagination, DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import type {
  AccountBonusRow,
  MyPenaltyItem,
  MyPenaltiesResponse,
  PocketExpenseRow,
} from '@/modules/payroll';

function PenaltyStatusBadge({ item }: { item: MyPenaltyItem }) {
  const { t } = useTranslation();
  if (item.status === 'open') {
    return (
      <Badge variant="warning" className="whitespace-nowrap">
        {t('myPenalties.statusOpen')}
      </Badge>
    );
  }
  if (item.status === 'settled') {
    return (
      <Badge variant="success" className="whitespace-nowrap">
        {t('myPenalties.statusSettled')}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="whitespace-nowrap">
      {t('myPenalties.statusRecorded')}
    </Badge>
  );
}

function sourceLabel(
  source: MyPenaltyItem['source'],
  t: (k: string) => string,
) {
  if (source === 'manual') return t('myPenalties.sourceManual');
  if (source === 'liability') return t('myPenalties.sourceLiability');
  if (source === 'rewash') return t('myPenalties.sourceRewash');
  if (source === 'discrepancy') return t('penaltyTypes.payment_discrepancy');
  return t('myPenalties.sourceManual');
}

function expenseStatusLabel(
  status: PocketExpenseRow['status'],
  t: (k: string) => string,
) {
  if (status === 'reimbursed') return t('payroll.accounts.expenseStatusReimbursed');
  if (status === 'partial') return t('payroll.accounts.expenseStatusPartial');
  return t('payroll.accounts.expenseStatusOpen');
}

function pageMeta(total: number, page: number, limit: number) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  return {
    total,
    page: safePage,
    limit,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
}

/** Faqat qo‘lda yozilgan jarima — adjustment UUID. */
export function manualAdjustmentId(item: MyPenaltyItem): string | null {
  if (item.source !== 'manual') return null;
  if (item.id.startsWith('manual:')) return item.id.slice('manual:'.length);
  return null;
}

/** Xodim hisobi — jarimalar tabi (paginatsiya bilan). */
export function AccountPenaltiesSection({
  data,
  isLoading,
  canDelete = false,
  onDelete,
}: {
  data: MyPenaltiesResponse | undefined;
  isLoading: boolean;
  canDelete?: boolean;
  onDelete?: (adjustmentId: string, amount: string) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const items = data?.items ?? [];
  const openTotal = Number(data?.summary.openTotal ?? 0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const meta = useMemo(
    () => pageMeta(items.length, page, limit),
    [items.length, page, limit],
  );
  const paged = items.slice(
    (meta.page - 1) * meta.limit,
    meta.page * meta.limit,
  );
  const showActions = canDelete && !!onDelete;

  return (
    <div className="space-y-3">
      {openTotal > 0.009 ? (
        <p className="text-sm font-semibold tabular-nums text-destructive">
          {t('myPenalties.openTotal')}: −{formatMoney(openTotal)}
        </p>
      ) : null}
      {items.length === 0 && !isLoading ? (
        <EmptyState
          icon={Scale}
          title={t('payroll.accounts.penaltiesEmpty')}
          description={t('payroll.accounts.penaltiesEmptyHint')}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="px-6 py-8">
                <LoadingState bare />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('penaltyTypes.label')}</TableHead>
                        <TableHead>{t('common.fields.notes')}</TableHead>
                        <TableHead>{t('myPenalties.colSource')}</TableHead>
                        <TableHead className="text-right">
                          {t('payroll.accounts.amount')}
                        </TableHead>
                        <TableHead>{t('common.fields.status')}</TableHead>
                        <TableHead className="whitespace-nowrap">
                          {t('payroll.accounts.date')}
                        </TableHead>
                        {showActions ? (
                          <TableHead className="w-14 text-right">
                            {t('common.fields.actions')}
                          </TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paged.map((item) => {
                        const adjId = showActions
                          ? manualAdjustmentId(item)
                          : null;
                        return (
                          <TableRow key={item.id}>
                            <TableCell>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <PenaltyTypeBadge type={item.penaltyType} />
                                {item.orderId ? (
                                  <Link
                                    to={`/orders/${item.orderId}`}
                                    className="font-mono text-xs text-primary hover:underline"
                                  >
                                    #{item.orderNumber ?? '—'}
                                  </Link>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell className="max-w-60 text-sm text-muted-foreground">
                              {item.rejectReason || item.note || '—'}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {sourceLabel(item.source, t)}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums text-destructive">
                              −{formatMoney(item.amount)}
                            </TableCell>
                            <TableCell>
                              <PenaltyStatusBadge item={item} />
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                              {formatDateTime(item.createdAt)}
                            </TableCell>
                            {showActions ? (
                              <TableCell className="text-right">
                                {adjId ? (
                                  <IconActionButton
                                    label={t('common.actions.delete')}
                                    onClick={() => onDelete(adjId, item.amount)}
                                  >
                                    <Trash2 className="size-3.5 text-red-500" />
                                  </IconActionButton>
                                ) : (
                                  <span className="text-muted-foreground/40">
                                    —
                                  </span>
                                )}
                              </TableCell>
                            ) : null}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <div className="border-t border-border/60 px-4 py-3">
                  <Pagination
                    meta={meta}
                    onPageChange={setPage}
                    onLimitChange={(next) => {
                      setLimit(next);
                      setPage(1);
                    }}
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Xodim hisobi — mukofotlar tabi (paginatsiya bilan). */
export function AccountBonusesSection({
  bonuses,
  canDelete = false,
  onDelete,
}: {
  bonuses: AccountBonusRow[];
  canDelete?: boolean;
  /** `paidInCash` — o'chirish oynasi to'lov ham o'chishini aytishi uchun. */
  onDelete?: (
    adjustmentId: string,
    amount: string,
    paidInCash: boolean,
  ) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const meta = useMemo(
    () => pageMeta(bonuses.length, page, limit),
    [bonuses.length, page, limit],
  );
  const paged = bonuses.slice(
    (meta.page - 1) * meta.limit,
    meta.page * meta.limit,
  );
  const showActions = canDelete && !!onDelete;

  if (bonuses.length === 0) {
    return (
      <EmptyState
        icon={Gift}
        title={t('payroll.accounts.bonusesEmpty')}
        description={t('payroll.accounts.bonusesEmptyHint')}
      />
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">
                  {t('payroll.accounts.date')}
                </TableHead>
                <TableHead>{t('payroll.accounts.note')}</TableHead>
                <TableHead>{t('common.fields.status')}</TableHead>
                <TableHead className="text-right">
                  {t('payroll.accounts.amount')}
                </TableHead>
                {showActions ? (
                  <TableHead className="w-14 text-right">
                    {t('common.fields.actions')}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(b.recordedAt)}
                  </TableCell>
                  <TableCell className="max-w-60 text-sm text-muted-foreground">
                    {b.note ?? '—'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={b.paidInCash ? 'success' : 'outline'}
                      className="whitespace-nowrap"
                    >
                      {b.paidInCash
                        ? t('payroll.accounts.bonusPaidInCash')
                        : t('payroll.accounts.bonusAccruedOnly')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{formatMoney(b.amount)}
                  </TableCell>
                  {showActions ? (
                    <TableCell className="text-right">
                      <IconActionButton
                        label={t('common.actions.delete')}
                        onClick={() =>
                          onDelete?.(b.id, b.amount, b.paidInCash)
                        }
                      >
                        <Trash2 className="size-3.5 text-red-500" />
                      </IconActionButton>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="border-t border-border/60 px-4 py-3">
          <Pagination
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

/** Xodim hisobi — cho‘ntak chiqimlari tabi (paginatsiya bilan). */
export function AccountPocketExpensesSection({
  expenses,
  categoryLabel,
  onReimburse,
}: {
  expenses: PocketExpenseRow[];
  categoryLabel: (category: string) => string;
  /**
   * Qatordan qoplab berish. Summa — NAVBAT bo'yicha: shu qatorga
   * yetish uchun undan OLDINGI qoplanmaganlar ham kiradi, chunki
   * taqsimot eng eski xarajatdan boshlanadi (`reallocate`). Faqat shu
   * qatorning qoldig'ini berish yolg'on bo'lardi — pul boshqa qatorga
   * tushib, bosilgan qator joyida qolardi.
   */
  onReimburse?: (amountThroughRow: number) => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const meta = useMemo(
    () => pageMeta(expenses.length, page, limit),
    [expenses.length, page, limit],
  );
  const paged = expenses.slice(
    (meta.page - 1) * meta.limit,
    meta.page * meta.limit,
  );

  // Navbat yig'indisi: ro'yxat backendda ham, bu yerda ham eng eskisidan
  // boshlanadi, shuning uchun oddiy yurib chiqish yetarli.
  const dueThroughRow = useMemo(() => {
    const map = new Map<string, number>();
    let running = 0;
    for (const e of expenses) {
      running += Math.max(0, Number(e.remainingDue) || 0);
      map.set(e.id, running);
    }
    return map;
  }, [expenses]);
  const showReimburse = !!onReimburse;

  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title={t('payroll.accounts.expensesEmpty')}
        description={t('payroll.accounts.expensesEmptyHint')}
      />
    );
  }

  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">
                  {t('payroll.accounts.date')}
                </TableHead>
                <TableHead>{t('expenses.fields.category')}</TableHead>
                <TableHead>{t('payroll.accounts.note')}</TableHead>
                <TableHead className="text-right">
                  {t('payroll.accounts.amount')}
                </TableHead>
                <TableHead>{t('common.fields.status')}</TableHead>
                {showReimburse ? (
                  <TableHead className="w-40 text-right">
                    {t('common.fields.actions')}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(e.spentAt)}
                  </TableCell>
                  <TableCell className="font-medium">
                    {categoryLabel(e.category)}
                  </TableCell>
                  <TableCell className="max-w-60 text-sm text-muted-foreground">
                    {e.note ?? '—'}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatMoney(e.amount)}
                    {e.status !== 'reimbursed' &&
                    Number(e.remainingDue) > 0.009 ? (
                      <p className="text-[11px] font-normal text-amber-700 dark:text-amber-400">
                        {t('payroll.accounts.reimbursable')}:{' '}
                        {formatMoney(e.remainingDue)}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        e.status === 'reimbursed'
                          ? 'success'
                          : e.status === 'partial'
                            ? 'warning'
                            : 'outline'
                      }
                      className="whitespace-nowrap"
                    >
                      {expenseStatusLabel(e.status, t)}
                    </Badge>
                  </TableCell>
                  {showReimburse ? (
                    <TableCell className="text-right">
                      {Number(e.remainingDue) > 0.009 ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            onReimburse?.(
                              dueThroughRow.get(e.id) ??
                                Number(e.remainingDue),
                            )
                          }
                        >
                          <HandCoins className="size-3.5" />
                          {t('payroll.accounts.reimburseRow')}
                        </Button>
                      ) : (
                        <span className="text-muted-foreground/40">—</span>
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="border-t border-border/60 px-4 py-3">
          <Pagination
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(next) => {
              setLimit(next);
              setPage(1);
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}
