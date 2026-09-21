import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { buildAccountReceipt } from '@/modules/payroll';

/**
 * Xodim hisobining KVITANSIYASI: tepada bitta javob («Beriladi: …»),
 * ostida — bu raqam qayerdan chiqqani, qatorma-qator. Mantiq
 * `modules/payroll/account-receipt.ts` da (mobil ham shuni ishlatadi).
 */
export function AccountReceipt({
  account,
  selfView = false,
}: {
  account: {
    earned: string;
    bonusTotal: string;
    penaltyTotal: string;
    pocketExpensesTotal?: string | null;
    paid: string;
    balance: string;
  };
  /** Xodimning o'z sahifasi — matn «sizga» deb yoziladi. */
  selfView?: boolean;
}) {
  const { t } = useTranslation();
  const receipt = buildAccountReceipt(account);
  const who = selfView ? 'self' : 'staff';

  const headline =
    receipt.outcome === 'settled'
      ? t(`payroll.receipt.${who}.settled`)
      : receipt.outcome === 'company_owes'
        ? t(`payroll.receipt.${who}.companyOwes`)
        : t(`payroll.receipt.${who}.workerOwes`);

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
          {formatMoney(Math.abs(receipt.balance))}
        </p>
        {receipt.outcome === 'worker_owes' ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t(`payroll.receipt.${who}.workerOwesHint`)}
          </p>
        ) : null}
      </div>

      <div className="border-t border-border/50 px-5 py-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          {t('payroll.receipt.howTitle')}
        </p>
        <dl className="space-y-1.5 text-sm">
          {receipt.lines.map((line) => (
            <div key={line.key} className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">
                {t(`payroll.receipt.lines.${line.key}`)}
              </dt>
              <dd
                className={cn(
                  'tabular-nums',
                  line.sign < 0 && 'text-red-600/90 dark:text-red-400/90',
                )}
              >
                {line.sign < 0 ? '− ' : ''}
                {formatMoney(line.amount)}
              </dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 border-t border-border/50 pt-2 font-semibold">
            <dt>{t(`payroll.receipt.total.${receipt.outcome}`)}</dt>
            <dd className="tabular-nums">
              {formatMoney(Math.abs(receipt.balance))}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
