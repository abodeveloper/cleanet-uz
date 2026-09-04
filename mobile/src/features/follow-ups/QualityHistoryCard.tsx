import { ShoppingBag, Sparkles } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { CustomerSatisfaction, FollowUpHistoryItem } from '@/modules/follow-ups';
import { Badge, Card, Text } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';

function satisfactionLabel(
  satisfaction: CustomerSatisfaction | null,
  t: (key: string) => string,
) {
  if (satisfaction === 'satisfied') {
    return t('followUps.quality.feedback.results.satisfied');
  }
  if (satisfaction === 'neutral') {
    return t('followUps.quality.feedback.results.neutral');
  }
  if (satisfaction === 'dissatisfied') {
    return t('followUps.quality.feedback.results.dissatisfied');
  }
  return t('followUps.quality.feedback.results.unreachable');
}

function satisfactionTone(
  satisfaction: CustomerSatisfaction | null,
): 'success' | 'warning' | 'destructive' | 'neutral' {
  if (satisfaction === 'satisfied') return 'success';
  if (satisfaction === 'neutral') return 'warning';
  if (satisfaction === 'dissatisfied') return 'destructive';
  return 'neutral';
}

export function QualityHistoryCard({ item }: { item: FollowUpHistoryItem }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();

  if (!item.customer) return null;

  return (
    <Card contentClassName="gap-3">
      <View className="flex-row items-start gap-2.5">
        <View className="h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-950/50">
          <Sparkles size={18} color="#7c3aed" />
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Pressable onPress={() => router.push(`/customers/${item.customer!.id}`)}>
            <Text variant="subheading">{item.customer.fullName}</Text>
          </Pressable>
          <Text variant="caption" tone="muted">
            {item.customer.phoneNumber}
          </Text>
          <View className="flex-row flex-wrap gap-1.5 pt-0.5">
            <Badge
              label={satisfactionLabel(item.satisfaction, t)}
              tone={satisfactionTone(item.satisfaction)}
            />
            {item.hasComplaint && item.satisfaction !== 'dissatisfied' ? (
              <Badge
                label={t('followUps.quality.history.complaintBadge')}
                tone="destructive"
              />
            ) : null}
          </View>
        </View>
      </View>

      {item.order ? (
        <Pressable
          className="flex-row items-center gap-2 rounded-xl border border-border bg-muted/20 p-2.5"
          onPress={() => router.push(`/orders/${item.order!.id}`)}
        >
          <ShoppingBag size={14} color="#64748b" />
          <Text variant="caption" className="font-medium">
            {t('followUps.quality.orderLabel', {
              number: item.order.orderNumber,
            })}
          </Text>
        </Pressable>
      ) : null}

      <View className="gap-1">
        {item.completedAt ? (
          <Text variant="caption" tone="muted">
            {t('followUps.quality.history.completedAt', {
              date: formatDateTime(item.completedAt),
            })}
          </Text>
        ) : null}
        {item.operator ? (
          <Text variant="caption" tone="muted">
            {t('followUps.quality.history.operator', {
              name: item.operator.fullName,
            })}
          </Text>
        ) : null}
      </View>

      {item.outcomeNote ? (
        <View className="rounded-xl border border-violet-200 bg-violet-50/80 p-2.5 dark:border-violet-900/40 dark:bg-violet-950/20">
          <Text variant="caption" className="text-foreground/90">
            {item.outcomeNote}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}
