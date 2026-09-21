import { useState, type ComponentType } from 'react';
import {
  Briefcase,
  ChevronRight,
  Gift,
  HandCoins,
  ReceiptText,
  TriangleAlert,
} from 'lucide-react';
import { cn, formatMoney } from '@/lib/utils';
import { formatNumber } from '@/lib/number-format';
import { resources } from '@/i18n/resources';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMonthYear } from '@/lib/format-date';
import {
  buildAccountReceipt,
  buildEarnedDetails,
  formatDayKeyRange,
  isWholeMonthRange,
  receiptLineEntries,
  type AccountTransaction,
  type EarnedDetail,
  type EarnedSources,
  type ReceiptLineKey,
} from '@/modules/payroll';
import { WorkerPayBreakdownDialog } from '@/components/payroll/WorkerPayBreakdownDialog';

/** Tiyin kvitansiyada ishlatilmaydi — butun so'm. */
const money = (v: number) => formatMoney(Math.round(v));

const LINE_ICON: Record<ReceiptLineKey, ComponentType<{ className?: string }>> = {
  earned: Briefcase,
  bonus: Gift,
  penalty: TriangleAlert,
  pocketExpenses: ReceiptText,
  paid: HandCoins,
};

const LINE_TONE: Record<ReceiptLineKey, string> = {
  earned: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  bonus:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  penalty: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  pocketExpenses:
    'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  paid: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
};

/**
 * Xodim hisobining KVITANSIYASI: tepada bitta javob («Beriladi: …»),
 * ostida — bu raqam qayerdan chiqqani, qatorma-qator. Har qator o'z
 * MANBASINI ochadi: «Ishlab topilgan» — oklad/kunlik kunlar, bajarilgan
 * ish va muhrlangan oylar (`earnedSources`); mukofot, jarima, berilgan
 * pul — jurnal yozuvlari (sana · izoh). Ilgari «Ishlab topilgan: 298 333»
 * yolg'iz turardi va «bu pul qayerdan keldi?» degan savolga javob yo'q edi.
 * Mantiq `modules/payroll/account-receipt.ts` da (mobil ham shuni ishlatadi).
 */
