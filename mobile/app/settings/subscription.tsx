import { CalendarClock, PhoneCall, Receipt } from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';
import {
  useMySubscriptionInvoices,
  useSubscriptionStatus,
} from '@/modules/subscription';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  Divider,
  EmptyState,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useThemeColors } from '~/theme/ThemeProvider';

function openContact(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return;
  if (trimmed.startsWith('+') || /^\d+$/.test(trimmed.replace(/\s/g, ''))) {
    void Linking.openURL(`tel:${trimmed.replace(/\s/g, '')}`);
    return;
  }
  const handle = trimmed.replace(/^@/, '');
  if (/^[a-zA-Z0-9_]{3,}$/.test(handle)) {
    void Linking.openURL(`https://t.me/${handle}`);
    return;
  }
  void Linking.openURL(trimmed);
}

/**
 * Korxonaning o'z obunasi: muddat, holat va to'lov tarixi.
 */
export default function SubscriptionSettingsScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const colors = useThemeColors();
  const { formatDate, formatDateTime } = useFormatDate();

  const status = useSubscriptionStatus();
  const invoices = useMySubscriptionInvoices();

  const data = status.data;
  const contactItems = [
    {
      key: 'support',
      value: data?.contacts?.supportPhone,
      label: t('settings.platform.supportPhone'),
    },
    {
      key: 'sales',
      value: data?.contacts?.salesPhone,
      label: t('settings.platform.salesPhone'),
    },
    {
      key: 'telegram',
      value: data?.contacts?.contactTelegram,
      label: t('settings.platform.contactTelegram'),
    },
  ].filter((item) => Boolean(item.value?.trim()));

  return (
    <>
      <ScreenHeader
        title={t('subscription.tab')}
        subtitle={t('subscription.settings.contactHint')}
      />

      <Screen
        onRefresh={() => void status.refetch()}
        refreshing={status.isRefetching}
      >
        {status.isLoading ? (
          <SkeletonList count={3} />
        ) : !data ? (
          <EmptyState title={t('subscription.settings.loadFailed')} />
        ) : (
          <>
            <Card>
              <CardHeader
                title={t('common.fields.status')}
                icon={CalendarClock}
              />
              <View className="flex-row">
                <Badge
                  label={
                    labels.subscriptionStatuses.find(
                      (option) => option.value === data.status,
                    )?.label ?? data.status
                  }
                  tone={data.status === 'active' ? 'success' : 'warning'}
                />
              </View>
              <StatRow
                label={t('subscription.fields.expiresAt')}
                value={
                  data.expiresAt
                    ? formatDate(data.expiresAt)
                    : t('subscription.unlimited')
                }
              />
              {data.daysLeft !== null ? (
                <StatRow
                  label={t('subscription.fields.period')}
                  value={
                    data.daysLeft < 0
                      ? t('subscription.expiredAgo', {
                          days: Math.abs(data.daysLeft),
                        })
                      : t('subscription.daysLeft', { days: data.daysLeft })
                  }
                  tone={data.daysLeft < 0 ? 'destructive' : 'default'}
                />
              ) : null}
              <StatRow
                label={t('subscription.fields.startedAt')}
                value={data.startedAt ? formatDate(data.startedAt) : '—'}
              />
            </Card>

            {data.message ? (
              <Callout tone="warning" title={data.message} />
            ) : null}

            {contactItems.length > 0 ? (
              <Card>
                <CardHeader
                  title={t('subscription.settings.contactTitle')}
                  subtitle={t('subscription.settings.contactHint')}
                  icon={PhoneCall}
                />
                {contactItems.map((item) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="link"
                    onPress={() => openContact(item.value!)}
                    className="py-1.5 active:opacity-70"
                  >
                    <Text variant="caption" tone="muted">
                      {item.label}
                    </Text>
                    <Text
                      variant="bodyStrong"
                      style={{ color: colors.primary }}
                    >
                      {item.value}
                    </Text>
                  </Pressable>
                ))}
              </Card>
            ) : null}

            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader
                  title={t('subscription.detail.invoices')}
                  icon={Receipt}
                />
              </View>
              {(invoices.data ?? []).length === 0 ? (
                <View className="p-4">
                  <Text variant="body" tone="muted">
                    {t('subscription.detail.noInvoices')}
                  </Text>
                </View>
              ) : (
                (invoices.data ?? []).map((invoice, index) => (
                  <View key={invoice.id}>
                    {index > 0 ? <Divider /> : null}
                    <View className="gap-1 px-4 py-3">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text variant="bodyStrong" className="flex-1">
                          {formatDate(invoice.periodStart)} —{' '}
                          {formatDate(invoice.periodEnd)}
                        </Text>
                        <Text variant="bodyStrong">
                          {formatMoney(invoice.amount)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <Badge
                          label={t(`subscription.methods.${invoice.method}`)}
                        />
                        <Text variant="caption" tone="muted">
                          {invoice.paidAt
                            ? formatDateTime(invoice.paidAt)
                            : '—'}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
