import { View } from 'react-native';
import { Repeat } from 'lucide-react';
import {
  transferMinutesLeft,
  useAnswerTransfer,
  useMyTransfers,
  type OrderTransfer,
} from '@/modules/dispatch';
import { Button, Card, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Hamkasbdan kelgan / hamkasbga yuborilgan berish takliflari — vazifalar
 * tepasida, faqat bor bo'lsa (web `TransferRequestsCard` bilan bir xil).
 */
export function TransferRequestsCard() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { data } = useMyTransfers();
  const answer = useAnswerTransfer();
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];
  if (incoming.length === 0 && outgoing.length === 0) return null;

  const meta = (r: OrderTransfer) =>
    [r.customerName, t('dispatch.transfer.left', { minutes: transferMinutesLeft(r.expiresAt) })]
      .filter(Boolean)
      .join(' · ');

  return (
    <Card className="gap-3 p-3">
      {incoming.map((r) => (
        <View key={r.id} className="gap-2">
          <View className="flex-row items-start gap-3">
            <View className="size-9 items-center justify-center rounded-lg bg-primary/10">
              <Repeat size={16} color={colors.primary} />
            </View>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="bodyStrong">
                {t('dispatch.transfer.incoming', { name: r.fromName, n: r.orderNumber })}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={2}>
                {meta(r)}
              </Text>
              {r.note ? (
                <Text variant="caption" tone="muted">
                  «{r.note}»
                </Text>
              ) : null}
            </View>
          </View>
          <View className="flex-row gap-2">
            <View className="flex-1">
              <Button
                label={t('dispatch.transfer.reject')}
                variant="outline"
                size="sm"
                fullWidth
                disabled={answer.isPending}
                onPress={() => answer.mutate({ id: r.id, action: 'reject' })}
              />
            </View>
            <View className="flex-1">
              <Button
                label={t('dispatch.transfer.accept')}
                size="sm"
                fullWidth
                haptic="success"
                loading={answer.isPending}
                onPress={() => answer.mutate({ id: r.id, action: 'accept' })}
              />
            </View>
          </View>
        </View>
      ))}
      {outgoing.map((r) => (
        <View key={r.id} className="flex-row items-center gap-3">
          <View className="size-9 items-center justify-center rounded-lg bg-muted">
            <Repeat size={16} color={colors.mutedForeground} />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text variant="body">
              {t('dispatch.transfer.outgoing', { name: r.toName, n: r.orderNumber })}
            </Text>
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {meta(r)}
            </Text>
          </View>
          <Button
            label={t('dispatch.transfer.cancel')}
            variant="ghost"
            size="sm"
            disabled={answer.isPending}
            onPress={() => answer.mutate({ id: r.id, action: 'cancel' })}
          />
        </View>
      ))}
    </Card>
  );
}
