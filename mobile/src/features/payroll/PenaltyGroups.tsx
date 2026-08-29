import { TriangleAlert } from 'lucide-react-native';
import { View } from 'react-native';
import { groupPenaltyLines, type PayrollPenaltyLine } from '@/modules/payroll';
import { Badge, Card, CardHeader, Divider, Text } from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';

/**
 * Qayta yuvish jarimalari — qaysi buyurtma uchun, qancha va qaysi davrda.
 *
 * Xodim uchun bu «nega ish haqim kam» degan savolning javobi, shuning
 * uchun mobilda ham ochiq turadi. Guruhlash mantiqi web bilan ULASHILGAN
 * (`groupPenaltyLines`): yopilgan davrdagi summa qotgan, ochig'i esa
 * joriy sozlama bo'yicha o'zgarishi mumkin.
 */
export function PenaltyGroups({ lines }: { lines: PayrollPenaltyLine[] }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate, formatDateTime } = useFormatDate();

  const groups = groupPenaltyLines(lines);
  if (groups.length === 0) return null;

  return (
    <Card padded={false}>
      <View className="p-4 pb-2">
        <CardHeader
          title={t('payroll.penalties.title')}
          subtitle={t('payroll.penalties.hint')}
          icon={TriangleAlert}
          iconTone="destructive"
        />
      </View>

      {groups.map((group, index) => (
        <View key={group.key}>
          {index > 0 ? <Divider /> : null}
          <View className="gap-2 px-4 py-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text variant="bodyStrong" numberOfLines={1}>
                  {group.periodFrom && group.periodTo
                    ? t('payroll.penalties.periodRange', {
                        from: formatDate(group.periodFrom),
                        to: formatDate(group.periodTo),
                      })
                    : group.kind === 'closed'
                      ? t('payroll.penalties.closedPeriod')
                      : t('payroll.penalties.openPeriod')}
                </Text>
                <View className="flex-row">
                  <Badge
                    label={
                      group.kind === 'closed'
                        ? t('payroll.penalties.locked')
                        : t('payroll.penalties.currentSettings')
                    }
                    tone={group.kind === 'closed' ? 'neutral' : 'warning'}
                  />
                </View>
              </View>
              <Text variant="bodyStrong" tone="destructive">
                {group.totalAmount > 0
                  ? `−${formatMoney(group.totalAmount)}`
                  : '—'}
              </Text>
            </View>

            {group.lines.map((line) => (
              <View
                key={line.workLogId}
                className="flex-row items-start gap-2 border-t border-divider pt-2"
              >
                <View className="flex-1 gap-0.5">
                  <Text variant="body" numberOfLines={1}>
                    #{line.orderNumber} · {line.serviceName}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {formatDateTime(line.returnedAt)}
                    {line.category
                      ? ` · ${labels.rewashCategories[line.category] ?? line.category}`
                      : ''}
                  </Text>
                  {line.reason ? (
                    <Text variant="caption" tone="muted" numberOfLines={2}>
                      {line.reason}
                    </Text>
                  ) : null}
                </View>
                <Text variant="caption" tone="destructive">
                  −{formatMoney(line.amount)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Card>
  );
}
