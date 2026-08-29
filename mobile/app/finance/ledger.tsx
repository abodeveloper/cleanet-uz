import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  RefreshCw,
  Wallet,
} from 'lucide-react-native';
import { View } from 'react-native';
import {
  useLedgerBalances,
  useLedgerRebuild,
  useLedgerReconcile,
} from '@/modules/reports';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  Divider,
  ListRow,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/** «Pul qoldiqlari» — hozir qancha va qayerda pul borligi (faqat rahbar). */
const MONEY_ACCOUNTS = ['cash', 'click', 'terminal', 'bank'];

export default function LedgerScreen() {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isRefetching } = useLedgerBalances();
  const rebuild = useLedgerRebuild();
  const reconcile = useLedgerReconcile();

  const balances = data ?? [];
  const money = balances.filter((row) => MONEY_ACCOUNTS.includes(row.account));
  const owed = balances.filter((row) => row.account === 'employee_payable');
  const total = money.reduce((sum, row) => sum + Number(row.balance || 0), 0);

  return (
    <>
      <ScreenHeader
        title={t('finance.ledger.title')}
        subtitle={t('finance.ledger.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={3} />
        ) : balances.length === 0 ? (
          <Card>
            <Text variant="body" tone="muted">
              {t('finance.ledger.empty')}
            </Text>
          </Card>
        ) : (
          <>
            <Card tone="primary">
              <Text variant="label" tone="muted">
                {t('finance.ledger.total')}
              </Text>
              <Text variant="display" tone="primary" adjustsFontSizeToFit numberOfLines={1}>
                {formatMoney(total)}
              </Text>
              <Text variant="caption" tone="muted">
                {t('finance.ledger.totalHint')}
              </Text>
            </Card>

            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader
                  title={t('finance.ledger.moneyTitle')}
                  icon={Banknote}
                />
              </View>
              {money.map((row, index) => (
                <View key={row.account}>
                  {index > 0 ? <Divider /> : null}
                  <ListRow
                    title={t(`finance.ledger.account.${row.account}`)}
                    showChevron={false}
                    right={
                      <Text variant="bodyStrong">
                        {formatMoney(row.balance)}
                      </Text>
                    }
                  />
                </View>
              ))}
            </Card>

            {owed.length > 0 ? (
              <Card padded={false}>
                <View className="p-4 pb-2">
                  <CardHeader
                    title={t('finance.ledger.owedTitle')}
                    subtitle={t('finance.ledger.owedNote')}
                    icon={Wallet}
                  />
                </View>
                {owed.map((row) => (
                  <ListRow
                    key={row.account}
                    title={t(`finance.ledger.account.${row.account}`)}
                    showChevron={false}
                    right={
                      <Text variant="bodyStrong" tone="destructive">
                        {formatMoney(row.balance)}
                      </Text>
                    }
                  />
                ))}
              </Card>
            ) : null}

            <Text variant="caption" tone="muted">
              {t('finance.ledger.reportsHint')}
            </Text>

            {/* Hisob to'g'riligi — jurnal va eski hisob mos kelyaptimi.
                Mos kelmasa raqamlarga ishonib bo'lmaydi, shuning uchun
                bu belgi qayta hisoblash tugmasi yonida turadi. */}
            {reconcile.data ? (
              <Callout
                tone={reconcile.data.ok ? 'success' : 'destructive'}
                icon={reconcile.data.ok ? CheckCircle2 : AlertTriangle}
                title={
                  reconcile.data.ok
                    ? t('finance.ledger.reconcileOk')
                    : t('finance.ledger.reconcileDrift')
                }
                description={
                  reconcile.data.ok
                    ? undefined
                    : reconcile.data.checks
                        .filter((check) => Number(check.diff) !== 0)
                        .map(
                          (check) =>
                            `${check.label}: ${formatMoney(check.diff)}`,
                        )
                        .join('\n')
                }
              />
            ) : null}

            <Button
              label={t('finance.ledger.rebuild')}
              icon={RefreshCw}
              variant="outline"
              fullWidth
              loading={rebuild.isPending}
              onPress={() => rebuild.mutate()}
            />
            <Text variant="caption" tone="muted">
              {t('finance.ledger.rebuildHint')}
            </Text>
          </>
        )}
      </Screen>
    </>
  );
}
