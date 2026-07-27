import { Banknote, CreditCard, Smartphone, type LucideIcon } from 'lucide-react';
import { formatMoney, cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';

export type PendingPaymentAmounts = {
  cash?: number;
  click?: number;
  terminal?: number;
};

type MethodKey = keyof PendingPaymentAmounts;

const METHODS: {
  key: MethodKey;
  icon: LucideIcon;
  iconClass: string;
  chipClass: string;
}[] = [
  {
    key: 'cash',
    icon: Banknote,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    chipClass:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  {
    key: 'click',
    icon: Smartphone,
    iconClass: 'text-sky-600 dark:text-sky-400',
    chipClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  },
  {
    key: 'terminal',
    icon: CreditCard,
    iconClass: 'text-violet-600 dark:text-violet-400',
    chipClass:
      'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
  },
];

function methodLabelKey(key: MethodKey) {
  return `payment.${key}` as const;
}

/** Jadval/ustun uchun ixcham qatorlar (ikon + label + summa). */
export function PendingPaymentBreakdown({
  amounts,
  className,
  dense = false,
}: {
  amounts: PendingPaymentAmounts;
  className?: string;
  /** Jadval kataklari uchun biroz ixchamroq. */
  dense?: boolean;
}) {
  const { t } = useTranslation();
  const rows = METHODS.filter((m) => Number(amounts[m.key] ?? 0) > 0);

  if (rows.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div
      className={cn('space-y-1', dense ? 'min-w-[9rem]' : undefined, className)}
      title={t('orders.attention.hint')}
    >
      {!dense ? (
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          {t('orders.attention.title')}
        </p>
      ) : (
        <p className="text-[11px] font-medium uppercase tracking-wide text-amber-700/90 dark:text-amber-400/90">
          {t('orders.attention.title')}
        </p>
      )}
      <ul className="space-y-1">
        {rows.map(({ key, icon: Icon, chipClass }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-md',
                chipClass,
              )}
            >
              <Icon className="size-3" />
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {t(methodLabelKey(key))}
            </span>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
              {formatMoney(String(amounts[key] ?? 0))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Banner ichida to'lov qatorlari (ikon + matn). */
export function PendingPaymentBannerLines({
  amounts,
  cashExtra,
}: {
  amounts: PendingPaymentAmounts;
  /** Naqd qatori uchun qo'shimcha matn (masalan haydovchi ismi). */
  cashExtra?: string;
}) {
  const { t } = useTranslation();

  return (
    <ul className="space-y-1.5">
      {METHODS.map(({ key, icon: Icon, iconClass }) => {
        const amount = Number(amounts[key] ?? 0);
        if (amount <= 0) return null;

        const amountStr = formatMoney(String(amount));
        let text: string;
        if (key === 'cash') {
          text = cashExtra
            ? t('orderDetail.pendingHandover.cashLine', {
                driver: cashExtra,
                amount: amountStr,
              })
            : t('tasks.driver.deliveredPendingCashLine', { amount: amountStr });
        } else if (key === 'click') {
          text = t('tasks.driver.deliveredPendingClickLine', { amount: amountStr });
        } else {
          text = t('tasks.driver.deliveredPendingTerminalLine', { amount: amountStr });
        }

        return (
          <li key={key} className="flex items-start gap-2 text-sm">
            <Icon className={cn('mt-0.5 size-4 shrink-0', iconClass)} />
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
