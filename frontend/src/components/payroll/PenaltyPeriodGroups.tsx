import { ChevronDown } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { OrderNumberChip } from '@/components/reports/WorkLineCells';
import { PenaltyReasonCell } from '@/components/payroll/PenaltyReasonCell';
import { RewashReturnSourceCell } from '@/components/reports/RewashReturnSourceCell';
import {
  groupPenaltyLines,
  type PenaltyPeriodGroup,
  type PayrollPenaltyLine,
} from '@/modules/payroll';
import { formatMoney, cn } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';

type Props = {
  lines: PayrollPenaltyLine[];
  /** Jadval (desktop) yoki ixcham ro‘yxat. */
  variant?: 'table' | 'list';
  className?: string;
};

/**
 * Jarimalarni yopilgan davrlar + hozirgi (ochiq) bo‘limlarga ajratib ko‘rsatadi.
 */
export function PenaltyPeriodGroups({
  lines,
  variant = 'table',
  className,
}: Props) {
  const { t } = useTranslation();
  const groups = groupPenaltyLines(lines);
  if (!groups.length) return null;

  const multi = groups.length > 1;

  return (
    <div className={cn('space-y-3', className)}>
      <div>
        <p className="text-sm font-medium">{t('payroll.penalties.title')}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {multi
            ? t('payroll.penalties.groupedHint')
            : groups[0].kind === 'closed'
              ? t('payroll.penalties.closedOnlyHint')
              : t('payroll.penalties.openOnlyHint')}
        </p>
      </div>

      <div className="space-y-2">
        {groups.map((group) => (
          <PeriodGroupBlock
            key={group.key}
            group={group}
            variant={variant}
            defaultOpen={!multi || group.kind === 'open' || groups.length <= 2}
          />
        ))}
      </div>
    </div>
  );
}

function PeriodGroupBlock({
  group,
  variant,
  defaultOpen,
}: {
  group: PenaltyPeriodGroup;
  variant: 'table' | 'list';
  defaultOpen: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();

  const modeLabel = group.ruleMode
    ? t(`payrollSettings.rewashModes.${group.ruleMode}`)
    : null;

  const periodLabel =
    group.kind === 'closed' && group.periodFrom && group.periodTo
      ? t('payroll.penalties.periodRange', {
          from: formatDate(group.periodFrom),
          to: formatDate(group.periodTo),
        })
      : group.kind === 'closed'
        ? t('payroll.penalties.closedPeriod')
        : t('payroll.penalties.openPeriod');

  const badge =
    group.kind === 'closed'
      ? t('payroll.penalties.locked')
      : t('payroll.penalties.currentSettings');

  return (
    <details
      open={defaultOpen}
      className="group overflow-hidden rounded-lg border border-border/60 bg-card"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 marker:content-none [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-medium">{periodLabel}</span>
            <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {badge}
            </span>
          </div>
          {modeLabel ? (
            <p className="mt-0.5 text-xs leading-snug break-words text-muted-foreground">
              {modeLabel}
              {group.ruleFixedAmount != null && Number(group.ruleFixedAmount) > 0
                ? `: ${formatMoney(group.ruleFixedAmount)}`
                : ''}
              {`, ${t('payroll.penalties.lineCount', { count: group.lines.length })}`}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-red-600">
          {group.totalAmount > 0 ? `−${formatMoney(group.totalAmount)}` : '—'}
        </span>
      </summary>

      <div className="border-t border-border/50 px-2 pb-3 pt-1 sm:px-3">
        {variant === 'table' ? (
          <PenaltyLinesTable lines={group.lines} />
        ) : (
          <PenaltyLinesList lines={group.lines} />
        )}
      </div>
    </details>
  );
}

function PenaltyLinesTable({ lines }: { lines: PayrollPenaltyLine[] }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <div className="overflow-x-auto">
      <Table phone="cards" phoneHideEmpty className="min-w-[640px]">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-9 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('payroll.penalties.dateReturned')}
            </TableHead>
            <TableHead className="h-9 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('payroll.penalties.order')}
            </TableHead>
            <TableHead className="h-9 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('payroll.penalties.service')}
            </TableHead>
            <TableHead className="h-9 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('payroll.penalties.reason')}
            </TableHead>
            <TableHead className="h-9 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('reports.workforce.returnSource')}
            </TableHead>
            <TableHead className="h-9 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('payroll.penalties.amount')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => (
            <TableRow key={line.workLogId} className="hover:bg-muted/30">
              <TableCell className="whitespace-nowrap py-2 text-xs text-muted-foreground">
                {formatDateTime(line.returnedAt)}
              </TableCell>
              <TableCell className="py-2">
                {line.orderId ? (
                  <OrderNumberChip
                    orderId={line.orderId}
                    orderNumber={line.orderNumber || 0}
                  />
                ) : (
                  `№ ${line.orderNumber || '—'}`
                )}
              </TableCell>
              <TableCell className="min-w-[8rem] py-2 text-sm font-medium leading-snug break-words">
                {line.serviceName}
              </TableCell>
              <TableCell className="min-w-[8rem] py-2">
                <PenaltyReasonCell line={line} showLocked={false} />
              </TableCell>
              <TableCell className="min-w-[11rem] py-2">
                <RewashReturnSourceCell
                  returnSource={line.returnSource}
                  returnedByRole={line.returnedByRole}
                  returnedByName={line.returnedByName}
                />
              </TableCell>
              <TableCell className="whitespace-nowrap py-2 text-right font-semibold tabular-nums text-red-600">
                {Number(line.amount) > 0 ? formatMoney(line.amount) : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function PenaltyLinesList({ lines }: { lines: PayrollPenaltyLine[] }) {
  const { formatDateTime } = useFormatDate();

  return (
    <ul className="space-y-2">
      {lines.map((line) => (
        <li
          key={line.workLogId}
          className="rounded-md bg-muted/40 px-3 py-2.5 text-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {line.orderId ? (
                <OrderNumberChip
                  orderId={line.orderId}
                  orderNumber={line.orderNumber || 0}
                />
              ) : (
                <span className="font-medium">№ {line.orderNumber || '—'}</span>
              )}
              <p className="mt-0.5 break-words leading-snug">{line.serviceName}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatDateTime(line.returnedAt)}
              </p>
              <div className="mt-1.5 space-y-1.5">
                <PenaltyReasonCell line={line} showLocked={false} />
                <RewashReturnSourceCell
                  returnSource={line.returnSource}
                  returnedByRole={line.returnedByRole}
                  returnedByName={line.returnedByName}
                />
              </div>
            </div>
            <span className="shrink-0 font-medium tabular-nums text-red-600">
              {Number(line.amount) > 0 ? formatMoney(line.amount) : '—'}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
