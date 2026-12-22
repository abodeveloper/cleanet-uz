import { joinSentences } from '@/modules/text/join-text';
import { useState } from 'react';
import { ArrowLeftRight, CalendarClock, Tags, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { formatMoney } from '@/lib/utils';
import { toDateLocalValue } from '@/lib/format-date';
import { useAuthStore } from '@/stores/auth-store';
import {
  describeRateChanges,
  describeRateDiffParts,
  upcomingWorkerRateChanges,
  useCancelWorkerUpcoming,
  useMyRateChanges,
  useWorkerRateChanges,
  visibleRateDiffs,
  resolvePayStructure,
  type BaseRateHistoryRow,
  type CompensationPlan,
  type PayStructure,
} from '@/modules/payroll';
import { todayIso } from '@/modules/payroll/open-period';

/**
 * KELAJAKDAGI shart — BITTA blok, kun bo'yicha: asosiy maosh ham, ish
 * tarifi ham («28 sentabrdan yangi shart»).
 *
 * Ilgari ular ikki alohida sariq banner edi (asosiy maosh tarixidan va
 * ish tarifi rejasidan) va faqat ish tarifi qismini bekor qilish mumkin
 * edi: rahbar «bekor qildim» deb o'ylar, asosiy maosh qismi esa qolib,
 * ertadan hech kim tanlamagan shart boshlanardi (foydalanuvchi shuni
 * ko'rsatgan). Endi bitta «Bekor qilish» ikkalasini birga qaytaradi
 * (`DELETE /payroll/plans/:id/upcoming/:day`).
 */
export function UpcomingPlanChange({
  workerId,
  baseRates,
  plan,
}: {
  workerId: string | undefined;
  baseRates: BaseRateHistoryRow[] | null | undefined;
  /** BUGUNGI shart (`resolved` — server bugungi holatni beradi). */
  plan: CompensationPlan | null | undefined;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const user = useAuthStore((s) => s.user);
  const isSelf = !!workerId && workerId === user?.id;
  const canCancel = !isSelf && user?.role === 'company_admin';
  const mine = useMyRateChanges(isSelf);
  const theirs = useWorkerRateChanges(workerId, !isSelf);
  const workRows = upcomingWorkerRateChanges(isSelf ? mine.data : theirs.data);
  const cancel = useCancelWorkerUpcoming();
  const [confirmDay, setConfirmDay] = useState<string | null>(null);

  const todayKey = todayIso();
  const baseFuture = describeRateChanges(baseRates).filter(
    (c) => !c.initial && c.effectiveFrom > todayKey,
  );

  // Kun bo'yicha yig'iladi: bitta kundagi asosiy maosh va ish tarifi —
  // bitta shart.
  const days = new Map<
    string,
    { base: (typeof baseFuture)[number] | null; work: typeof workRows }
  >();
  for (const c of baseFuture) {
    days.set(c.effectiveFrom, { base: c, work: [] });
  }
  for (const r of workRows) {
    const day = toDateLocalValue(r.effectiveAt);
    const entry = days.get(day) ?? { base: null, work: [] };
    entry.work.push(r);
    days.set(day, entry);
  }
  if (!days.size) return null;

  const fmt = (n: number) => formatNumber(n);
  const r = plan?.resolved;
  const nowWage = r?.wageType ?? 'none';
  const nowWorkOn = (r?.workRatesEnabled ?? plan?.workRatesEnabled) !== false;
  const nowAmount =
    nowWage === 'monthly' ? Number(r?.baseMonthly) || 0 : Number(r?.dailyRate) || 0;
  const modeText = (wage: string) =>
    wage === 'daily_fixed'
      ? t('compensationPlan.upcomingChange.modeFixed')
      : wage === 'daily'
        ? t('compensationPlan.upcomingChange.modeWorkDay')
        : t('compensationPlan.upcomingChange.modeMonthly');
  const structureLabel = (st: PayStructure | null) =>
    st === 'work_only'
      ? t('compensationPlan.payModeWorkOnly')
      : st === 'base_only'
        ? t('compensationPlan.payModeBaseOnly')
        : t('compensationPlan.payModeBaseAndWork');

  return (
    <div className="space-y-2">
      {[...days.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, entry]) => {
          const date = formatDateAbsolute(day);
          // O'zgarishdan KEYINGI holat — oddiy gaplar bilan tushuntirish
          // uchun. Ilgari faqat «Hisoblanadi → Yo'q» turardi: nima bo'lishi,
          // xodim nima olishi va kim o'zgartirgani aytilmasdi.
          const workDiffs = entry.work.flatMap((row) => visibleRateDiffs(row.changes));
          const model = workDiffs.find((d) => d.field === 'model');
          const nextWorkOn = model ? model.to !== 'off' : nowWorkOn;
          const nextWage = entry.base ? entry.base.to.wageType : nowWage;
          const nextAmount = entry.base ? entry.base.to.amount : nowAmount;
          const fromSt = resolvePayStructure({ wageType: nowWage, workRatesEnabled: nowWorkOn });
          const toSt = resolvePayStructure({ wageType: nextWage, workRatesEnabled: nextWorkOn });

          const lines: { icon: typeof Wallet; text: string; strong?: string }[] = [];
          if (fromSt !== toSt) {
            lines.push({
              icon: ArrowLeftRight,
              text: t('compensationPlan.upcomingChange.structure', {
                from: structureLabel(fromSt),
                to: structureLabel(toSt),
              }),
            });
          }
          if (nextWage !== 'none' && nextAmount > 0) {
            lines.push({
              icon: Wallet,
              text: entry.base
                ? t('compensationPlan.upcomingChange.baseNew', {
                    amount: formatMoney(nextAmount),
                    mode: modeText(nextWage),
                  })
                : t('compensationPlan.upcomingChange.baseSame', {
                    amount: formatMoney(nextAmount),
                    mode: modeText(nextWage),
                  }),
            });
          } else if (entry.base && nextWage === 'none') {
            lines.push({ icon: Wallet, text: t('compensationPlan.upcomingChange.baseOff', { date }) });
          }
          if (model) {
            lines.push({
              icon: Tags,
              text: nextWorkOn
                ? t('compensationPlan.upcomingChange.workStarts', { date })
                : t('compensationPlan.upcomingChange.workStops', { date }),
            });
          }
          for (const d of workDiffs) {
            if (d.field === 'model') continue;
            const parts = describeRateDiffParts(d, t, fmt);
            lines.push({
              icon: Tags,
              text: `${parts.label}${parts.sub ? ` (${parts.sub})` : ''}: ${parts.from ?? '—'} → `,
              strong: parts.to ?? '—',
            });
          }
          const byName = entry.base?.byName ?? null;
          const note = entry.base?.note?.trim() || null;

          return (
            <div
              key={day}
              className="rounded-2xl bg-amber-50/60 px-4 py-3.5 ring-1 ring-amber-200/70 dark:bg-amber-500/5 dark:ring-amber-500/20"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <CalendarClock className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {t('compensationPlan.upcomingChange.title', { date })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('compensationPlan.upcomingChange.untilThen')}
                  </p>
                </div>
                {canCancel && workerId ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 bg-card text-muted-foreground hover:border-destructive/40 hover:text-destructive"
                    onClick={() => setConfirmDay(day)}
                  >
                    <X className="size-3.5" />
                    {t('rateChange.pending.cancel')}
                  </Button>
                ) : null}
              </div>

              <ul className="mt-3 space-y-2 border-t border-amber-200/60 pt-3 dark:border-amber-500/15">
                {lines.map((line, i) => {
                  const Icon = line.icon;
                  return (
                    <li key={i} className="flex gap-2.5 text-sm leading-snug">
                      <Icon className="mt-0.5 size-4 shrink-0 text-amber-700/70 dark:text-amber-300/70" />
                      <span>
                        {line.text}
                        {line.strong ? <span className="font-semibold">{line.strong}</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {byName || note ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  {joinSentences([
                    byName ? t('compensationPlan.upcomingChange.by', { name: byName }) : null,
                    note ? t('compensationPlan.upcomingChange.note', { note }) : null,
                  ])}
                </p>
              ) : null}
            </div>
          );
        })}

      <ConfirmDialog
        open={!!confirmDay}
        onOpenChange={(open) => !open && setConfirmDay(null)}
        title={t('compensationPlan.upcomingChange.cancelTitle')}
        description={t('compensationPlan.upcomingChange.cancelDescription')}
        confirmLabel={t('rateChange.pending.cancel')}
        isLoading={cancel.isPending}
        onConfirm={() => {
          if (!confirmDay || !workerId) return;
          cancel.mutate(
            { workerId, day: confirmDay },
            { onSettled: () => setConfirmDay(null) },
          );
        }}
      />
    </div>
  );
}

