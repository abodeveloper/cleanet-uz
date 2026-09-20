import { HandCoins, Receipt, Wallet } from 'lucide-react-native';
import { View } from 'react-native';
import { useMyAccount } from '@/modules/payroll';
import {
  Badge,
  Card,
  CardHeader,
  Divider,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/** Xodim hisobiga tushgan kredit turlari — qolganlari debet (to'lov). */
const CREDIT_KINDS = ['accrual', 'expense_due', 'bonus'];

/**
 * «Hisobim» — qoldiq va hisob jurnali. Faqat ko'rish: to'lov va tuzatishlarni
 * admin/kassir kiritadi, shuning uchun bu yerda amal tugmalari yo'q.
 */
export default function MyAccountScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const { data, isLoading, refetch, isRefetching } = useMyAccount();

  const balance = Number(data?.balance ?? 0);

  return (
    <>
      <ScreenHeader title={t('nav.myAccount')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <Card tone={balance > 0 ? 'primary' : 'default'}>
              <Text variant="label" tone="muted">
                {t('common.fields.remaining')}
              </Text>
              <Text
                variant="display"
                tone={balance > 0 ? 'primary' : 'default'}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {formatMoney(balance)}
              </Text>
              <Text variant="caption" tone="muted">
                {t('myReports.balanceHeroHint')}
              </Text>
            </Card>

            <Card>
              <CardHeader title={t('myReports.sectionAccount')} icon={Wallet} />
              <StatRow
                label={t('payBreakdown.accrualTitle')}
                value={formatMoney(data?.accrued ?? 0)}
              />
              <StatRow
                label={t('payroll.accounts.pending')}
                value={formatMoney(data?.pending ?? 0)}
              />
              <StatRow
                label={t('payBreakdown.paidReimbursement')}
                value={formatMoney(data?.reimbursable ?? 0)}
              />
              <StatRow
                label={t('common.fields.paid')}
                value={formatMoney(data?.paid ?? 0)}
                tone="success"
              />
              <Text variant="caption" tone="muted">
                {t('myReports.accountReadOnly')}
              </Text>
            </Card>

            {(data?.unreimbursedExpenses ?? []).length > 0 ? (
              <Card>
                <CardHeader title={t('nav.expenses')} icon={Receipt} />
                {(data?.unreimbursedExpenses ?? []).map((expense) => (
                  <StatRow
                    key={expense.id}
                    label={`${
                      labels.expenseCategories.find(
                        (category) => category.value === expense.category,
                      )?.label ?? expense.category
                    } · ${formatDate(expense.spentAt)}`}
                    value={formatMoney(expense.amount)}
                  />
                ))}
              </Card>
            ) : null}

            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader
                  title={t('myReports.sectionClosed')}
                  icon={HandCoins}
                />
              </View>
              {(data?.transactions ?? []).length === 0 ? (
                <View className="p-4">
                  <Text variant="body" tone="muted">
                    {t('myReports.closedEmpty')}
                  </Text>
                </View>
              ) : (
                (data?.transactions ?? []).map((transaction, index) => {
                  const isCredit = CREDIT_KINDS.includes(transaction.kind);
                  return (
                    <View key={transaction.id}>
                      {index > 0 ? <Divider /> : null}
                      <View className="flex-row items-start gap-3 px-4 py-3">
                        <View className="flex-1 gap-1">
                          <Text variant="bodyStrong">
                            {t(`payroll.accounts.${transaction.kind}`)}
                          </Text>
                          <Text variant="caption" tone="muted">
                            {formatDate(transaction.date)}
                          </Text>
                          {transaction.note ? (
                            <Text variant="caption" tone="muted">
                              {transaction.note}
                            </Text>
                          ) : null}
                        </View>
                        <Badge
                          label={`${isCredit ? '+' : '−'} ${formatMoney(
                            transaction.amount,
                          )}`}
                          tone={isCredit ? 'success' : 'neutral'}
                        />
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
