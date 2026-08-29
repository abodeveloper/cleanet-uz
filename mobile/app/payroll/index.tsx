import { useRouter } from 'expo-router';
import { ChevronRight, HandCoins, Lock, Wallet } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { usePayrollList } from '@/modules/payroll';
import {
  Badge,
  Card,
  CardHeader,
  Divider,
  EmptyState,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Ish haqi davrlari. Davr yopish — MAJBURIY hisoblash qadami: yopilmagan
 * summa xodim hisobiga tushmaydi. Davr ustiga bosilsa kim qancha
 * ishlagani va yopilishni bekor qilish ochiladi.
 */
export default function PayrollScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDate } = useFormatDate();
  const colors = useThemeColors();
  const { data, isLoading, refetch, isRefetching } = usePayrollList();

  const list = data ?? [];

  return (
    <>
      <ScreenHeader
        title={t('payroll.title')}
        subtitle={t('payroll.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <Card onPress={() => router.push('/payroll/close')}>
          <CardHeader
            title={t('payroll.close.title')}
            subtitle={t('payroll.guide.step2Body')}
            icon={Lock}
          />
        </Card>

        <Card onPress={() => router.push('/payroll/accounts')}>
          <CardHeader
            title={t('nav.employeeAccounts')}
            subtitle={t('payroll.accounts.description')}
            icon={HandCoins}
          />
        </Card>

        {isLoading ? (
          <SkeletonList count={3} />
        ) : list.length === 0 ? (
          <EmptyState icon={Wallet} title={t('payroll.history.empty')} />
        ) : (
          <Card padded={false}>
            <View className="p-4 pb-2">
              <CardHeader title={t('payroll.history.title')} icon={Wallet} />
            </View>
            {list.map((row, index) => (
              <View key={row.id}>
                {index > 0 ? <Divider /> : null}
                {/* Davr sanasi to'liq ko'rinsin: summa va holat bilan
                    bitta qatorga tiqilganda «1 iyul 2026 — 27 iyul 20…»
                    bo'lib qirqilardi. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDate(row.periodFrom)} — ${formatDate(row.periodTo)}`}
                  onPress={() => router.push(`/payroll/${row.id}`)}
                  className="gap-1 px-4 py-3 active:bg-muted"
                >
                  <View className="flex-row items-center gap-2">
                    <Text variant="bodyStrong" className="flex-1">
                      {formatDate(row.periodFrom)} — {formatDate(row.periodTo)}
                    </Text>
                    <ChevronRight size={18} color={colors.mutedForeground} />
                  </View>
                  <View className="flex-row items-center justify-between gap-2">
                    <Text variant="caption" tone="muted">
                      {t('payroll.summary.workers')}: {row.workerCount}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      <Text variant="bodyStrong">
                        {formatMoney(row.totalAmount)}
                      </Text>
                      <Badge
                        label={
                          row.status === 'finalized'
                            ? t('payroll.history.finalized')
                            : row.status === 'voided'
                              ? t('payroll.history.voided')
                              : t('common.status.inactive')
                        }
                        tone={
                          row.status === 'finalized'
                            ? 'success'
                            : row.status === 'voided'
                              ? 'destructive'
                              : 'warning'
                        }
                      />
                    </View>
                  </View>
                </Pressable>
              </View>
            ))}
          </Card>
        )}
      </Screen>
    </>
  );
}
