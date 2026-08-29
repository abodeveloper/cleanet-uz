import * as Clipboard from 'expo-clipboard';
import { Phone, Send } from 'lucide-react-native';
import { Linking, View } from 'react-native';
import { useTranslation } from '~/i18n';
import { useSubscriptionBlockStore } from '~/stores/subscription-store';
import { Button, ListGroup, ListRow, Sheet, Text, appToast } from '~/components/ui';

/**
 * Obuna tugagani sababli amal to'xtaganda chiqadi (HTTP 402).
 * Oddiy xato toast'idan farqi — bu yerda «kimga murojaat qilaman» degan
 * savolga javob bor, aks holda xodim nima qilishni bilmay qoladi.
 */
export function SubscriptionBlockSheet() {
  const { t } = useTranslation();
  const block = useSubscriptionBlockStore((s) => s.block);
  const clear = useSubscriptionBlockStore((s) => s.clear);

  if (!block) return null;

  const phone = block.contacts.phone ?? block.contacts.supportPhone ?? null;
  const telegram =
    block.contacts.telegram ?? block.contacts.supportTelegram ?? null;

  return (
    <Sheet
      visible
      onClose={clear}
      title={t('subscription.blocked.title')}
      subtitle={block.message}
    >
      {phone || telegram ? (
        <ListGroup>
          {phone ? (
            <ListRow
              icon={Phone}
              iconTone="primary"
              title={phone}
              subtitle={t('common.actions.call')}
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
          {telegram ? (
            <ListRow
              icon={Send}
              iconTone="primary"
              title={telegram}
              subtitle="Telegram"
              onPress={() => {
                const handle = telegram.replace(/^@/, '');
                void Linking.openURL(`https://t.me/${handle}`).catch(() => {
                  void Clipboard.setStringAsync(telegram);
                  appToast.info('common.actions.copy');
                });
              }}
            />
          ) : null}
        </ListGroup>
      ) : (
        <View className="py-2">
          <Text variant="body" tone="muted">
            {block.message}
          </Text>
        </View>
      )}

      <Button
        label={t('common.actions.understood')}
        variant="primary"
        size="lg"
        fullWidth
        onPress={clear}
      />
    </Sheet>
  );
}
