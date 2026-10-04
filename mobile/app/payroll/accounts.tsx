import { useRouter } from 'expo-router';
import { HandCoins } from 'lucide-react-native';
import { View } from 'react-native';
import { useEmployeeAccounts } from '@/modules/payroll';
import {
  Card,
  CardHeader,
  Divider,
  EmptyState,
  ListRow,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useLabels, useTranslation, useFormatDate } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * Xodim hisoblari — kimga qancha to'lash kerak. Bu ekran faqat ko'rsatadi:
 * to'lov yozish ko'p maydonli amal, u web'da qoladi.
 */
export default function EmployeeAccountsScreen() {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const labels = useLabels();
  const router = useRouter();
  const { data, isLoading, refetch, isRefetching } = useEmployeeAccounts();

  const rows = data?.rows ?? [];

  return (
    <>
      <ScreenHeader
        title={t('nav.employeeAccounts')}
        subtitle={t('payroll.accounts.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <Card tone="primary">
          <Text variant="label" tone="muted">
            {t('payroll.accounts.totalOwed')}
          </Text>
          <Text variant="display" tone="primary" adjustsFontSizeToFit numberOfLines={1}>
            {formatMoney(data?.totalOwedToWorkers ?? 0)}
          </Text>
        </Card>

        {isLoading ? (
          <SkeletonList count={4} />
        ) : rows.length === 0 ? (
          <EmptyState icon={HandCoins} title={t('payroll.history.empty')} />
        ) : (
          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader title={t('nav.users')} icon={HandCoins} />
            </View>
            {rows.map((row, index) => (
              <View key={row.workerId}>
                {index > 0 ? <Divider /> : null}
                <ListRow
                  title={row.workerName}
                  subtitle={
                    // Ishdan ketgani — qoldiq yakuniy hisob (web bilan bir xil).
                    row.leftOn
                      ? `${labels.roles[row.role] ?? row.role} · ${t('users.employment.leftOn', {
                          date: formatDateAbsolute(row.leftOn),
                        })}`
                      : (labels.roles[row.role] ?? row.role)
                  }
                  onPress={() =>
                    router.push(`/payroll/accounts/${row.workerId}`)
                  }
                  right={
                    <Text
                      variant="bodyStrong"
                      tone={
                        Number(row.balance) > 0 ? 'destructive' : 'default'
                      }
                    >
                      {formatMoney(row.balance)}
                    </Text>
                  }
                />
              </View>
            ))}
          </Card>
        )}
      </Screen>
    </>
  );
}
