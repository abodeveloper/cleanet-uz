import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check, Repeat } from 'lucide-react';
import {
  suggestionLine,
  useCreateTransfer,
  useTransferTargets,
  type DispatchLeg,
} from '@/modules/dispatch';
import { Avatar, Badge, Button, Callout, Sheet, Text, TextField } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Buyurtmani BOSHQA HAYDOVCHIGA berish — web `TransferOrderDialog` bilan bir
 * xil: faqat bugun ishdagilar, tavsiya tartibida; hamkasb qabul qilguncha
 * buyurtma beruvchida qoladi.
 */
export function TransferOrderSheet({
  visible,
  onClose,
  orderId,
  orderNumber,
  leg,
}: {
  visible: boolean;
  onClose: () => void;
  orderId: string;
  orderNumber: number;
  leg: DispatchLeg;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [toId, setToId] = useState('');
  const [note, setNote] = useState('');
  const targets = useTransferTargets(orderId, leg, visible);
  const close = () => {
    setToId('');
    setNote('');
    onClose();
  };
  const create = useCreateTransfer(close);
  const options = targets.data?.options ?? [];

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={`${t('dispatch.transfer.title')} — #${orderNumber}`}
      subtitle={t('dispatch.transfer.hint')}
    >
      <View className="gap-3 pb-2">
        {targets.isLoading ? (
          <Text variant="caption" tone="muted">
            {t('dispatch.suggest.loading')}
          </Text>
        ) : options.length === 0 ? (
          <Callout tone="info" title={t('dispatch.transfer.empty')} />
        ) : (
          options.map((o) => {
            const selected = toId === o.driverId;
            return (
              <Pressable
                key={o.driverId}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setToId(o.driverId)}
                className={
                  selected
                    ? 'min-h-14 flex-row items-center gap-3 rounded-xl border-2 border-primary bg-primary/5 px-3 py-2'
                    : 'min-h-14 flex-row items-center gap-3 rounded-xl border border-border px-3 py-2'
                }
              >
                <Avatar name={o.name} url={o.avatarUrl} size={36} />
                <View className="min-w-0 flex-1 gap-0.5">
                  <View className="flex-row items-center gap-2">
                    <Text variant="bodyStrong" numberOfLines={1} className="shrink">
                      {o.name}
                    </Text>
                    {o.best ? <Badge label={t('dispatch.suggest.best')} tone="success" /> : null}
                    {o.onRoute ? (
                      <Badge label={t('dispatch.suggest.onRoute')} tone="neutral" />
                    ) : null}
                  </View>
                  <Text variant="caption" tone="muted" numberOfLines={2}>
                    {suggestionLine(
                      t,
                      o,
                      (targets.data?.hasLocation ?? false) && !targets.data?.laterDay,
                      targets.data?.overdue,
                    )}
                  </Text>
                </View>
                {selected ? <Check size={18} color={colors.primary} /> : null}
              </Pressable>
            );
          })
        )}
        <TextField
          label={t('dispatch.transfer.note')}
          value={note}
          onChangeText={setNote}
          maxLength={300}
          multiline
        />
        <Button
          label={t('dispatch.transfer.submit')}
          icon={Repeat}
          fullWidth
          disabled={!toId}
          loading={create.isPending}
          onPress={() =>
            create.mutate({ orderId, leg, toDriverId: toId, note: note.trim() || undefined })
          }
        />
      </View>
    </Sheet>
  );
}
