import { quoteNote } from '@/modules/payroll/note-text';
import { isHumanWrittenPenaltyNote } from '@/modules/payroll/penalty-type-ids';
import { ChevronLeft, ChevronRight, History, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  Card,
  Divider,
  IconButton,
  SegmentedControl,
  StatRow,
  Text,
  EmptyState,
} from '~/components/ui';
import { resources, useFormatDate, useLabels, useTranslation } from '~/i18n';
import { useLocaleStore } from '~/i18n/locale-store';
import { formatMoney, formatNumber } from '~/lib/format';
import {
  STATEMENT_FILTERS,
  formatDayKeyRange,
  filterStatementDays,
  shiftMonth,
  statementEffect,
  groupWorkLines,
  unitKey,
  salaryBlocks,
  daysWithoutSalary,
  fixedDailyBlocks,
  daysWithoutFixedDaily,
  isAdvancePayout,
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
  initialFilter = 'all',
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
  /**
   * Boshlang'ich filtr — jarima bildirishnomasi va eski «Jarimalarim»
   * havolasi ko'chirmani «Jarima» filtri bilan ochadi (jarimalar alohida
   * ro'yxatda emas, shu ko'chirmada).
   */
  initialFilter?: StatementFilter;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateAbsolute, formatDateTime } = useFormatDate();
  const labels = useLabels();
  const locale = useLocaleStore((s) => s.locale);
  const months = resources[locale].date.months;
  const [filter, setFilter] = useState<StatementFilter>(initialFilter);

  const who = selfView ? 'self' : 'staff';
  const balance = statement.balance;
  const outcome =
    Math.abs(balance) < 0.01
      ? 'settled'
      : balance > 0
        ? 'companyOwes'
        : 'workerOwes';
  // Haftalik jadvalda davr — TO'LOV DAVRI (web bilan bir xil, server
  // `period`); oyda — oy.
  const view = statement.period ?? null;
  const isWeek = view?.kind === 'week';
  const isCurrent = view
    ? statement.month === view.current
    : statement.month === statement.currentMonth;
  const [y, m] = statement.month.split('-').map(Number);
  const monthName = months[(m ?? 1) - 1] ?? '';
  const monthLabel =
    isWeek && view?.from
      ? formatDayKeyRange(view.from, view.to, months, locale === 'en')
      : `${monthName.charAt(0).toLocaleUpperCase()}${monthName.slice(1)} ${y}`;
  // Oylik ulushlari va «har kuni» stavka kunlarda emas — blokda.
  const days = daysWithoutFixedDaily(
    daysWithoutSalary(filterStatementDays(statement.days, filter)),
  );
  const salary =
    filter === 'all' || filter === 'work' ? salaryBlocks(statement.days) : [];
  const fixedDaily =
    filter === 'all' || filter === 'work' ? fixedDailyBlocks(statement.days) : [];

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
      .join(' | ');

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
          meta: [
            t(
              row.dailyFixed ? 'payroll.statement.meta.dailyFixed' : 'payroll.statement.meta.daily',
              { rate: money(row.dailyRate ?? row.amount) },
            ),
          ],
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
        if (row.incentive) {
          // Rag'bat: qoida va pog'ona, formula, jamoa natijasi va shu kuni
          // yuvilgan gilamlar — web'dagi ochiladigan panelning ixcham shakli.
          const x = row.incentive;
          if (!x.dayKey) {
            return { title: t('payroll.statement.rows.incentive'), meta: [row.note ?? ''].filter(Boolean) };
          }
          const n = (v: number | null | undefined) => formatNumber(v ?? 0);
          const items = x.items ?? [];
          return {
            title: t('payroll.statement.rows.incentive'),
            meta: [
              x.rule && x.tier != null
                ? t('payroll.statement.incentive.summary', { rule: x.rule, tier: n(x.tier) })
                : '',
              t('payroll.statement.incentive.formula', {
                measure: n(x.measure),
                rate: n(x.rate),
                amount: n(x.amount),
              }),
              `${t('payroll.statement.incentive.team')}: ${n(x.teamTotal)} m² | ${t(
                'payroll.statement.incentive.teamSub',
                { count: x.contributors ?? 0, tier: n(x.tier) },
              )}`,
              items.length
                ? `${t('payroll.statement.incentive.items')}: ${t(
                    'payroll.statement.incentive.itemsCount',
                    {
                      count: items.length,
                      measure: n(
                        Math.round(items.reduce((sum, i) => sum + i.measure, 0) * 100) / 100,
                      ),
                    },
                  )}`
                : '',
            ].filter(Boolean),
          };
        }
        return {
          title: t('payroll.statement.rows.bonus'),
          meta: [
            quoteNote(row.note),
            row.paidOut ? t('payroll.statement.meta.paidOut') : '',
            row.detail?.recordedBy
              ? `${t('payroll.statement.detail.recordedBy')}: ${row.detail.recordedBy}`
              : '',
          ].filter(Boolean),
        };
      case 'penalty': {
        const rw = row.detail?.rewash;
        if (rw) {
          // QAYTA YUVISH — web paneli (`AdjustmentRowPanel`) ixcham shakli:
          // qaysi gilam, qachon ishlangan, kim qaytargan, nega va formula.
          const x = row.detail!;
          const unit = x.item?.unit
            ? ((labels.serviceUnits as Record<string, string>)[x.item.unit] ?? x.item.unit)
            : '';
          const cats = [rw.category, ...rw.extraCategories]
            .filter((c): c is string => !!c)
            .map((c) => t(`rewashCategories.${c}` as 'rewashCategories.other'));
          const measure = rw.measure ?? x.item?.measure ?? null;
          return {
            title: t('payroll.statement.rows.penalty'),
            meta: [
              t(`penaltyTypes.${row.penaltyType}` as 'penaltyTypes.other'),
              [x.order ? `#${x.order.number}` : null, x.item?.code, x.item?.service]
                .filter(Boolean)
                .join(' · '),
              rw.workedAt
                ? `${t('payroll.statement.rewash.workedAt')}: ${formatDateTime(rw.workedAt)}`
                : '',
              rw.returnedAt
                ? `${t('payroll.statement.rewash.returnedAt')}: ${formatDateTime(rw.returnedAt)} · ${
                    rw.byClient
                      ? t('payroll.statement.rewash.byClient')
                      : rw.returnedBy
                        ? [
                            rw.returnedByRole
                              ? ((labels.roles as Record<string, string>)[rw.returnedByRole] ?? '')
                              : '',
                            rw.returnedBy,
                          ]
                            .filter(Boolean)
                            .join(' ')
                        : t('payroll.statement.rewash.byWorkshop')
                  }`
                : '',
              [cats.join(', '), rw.reason ? `«${rw.reason}»` : '']
                .filter(Boolean)
                .join(' — '),
              rw.kind === 'payback' && measure != null && rw.unitRate != null
                ? t(
                    (rw.share ?? 1) < 0.999
                      ? 'payroll.statement.rewash.formulaShared'
                      : 'payroll.statement.rewash.formula',
                    {
                      measure: formatNumber(measure),
                      unit,
                      rate: money(rw.unitRate),
                      pct: formatNumber(Math.round((rw.share ?? 1) * 1000) / 10),
                      amount: money(row.amount),
                    },
                  )
                : '',
            ].filter(Boolean),
          };
        }
        return {
          title: t('payroll.statement.rows.penalty'),
          meta: [
            row.penaltyType
              ? t(`penaltyTypes.${row.penaltyType}` as 'penaltyTypes.other')
              : '',
            // Odam yozgan izoh — «…» (web bilan bir xil); tizimniki oddiy.
            isHumanWrittenPenaltyNote(row.penaltyType) ? quoteNote(row.note) : (row.note ?? ''),
            row.detail?.order
              ? `#${row.detail.order.number}${row.detail.item?.code ? ` · ${row.detail.item.code}` : ''}`
              : '',
            row.detail?.recordedBy
              ? `${t('payroll.statement.detail.recordedBy')}: ${row.detail.recordedBy}`
              : '',
          ].filter(Boolean),
        };
      }
      case 'expense':
        return {
          title: t('payroll.statement.rows.expense'),
          meta: [
            [
              labels.expenseCategories.find((c) => c.value === row.category)?.label ??
                row.category,
              quoteNote(row.note),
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
            quoteNote(row.note),
            row.reason ? t('payroll.statement.meta.reason', { reason: row.reason }) : '',
            row.by ? t('payroll.statement.meta.cancelledBy', { name: row.by }) : '',
          ].filter(Boolean),
        };
      case 'payout':
        return {
          // Oylikchida to'lov kunidan oldingi pul — avans (web bilan bitta qoida).
          title: isAdvancePayout(row)
            ? t('payroll.statement.rows.advance')
            : row.paymentType === 'reimbursement'
              ? t('payroll.statement.rows.reimbursement')
              : t('payroll.statement.rows.payout'),
          meta: [
            isAdvancePayout(row)
              ? t('payroll.statement.rows.advanceMeta')
              : '',
            quoteNote(row.note),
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

  // Oylikchida: katta raqam — bugungacha ishlab topilgani, ostida esa
  // to'lov kuni taxminan qancha beriladi (web bilan bir xil, `payout.forecast`).
  const payout = statement.payout;
  // Ishdan ketgan xodimda taxmin yo'q — qo'shiladigan oylik qolmagan.
  const forecast =
    !statement.leftOn &&
    outcome !== 'workerOwes' && payout?.forecast != null && payout.nextDay && payout.periodEnd
      ? { amount: payout.forecast, nextDay: payout.nextDay, periodEnd: payout.periodEnd }
      : null;

  return (
    <>
      <Card tone={outcome === 'companyOwes' ? 'primary' : 'default'}>
        <Text variant="label" tone="muted">
          {statement.leftOn
            ? `${t('payroll.statement.hero.finalLabel')} · ${t('users.employment.leftOn', {
                date: formatDateAbsolute(statement.leftOn),
              })}`
            : forecast
              ? t('payroll.statement.forecast.earned')
              : t(`payroll.receipt.${who}.${outcome}`)}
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
          {/* BITTA izoh — web bilan bir xil tartib. */}
          {outcome === 'workerOwes'
            ? t(`payroll.receipt.${who}.workerOwesHint`)
            : statement.leftOn
              ? t(`payroll.statement.leftFinal.${who}`, {
                  date: formatDateAbsolute(statement.leftOn),
                })
              : forecast
                ? t('payroll.statement.forecast.advanceHint')
                : t('payroll.statement.balanceHint')}
        </Text>
        {forecast ? (
          <View className="mt-2 gap-0.5">
            <View className="flex-row items-baseline justify-between gap-3">
              <Text variant="bodyStrong" className="flex-1">
                {t(`payroll.statement.forecast.${who}`, {
                  date: formatDateAbsolute(forecast.nextDay),
                })}
              </Text>
              <Text variant="bodyStrong" tone="primary">
                {`${t('payroll.statement.forecast.approx')} ${money(forecast.amount)}`}
              </Text>
            </View>
            <Text variant="caption" tone="muted">
              {t('payroll.statement.forecast.hint', {
                end: formatDateAbsolute(forecast.periodEnd),
              })}
            </Text>
          </View>
        ) : null}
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
            disabled={isWeek ? !view?.prev : statement.month <= statement.firstMonth}
            onPress={() =>
              onMonthChange(isWeek ? view!.prev! : shiftMonth(statement.month, -1))
            }
          />
          <Text variant="subheading">{monthLabel}</Text>
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={t('payroll.statement.nextMonth')}
            disabled={isWeek ? !view?.next : isCurrent}
            onPress={() =>
              onMonthChange(isWeek ? view!.next! : shiftMonth(statement.month, 1))
            }
          />
        </View>
        {/* Oy hisobi tenglama shaklida: raqamlar aynan shu oyniki. */}
        <StatRow
          label={isWeek ? t('payroll.statement.periodOpening') : t('payroll.statement.opening')}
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
          label={
            isWeek
              ? t('payroll.statement.periodClosing')
              : isCurrent
                ? t('payroll.statement.now')
                : t('payroll.statement.closing')
          }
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
        {fixedDaily.map((b) => (
          // «Har kuni» kunlik stavka — davr ichida bitta blok.
          <View key={`fixed-${b.from}-${b.rate}`} className="gap-0.5 border-b border-border px-4 py-3">
            <View className="flex-row justify-between gap-3">
              <Text variant="bodyStrong">{t('payroll.statement.rows.daily')}</Text>
              <Text variant="bodyStrong" tone="success">
                + {money(b.amount)}
              </Text>
            </View>
            <Text variant="caption" tone="muted">
              {t('payroll.statement.fixedBlock.meta', {
                range: formatDayKeyRange(b.from, b.to, months, locale === 'en'),
                days: b.days,
                rate: money(b.rate),
              })}
            </Text>
          </View>
        ))}
        {days.length === 0 && salary.length === 0 && fixedDaily.length === 0 ? (
          <EmptyState
            icon={History}
            title={
              filter === 'all'
                ? t(isWeek ? 'payroll.statement.emptyPeriod' : 'payroll.statement.empty')
                : t(
                    isWeek
                      ? 'payroll.statement.emptyFilteredPeriod'
                      : 'payroll.statement.emptyFiltered',
                  )
            }
            description={filter === 'all' ? t('payroll.statement.emptyHint') : undefined}
          />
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
              {d.rows.map((row, i) => {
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
                          {meta.join(
                            row.kind === 'work' || row.incentive?.dayKey || row.detail?.rewash
                              ? '\n'
                              : ' · ',
                          )}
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
