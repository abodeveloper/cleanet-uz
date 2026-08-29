import { CalendarDays, Lock, Users } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFinalizePayroll, usePayrollPreview } from '@/modules/payroll';
import {
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  DateField,
  Divider,
  EmptyState,
  ListRow,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';
import { toBusinessDateKey } from '~/lib/format-date';

/**
 * Ish haqi davrini yopish. Yopish — MAJBURIY hisoblash qadami: yopilmagan
 * summa xodim hisobiga tushmaydi va u pulini ololmaydi.
 *
 * Avval hisob-kitob ko'rsatiladi (preview), keyin tasdiq bilan yopiladi —
 * yopilgach o'zgartirish uchun bekor qilish kerak bo'ladi.
 */
export default function PayrollCloseScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();

  const monthStart = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, []);

  const [from, setFrom] = useState(() => toBusinessDateKey(monthStart));
  const [to, setTo] = useState(() => toBusinessDateKey(new Date()));
  const [confirmOpen, setConfirmOpen] = useState(false);

  const fromIso = `${from}T00:00:00`;
  const toIso = `${to}T23:59:59`;

  const preview = usePayrollPreview(fromIso, toIso, Boolean(from && to));
  const finalize = useFinalizePayroll();

  const rows = preview.data?.rows ?? [];
  const pending = preview.data?.pendingCompletion;

  return (
    <>
      <ScreenHeader
        title={t('payroll.close.title')}
        subtitle={t('payroll.close.leftoverHint')}
      />

      <Screen
        onRefresh={() => void preview.refetch()}
        refreshing={preview.isRefetching}
        footer={
          <Button
            label={t('payroll.close.finalize')}
            icon={Lock}
            size="lg"
            fullWidth
            haptic="medium"
            disabled={rows.length === 0}
            onPress={() => setConfirmOpen(true)}
          />
        }
      >
        <Card className="gap-3">
          <CardHeader
            title={t('payroll.close.from')}
            icon={CalendarDays}
          />
          <View className="flex-row gap-2">
            <View className="flex-1">
              <DateField
                label={t('common.dateFilter.from')}
                value={new Date(`${from}T12:00:00Z`)}
                onChange={(date) => setFrom(toBusinessDateKey(date))}
              />
            </View>
            <View className="flex-1">
              <DateField
                label={t('common.dateFilter.to')}
                value={new Date(`${to}T12:00:00Z`)}
                onChange={(date) => setTo(toBusinessDateKey(date))}
              />
            </View>
          </View>
        </Card>

        <Card>
          <Text variant="caption" tone="muted">
            {t('payroll.completedOnlyRule')}
          </Text>
        </Card>

        {preview.isLoading ? (
          <SkeletonList count={3} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t('payroll.close.empty')}
            description={t('payroll.empty.hint')}
          />
        ) : (
          <>
            <Card>
              <CardHeader title={t('payroll.summary.total')} icon={Lock} />
              <StatRow
                label={t('payroll.summary.total')}
                value={formatMoney(preview.data?.total ?? 0)}
                tone="primary"
              />
              <StatRow
                label={t('payroll.summary.workers')}
                value={formatNumber(preview.data?.workerCount ?? 0)}
              />
              <Text variant="caption" tone="muted">
                {t('payroll.summary.totalHint')}
              </Text>
            </Card>

            {pending && pending.orderCount > 0 ? (
              <Card tone="warning">
                <CardHeader title={t('payroll.completedOnlyTitle')} />
                <Text variant="body" tone="muted">
                  {t('payroll.close.pendingCompletion', {
                    orders: pending.orderCount,
                  })}
                </Text>
                <StatRow
                  label={t('dashboard.stats.orders')}
                  value={formatNumber(pending.orderCount)}
                />
              </Card>
            ) : null}

            <Card padded={false}>
              <View className="p-4 pb-2">
                <CardHeader title={t('nav.users')} icon={Users} />
              </View>
              {rows.map((row, index) => (
                <View key={row.workerId}>
                  {index > 0 ? <Divider /> : null}
                  <ListRow
                    title={row.workerName}
                    subtitle={`${labels.roles[row.role] ?? row.role} · ${formatNumber(row.workCount)}`}
                    showChevron={false}
                    right={
                      <Text variant="bodyStrong">
                        {formatMoney(row.earned)}
                      </Text>
                    }
                  />
                </View>
              ))}
            </Card>
          </>
        )}
      </Screen>

      <ConfirmSheet
        visible={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        loading={finalize.isPending}
        title={t('payroll.close.confirmTitle')}
        description={t('payroll.close.confirmDesc', {
          from: formatDate(`${from}T12:00:00Z`),
          to: formatDate(`${to}T12:00:00Z`),
          workers: preview.data?.workerCount ?? 0,
          total: formatMoney(preview.data?.total ?? 0),
        })}
        confirmLabel={t('payroll.close.finalize')}
        onConfirm={() =>
          finalize.mutate(
            { from: fromIso, to: toIso },
            { onSuccess: () => setConfirmOpen(false) },
          )
        }
      />
    </>
  );
}