export function AccountReceipt({
  account,
  selfView = false,
}: {
  account: {
    workerId?: string;
    workerName?: string;
    earned: string;
    bonusTotal: string;
    penaltyTotal: string;
    pocketExpensesTotal?: string | null;
    paid: string;
    balance: string;
    earnedSources?: EarnedSources;
    transactions?: AccountTransaction[];
  };
  /** Xodimning o'z sahifasi — matn «sizga» deb yoziladi. */
  selfView?: boolean;
}) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const receipt = buildAccountReceipt(account);
  const who = selfView ? 'self' : 'staff';
  const months = resources[locale].date.months;
  const range = (from: string, to: string) =>
    formatDayKeyRange(from, to, months, locale === 'en');

  const sources = account.earnedSources;
  const earnedDetails = buildEarnedDetails(sources);
  const openFrom = sources?.openFrom ?? null;
  const openTo = sources?.openTo ?? null;

  const headline =
    receipt.outcome === 'settled'
      ? t(`payroll.receipt.${who}.settled`)
      : receipt.outcome === 'company_owes'
        ? t(`payroll.receipt.${who}.companyOwes`)
        : t(`payroll.receipt.${who}.workerOwes`);

  const detailLabel = (d: EarnedDetail): { title: string; meta?: string } => {
    switch (d.kind) {
      case 'monthly':
        return {
          title: t('payroll.receipt.sources.monthly', { days: d.days }),
          meta: t('payroll.receipt.sources.monthlyMeta', {
            range: range(d.from, d.to),
            rate: money(d.rate),
          }),
        };
      case 'daily':
        return {
          title: t('payroll.receipt.sources.daily', {
            days: d.days,
            rate: money(d.rate),
          }),
          meta: range(d.from, d.to),
        };
      case 'work':
        return {
          title: t('payroll.receipt.sources.work'),
          meta:
            d.units
              .map((u) =>
                t(`payroll.receipt.units.${u.key}`, { n: formatNumber(u.value) }),
              )
              .join(' · ') || undefined,
        };
      case 'other':
        return { title: t('payroll.receipt.sources.other') };
      case 'sealed': {
        const [y, m] = d.from.split('-').map(Number);
        return {
          title: t('payroll.receipt.sources.sealed', {
            period: isWholeMonthRange(d.from, d.to)
              ? formatMonthYear(y!, m! - 1, locale)
              : range(d.from, d.to),
          }),
          meta: t('payroll.receipt.sources.sealedMeta'),
        };
      }
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-card)]">
      <div className="px-5 py-4">
        <p className="text-sm text-muted-foreground">{headline}</p>
        <p
          className={cn(
            'mt-1 text-3xl font-semibold tabular-nums tracking-tight',
            receipt.outcome === 'worker_owes' && 'text-red-600 dark:text-red-400',
          )}
        >
          {money(Math.abs(receipt.balance))}
        </p>
        {receipt.outcome === 'worker_owes' ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t(`payroll.receipt.${who}.workerOwesHint`)}
          </p>
        ) : null}
      </div>

      <div className="border-t border-border/50 px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('payroll.receipt.howTitle')}
          </p>
          {openFrom && openTo ? (
            <button
              type="button"
              onClick={() => setDetailsOpen(true)}
              className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
            >
              {t('payroll.receipt.details')}
              <ChevronRight className="size-3.5" />
            </button>
          ) : null}
        </div>

        <ul className="space-y-3">
          {receipt.lines.map((line) => {
            const Icon = LINE_ICON[line.key];
            const entries = receiptLineEntries(line.key, account.transactions);
            return (
              <li key={line.key}>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-lg',
                      LINE_TONE[line.key],
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-medium">
                    {t(`payroll.receipt.lines.${line.key}`)}
                  </span>
                  <span
                    className={cn(
                      'whitespace-nowrap text-sm font-semibold tabular-nums',
                      // Faqat jarima qizil: berilgan pul ham ayiriladi, lekin
                      // u muammo emas — qizil «nimadir noto'g'ri» deb o'qilardi.
                      line.key === 'penalty' && 'text-red-600 dark:text-red-400',
                    )}
                  >
                    {line.sign < 0 ? '− ' : ''}
                    {money(line.amount)}
                  </span>
                </div>

                {line.key === 'earned' ? (
                  <SubList>
                    {earnedDetails.length === 0 ? (
                      <SubRow
                        title={t('payroll.receipt.sources.none')}
                        meta={
                          openFrom && openTo ? range(openFrom, openTo) : undefined
                        }
                      />
                    ) : (
                      earnedDetails.map((d, i) => {
                        const label = detailLabel(d);
                        return (
                          <SubRow
                            key={`${d.kind}-${i}`}
                            title={label.title}
                            meta={label.meta}
                            amount={money(d.amount)}
                          />
                        );
                      })
                    )}
                  </SubList>
                ) : entries.shown.length > 0 ? (
                  <SubList>
                    {entries.shown.map((tx) => (
                      <SubRow
                        key={tx.id}
                        title={tx.note?.trim() || t(`payroll.accounts.${tx.kind}`)}
                        meta={range(tx.date.slice(0, 10), tx.date.slice(0, 10))}
                        amount={money(Number(tx.amount))}
                      />
                    ))}
                    {entries.more > 0 ? (
                      <li className="text-xs text-muted-foreground">
                        {t('payroll.receipt.more', { count: entries.more })}
                      </li>
                    ) : null}
                  </SubList>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-dashed border-border pt-3">
          <span className="text-sm font-semibold">
            {t(`payroll.receipt.total.${receipt.outcome}`)}
          </span>
          <span
            className={cn(
              'text-lg font-semibold tabular-nums',
              receipt.outcome === 'worker_owes' && 'text-red-600 dark:text-red-400',
            )}
          >
            {money(Math.abs(receipt.balance))}
          </span>
        </div>
      </div>

      {detailsOpen && openFrom && openTo ? (
        <WorkerPayBreakdownDialog
          open
          onOpenChange={setDetailsOpen}
          workerId={account.workerId}
          workerName={account.workerName}
          fromIso={openFrom}
          toIso={openTo}
          selfMode={selfView}
          hideAccountLink
          includePaid={false}
        />
      ) : null}
    </div>
  );
}

function SubList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="ml-[13px] mt-2 space-y-2 border-l border-border/70 pl-[26px]">
      {children}
    </ul>
  );
}

function SubRow({
  title,
  meta,
  amount,
}: {
  title: string;
  meta?: string;
  amount?: string;
}) {
  return (
    <li className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[13px] leading-snug text-foreground/85">{title}</p>
        {meta ? (
          <p className="text-xs leading-snug text-muted-foreground">{meta}</p>
        ) : null}
      </div>
      {amount ? (
        <span className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
          {amount}
        </span>
      ) : null}
    </li>
  );
}
