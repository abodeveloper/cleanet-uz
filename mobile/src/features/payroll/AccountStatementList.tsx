import { ChevronLeft, ChevronRight, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  Card,
  Divider,
  IconButton,
  SegmentedControl,
  StatRow,
  Text,
} from '~/components/ui';
import { resources, useFormatDate, useLabels, useTranslation } from '~/i18n';
import { useLocaleStore } from '~/i18n/locale-store';
import { formatMoney, formatNumber } from '~/lib/format';
import {
  STATEMENT_FILTERS,
  aggregateOrderDetails,
  splitDayIncome,
  workDetailFormula,
  formatDayKeyRange,
  filterStatementDays,
  shiftMonth,
  statementEffect,
  groupWorkLines,
  unitKey,
  salaryBlocks,
  daysWithoutSalary,
  type WorkLine,
  type AccountStatement,
  type StatementFilter,
  type StatementRow,
} from '@/modules/payroll/account-statement';
import { payTermsLines, payoutLine } from '@/modules/payroll/pay-terms';
import type { CompensationPlan } from '@/modules/payroll/types';

/** Tiyin ko'chirmada ishlatilmaydi — butun so'm. */
const money = (v: number) => formatMoney(Math.round(v));

/**
 * Xodim hisobi — oylik ko'chirma (web `AccountStatementView` bilan bir xil
 * ma'lumot va mantiq, `modules/payroll/account-statement.ts`). Telefonda:
 * tepada bitta raqam, oy almashtirgich, turlar bo'yicha filtr va kunma-kun
 * qatorlar.
 */
