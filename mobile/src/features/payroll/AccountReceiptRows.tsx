import { View } from 'react-native';
import { StatRow, Text } from '~/components/ui';
import { resources, useTranslation } from '~/i18n';
import { useLocaleStore } from '~/i18n/locale-store';
import { formatMoney, formatNumber } from '~/lib/format';
import {
  buildAccountReceipt,
  buildEarnedDetails,
  formatDayKeyRange,
  isWholeMonthRange,
  receiptLineEntries,
  type EarnedDetail,
  type EarnedSources,
} from '@/modules/payroll/account-receipt';

/** Tiyin kvitansiyada ishlatilmaydi — butun so'm. */
const money = (v: number) => formatMoney(Math.round(v));

/**
 * Xodim hisobining kvitansiyasi — web `AccountReceipt` bilan BIR XIL
 * qatorlar, natija va MANBALAR (`buildAccountReceipt`,
 * `buildEarnedDetails`, `receiptLineEntries`). «Ishlab topilgan» yolg'iz
 * turmaydi: ostida oklad/kunlik kunlar va bajarilgan ish, mukofot/jarima
 * ostida esa sana va izoh chiqadi.
 */
export function AccountReceiptRows({
  account,
}: {
  account: {
    earned: string;
    bonusTotal: string;
    penaltyTotal: string;
    pocketExpensesTotal?: string | null;
    paid: string;
    balance: string;
    earnedSources?: EarnedSources;
    transactions?: {
      id: string;
      kind: string;
      date: string;
      amount: string;
      note: string | null;
    }[];
  };
}) {
  const { t } = useTranslation();
  const locale = useLocaleStore((s) => s.locale);
  const months = resources[locale].date.months;
  const range = (from: string, to: string) =>
    formatDayKeyRange(from, to, months, locale === 'en');
  const receipt = buildAccountReceipt(account);
  const details = buildEarnedDetails(account.earnedSources);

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
        const month = months[m! - 1] ?? '';
        return {
          title: t('payroll.receipt.sources.sealed', {
            period: isWholeMonthRange(d.from, d.to)
              ? `${month.charAt(0).toLocaleUpperCase()}${month.slice(1)} ${y}`
              : range(d.from, d.to),
          }),
          meta: t('payroll.receipt.sources.sealedMeta'),
        };
      }
    }
  };

  return (
    <>
      {receipt.lines.map((line) => {
        const entries = receiptLineEntries(line.key, account.transactions);
        const subs =
          line.key === 'earned'
            ? details.map((d) => ({ ...detailLabel(d), amount: money(d.amount) }))
            : entries.shown.map((tx) => ({
                title: tx.note?.trim() || t(`payroll.accounts.${tx.kind}`),
                meta: range(tx.date.slice(0, 10), tx.date.slice(0, 10)),
                amount: money(Number(tx.amount)),
              }));
        return (
          <View key={line.key}>
            <StatRow
              label={t(`payroll.receipt.lines.${line.key}`)}
              value={`${line.sign < 0 ? '− ' : ''}${money(line.amount)}`}
              tone={line.key === 'penalty' ? 'destructive' : 'default'}
            />
            {subs.length > 0 || entries.more > 0 ? (
              <View className="mb-1 ml-3 gap-1.5 border-l border-border pl-3">
                {subs.map((s, i) => (
                  <View key={i} className="flex-row items-start justify-between gap-3">
                    <View className="min-w-0 flex-1">
                      <Text variant="caption">{s.title}</Text>
                      {s.meta ? (
                        <Text variant="caption" tone="muted">
                          {s.meta}
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="caption" tone="muted">
                      {s.amount}
                    </Text>
                  </View>
                ))}
                {entries.more > 0 ? (
                  <Text variant="caption" tone="muted">
                    {t('payroll.receipt.more', { count: entries.more })}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
      <StatRow
        label={t(`payroll.receipt.total.${receipt.outcome}`)}
        value={money(Math.abs(receipt.balance))}
        tone={receipt.outcome === 'worker_owes' ? 'destructive' : 'primary'}
      />
    </>
  );
}