export function AccountStatementList({
  statement,
  selfView = false,
  onMonthChange,
  onDelete,
  onCancel,
  plan,
}: {
  statement: AccountStatement;
  selfView?: boolean;
  onMonthChange: (month: string) => void;
  /** Rahbar: xato yozilgan to'lov / mukofot / jarimani o'chirish. */
  onDelete?: (row: StatementRow) => void;
  /** Rahbar: muhrlangan oy / tizim yozgan mukofot-jarimani bekor qilish. */
  onCancel?: (row: StatementRow) => void;
  /** Maosh sharti — «nima uchun va qachon pul oladi». */
  plan?: CompensationPlan | null;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const labels = useLabels();
  const locale = useLocaleStore((s) => s.locale);
  const months = resources[locale].date.months;
  const [filter, setFilter] = useState<StatementFilter>('all');

  const who = selfView ? 'self' : 'staff';
  const balance = statement.balance;
  const outcome =
    Math.abs(balance) < 0.01
      ? 'settled'
      : balance > 0
        ? 'companyOwes'
        : 'workerOwes';
  const isCurrent = statement.month === statement.currentMonth;
  const [y, m] = statement.month.split('-').map(Number);
  const monthName = months[(m ?? 1) - 1] ?? '';
  const monthLabel = `${monthName.charAt(0).toLocaleUpperCase()}${monthName.slice(1)} ${y}`;
  // Oylik ulushlari kunlarda emas — oy boshidagi blokda.
  const days = daysWithoutSalary(filterStatementDays(statement.days, filter));
  const salary =
    filter === 'all' || filter === 'work' ? salaryBlocks(statement.days) : [];

  const formulaFmt = {
    money,
    number: (v: number) => formatNumber(v),
    unitLabel: (u: string) =>
      (labels.serviceUnits as Record<string, string> | undefined)?.[u] ?? u,
    share: (pct: number) =>
      t('payroll.statement.workDialog.share', { pct: formatNumber(pct) }),
  };

  /** «Yuvish: Gilam yuvish 8,75 m² · Qadoqlash: …» */
  const describeLines = (lines: WorkLine[]) =>
    groupWorkLines(lines)
      .map((g) => {
        const role = t(`payroll.statement.work.roles.${g.role}`);
        if (!g.items.length) return role;
        return `${role}: ${g.items
          .map((i) => {
            const k = unitKey(i.unit);
            return k && i.measure > 0
              ? `${i.service} ${t(`payroll.receipt.units.${k}`, { n: formatNumber(i.measure) })}`
              : i.service;
          })
          .join(', ')}`;
      })
      .join(' · ');

  const rowText = (row: StatementRow): { title: string; meta: string[] } => {
    switch (row.kind) {
      case 'work': {
        // Har bir yopilgan buyurtmada NIMA qilingani — «#3 · Yuvish: … 46 000».
        const meta: string[] = [];
        if ((row.dailyBase ?? 0) > 0) {
          meta.push(`${t('payroll.statement.work.dailyBase')} ${money(row.dailyBase!)}`);
        }
        for (const r of row.orderRefs ?? []) {
          meta.push(
            `#${r.number}${r.lines.length ? ` · ${describeLines(r.lines)}` : ''} — ${money(r.amount)}`,
          );
        }
        return { title: t('payroll.statement.work.title'), meta };
      }
      case 'salary':
        return { title: t('payroll.statement.rows.salary'), meta: [] };
      case 'daily':
        // Ishlagan KUN uchun — buyurtmaga bog'liq emas (ish haqidan alohida qator).
        return {
          title: t('payroll.statement.rows.daily'),
          meta: [t('payroll.statement.meta.daily', { rate: money(row.dailyRate ?? row.amount) })],
        };
      case 'adjustment':
        return {
          title:
            row.reason === 'sealed'
              ? t('payroll.statement.rows.adjustmentSealed')
              : t('payroll.statement.rows.adjustmentOther'),
          meta: row.reason === 'sealed' ? [t('payroll.statement.meta.sealed')] : [],
        };
      case 'bonus':
        return {
          title: t('payroll.statement.rows.bonus'),
          meta: [row.note ?? '', row.paidOut ? t('payroll.statement.meta.paidOut') : ''].filter(
            Boolean,
          ),
        };
      case 'penalty':
        return {
          title: t('payroll.statement.rows.penalty'),
          meta: [
            row.penaltyType
              ? t(`penaltyTypes.${row.penaltyType}` as 'penaltyTypes.other')
              : '',
            row.note ?? '',
          ].filter(Boolean),
        };
      case 'expense':
        return {
          title: t('payroll.statement.rows.expense'),
          meta: [
            [
              labels.expenseCategories.find((c) => c.value === row.category)?.label ??
                row.category,
              row.note,
            ]
              .filter(Boolean)
              .join(' · '),
            (row.remainingDue ?? 0) > 0.009
              ? t('payroll.statement.meta.expenseDue', { amount: money(row.remainingDue!) })
              : t('payroll.statement.meta.expenseDone'),
          ].filter(Boolean),
        };
      case 'cancellation':
        return {
          title:
            row.of === 'bonus'
              ? t('payroll.statement.rows.cancelBonus')
              : t('payroll.statement.rows.cancelPenalty'),
          meta: [
            row.note ?? '',
            row.reason ? t('payroll.statement.meta.reason', { reason: row.reason }) : '',
            row.by ? t('payroll.statement.meta.cancelledBy', { name: row.by }) : '',
          ].filter(Boolean),
        };
      case 'payout':
        return {
          title: t('payroll.statement.rows.payout'),
          meta: [
            row.paymentType === 'reimbursement'
              ? t('payroll.statement.meta.reimbursementPayout')
              : '',
            row.note ?? '',
            row.by ? t('payroll.statement.meta.by', { name: row.by }) : '',
          ].filter(Boolean),
        };
    }
  };

  const summary = (['salary', 'earned', 'bonus', 'penalty', 'expenses', 'paid'] as const).filter(
    (key) =>
      statement.totals[key] > 0.009 ||
      (key === 'earned' && (statement.totals.salary ?? 0) <= 0.009),
  );

  return (
    <>
      <Card tone={outcome === 'companyOwes' ? 'primary' : 'default'}>
        <Text variant="label" tone="muted">
          {t(`payroll.receipt.${who}.${outcome}`)}
        </Text>
        <Text
          variant="display"
          tone={outcome === 'workerOwes' ? 'destructive' : outcome === 'companyOwes' ? 'primary' : 'default'}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {money(Math.abs(balance))}
        </Text>
        <Text variant="caption" tone="muted">
          {outcome === 'workerOwes'
            ? t(`payroll.receipt.${who}.workerOwesHint`)
            : t('payroll.statement.balanceHint')}
        </Text>
      </Card>

      {/* Maosh sharti — web bilan bir xil matn (`pay-terms.ts`). */}
      <Card>
        <Text variant="label" tone="muted">
          {t('payroll.statement.terms.title')}
        </Text>
        {(() => {
          const terms = plan
            ? payTermsLines(plan, t, {
                money: (v) => formatMoney(v),
                number: (v) => formatNumber(v),
                unitLabel: (u) =>
                  (labels.serviceUnits as Record<string, string> | undefined)?.[u] ?? u,
              })
            : null;
          return terms && terms.lines.length > 0 ? (
            terms.lines.map((line) => (
              <Text key={line} variant="body">
                {line}
              </Text>
            ))
          ) : (
            <Text variant="body" tone="muted">
              {t('payroll.statement.terms.unset')}
            </Text>
          );
        })()}
        {statement.payout ? (
          <Text variant="caption" tone="muted">
            {payoutLine(statement.payout, t, formatDate, locale !== 'en')}
          </Text>
        ) : null}
      </Card>

      {statement.pendingWork && statement.pendingWork.orders.length > 0 ? (
        // Qilingan, lekin buyurtmasi yopilmagan ish — qoldiqqa kirmaydi.
        <Card>
          <View className="flex-row items-baseline justify-between gap-3">
            <Text variant="bodyStrong">{t('payroll.statement.pending.title')}</Text>
            <Text variant="bodyStrong">
              {t('payroll.statement.pending.estimate', {
                amount: money(statement.pendingWork.total),
              })}
            </Text>
          </View>
          <Text variant="caption" tone="muted">
            {selfView
              ? t('payroll.statement.pending.hintSelf')
              : t('payroll.statement.pending.hint')}
          </Text>
          {statement.pendingWork.orders.map((o) => (
            <View key={o.id} className="flex-row justify-between gap-3">
              <Text variant="caption" className="flex-1">
                {[
                  `#${o.number}`,
                  labels.orderStatus?.[o.status as keyof typeof labels.orderStatus] ?? o.status,
                  o.lines.length ? describeLines(o.lines) : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <Text variant="caption" tone="muted">
                {o.amount > 0
                  ? money(o.amount)
                  : t('payroll.statement.pending.amountUnknown')}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <View className="flex-row items-center justify-between">
          <IconButton
            icon={ChevronLeft}
            accessibilityLabel={t('payroll.statement.prevMonth')}
            disabled={statement.month <= statement.firstMonth}
            onPress={() => onMonthChange(shiftMonth(statement.month, -1))}
          />
          <Text variant="subheading">{monthLabel}</Text>
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={t('payroll.statement.nextMonth')}
            disabled={isCurrent}
            onPress={() => onMonthChange(shiftMonth(statement.month, 1))}
          />
        </View>
        {/* Oy hisobi tenglama shaklida: raqamlar aynan shu oyniki. */}
        <StatRow
          label={t('payroll.statement.opening')}
          value={money(statement.opening)}
          tone="muted"
        />
        {summary.map((key) => (
          <StatRow
            key={key}
            label={t(`payroll.statement.totals.${key}`)}
            value={`${key === 'penalty' || key === 'paid' ? '− ' : '+ '}${money(statement.totals[key])}`}
            tone={key === 'penalty' ? 'destructive' : 'default'}
          />
        ))}
        <StatRow
          label={isCurrent ? t('payroll.statement.now') : t('payroll.statement.closing')}
          value={`= ${money(statement.closing)}`}
          tone={statement.closing < 0 ? 'destructive' : 'primary'}
        />
      </Card>

      <SegmentedControl<StatementFilter>
        value={filter}
        onChange={setFilter}
        options={STATEMENT_FILTERS.map((f) => ({
          value: f,
          label: t(`payroll.statement.filters.${f}`),
        }))}
      />

      <Card padded={false}>
        {salary.map((b) => (
          // Oylik — kundan emas, oy bo'yicha: bitta blok.
          <View key={`${b.from}-${b.to}`} className="gap-0.5 border-b border-border px-4 py-3">
            <View className="flex-row justify-between gap-3">
              <Text variant="bodyStrong">{t('payroll.statement.rows.salary')}</Text>
              <Text variant="bodyStrong" tone="success">
                + {money(b.amount)}
              </Text>
            </View>
            <Text variant="caption" tone="muted">
              {t('payroll.statement.salaryBlock.meta', {
                range: formatDayKeyRange(b.from, b.to, months, locale === 'en'),
                days: b.days,
                perDay: money(b.days > 0 ? b.amount / b.days : 0),
                rate: money(b.rate),
              })}
            </Text>
            <Text variant="caption" tone="muted">
              {t('payroll.statement.salaryBlock.hint')}
            </Text>
          </View>
        ))}
        {days.length === 0 && salary.length === 0 ? (
          <View className="p-4">
            <Text variant="body" tone="muted">
              {filter === 'all'
                ? t('payroll.statement.empty')
                : t('payroll.statement.emptyFiltered')}
            </Text>
          </View>
        ) : (
          days.map((d, di) => (
            <View key={d.day}>
              {di > 0 ? <Divider /> : null}
              <View className="flex-row items-baseline justify-between bg-muted/40 px-4 py-2">
                <Text variant="label">{formatDate(d.day)}</Text>
                {filter === 'all' ? (
                  <Text variant="caption" tone="muted">
                    {t('payroll.statement.dayEnd', { amount: money(d.closing) })}
                  </Text>
                ) : null}
              </View>
              {(() => {
                // Kunlik maosh + ish haqi — bitta «Kun daromadi» bloki (web bilan bir xil).
                const { income } = splitDayIncome(d.rows);
                if (!income) return null;
                const lines: { label: string; amount: number; strong?: boolean }[] = [];
                if (income.daily) {
                  lines.push({
                    label: `${t('payroll.statement.rows.daily')} · ${t('payroll.statement.meta.daily', {
                      rate: money(income.daily.dailyRate ?? income.daily.amount),
                    })}`,
                    amount: income.daily.amount,
                    strong: true,
                  });
                }
                if (income.work) {
                  const refs = income.work.orderRefs ?? [];
                  lines.push({
                    label: `${t('payroll.statement.work.title')} · ${t('payroll.statement.work.closedOrders', { count: refs.length })}`,
                    amount: income.work.amount,
                    strong: true,
                  });
                  for (const o of refs) {
                    aggregateOrderDetails(o).forEach((l, li) => {
                      const formula = workDetailFormula(l.detail, formulaFmt);
                      lines.push({
                        label: [
                          li === 0 ? `#${o.number}` : '   ',
                          t(`payroll.statement.work.roles.${l.role}`),
                          l.service ?? '',
                          formula,
                        ]
                          .filter(Boolean)
                          .join(' · '),
                        amount: l.detail.amount,
                      });
                    });
                  }
                }
                return (
                  <View className="gap-1 px-4 py-3">
                    <View className="flex-row justify-between gap-3">
                      <Text variant="bodyStrong">{t('payroll.statement.income.title')}</Text>
                      <Text variant="bodyStrong" tone="success">
                        + {money(income.total)}
                      </Text>
                    </View>
                    {income.daily && income.work ? (
                      <Text variant="caption" tone="muted">
                        {t('payroll.statement.income.formula')}
                      </Text>
                    ) : null}
                    {lines.map((l, li) => (
                      <View key={li} className="flex-row justify-between gap-3">
                        <Text
                          variant="caption"
                          tone={l.strong ? 'default' : 'muted'}
                          className="flex-1"
                        >
                          {l.label}
                        </Text>
                        <Text variant="caption" tone={l.strong ? 'default' : 'muted'}>
                          {money(l.amount)}
                        </Text>
                      </View>
                    ))}
                  </View>
                );
              })()}
              {splitDayIncome(d.rows).others.map((row, i) => {
                const { title, meta } = rowText(row);
                const effect = statementEffect(row);
                // Mukofot/jarimada qaysi amal ruxsat — SERVER aytadi (`removal`).
                const isAdj = row.kind === 'bonus' || row.kind === 'penalty';
                const removable =
                  !!onDelete &&
                  !!row.id &&
                  (row.kind === 'payout' || (isAdj && row.removal === 'delete'));
                const cancellable =
                  !!onCancel && !!row.id && isAdj && row.removal === 'cancel';
                return (
                  <View
                    key={row.id ?? `${row.kind}-${i}`}
                    className="flex-row items-start gap-3 px-4 py-3"
                  >
                    <View className="flex-1 gap-0.5">
                      <Text variant="bodyStrong">{title}</Text>
                      {meta.length > 0 ? (
                        <Text variant="caption" tone="muted">
                          {meta.join(row.kind === 'work' ? '\n' : ' · ')}
                        </Text>
                      ) : null}
                      {row.cancelledAt ? (
                        <Text variant="caption" tone="muted">
                          {t('payroll.statement.cancelledBadge', {
                            date: formatDate(row.cancelledAt),
                          })}
                        </Text>
                      ) : null}
                    </View>
                    <Text
                      variant="bodyStrong"
                      className={row.cancelledAt ? 'line-through opacity-60' : undefined}
                      tone={
                        row.kind === 'penalty'
                          ? 'destructive'
                          : effect > 0
                            ? 'success'
                            : 'default'
                      }
                    >
                      {row.kind === 'bonus' && row.paidOut
                        ? money(row.amount)
                        : `${effect < 0 ? '−' : '+'} ${money(Math.abs(effect))}`}
                    </Text>
                    {removable ? (
                      <IconButton
                        icon={Trash2}
                        accessibilityLabel={t('common.actions.delete')}
                        size={32}
                        onPress={() => onDelete!(row)}
                      />
                    ) : null}
                    {cancellable ? (
                      <IconButton
                        icon={Undo2}
                        accessibilityLabel={t('payroll.statement.actions.cancel')}
                        size={32}
                        onPress={() => onCancel!(row)}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))
        )}
      </Card>
    </>
  );
}
