import { AlertTriangle } from 'lucide-react-native';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Text } from './Text';

/**
 * Tasdiqlash oynasi — web `ConfirmDialog` ning mobil ko'zgusi.
 * Modal `fade` — fon va varaq birga silliq ochiladi.
 */
export function ConfirmSheet({
  visible,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  loading = false,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={loading ? undefined : onClose}
      statusBarTranslucent
    >
      <View className="flex-1 justify-end bg-black/45">
        <View
          style={{
            paddingBottom: Math.max(insets.bottom, 16),
            backgroundColor: colors.card,
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            borderTopWidth: 1,
            borderTopColor: colors.divider,
            paddingHorizontal: 16,
            paddingTop: 20,
            gap: 12,
          }}
        >
          <View style={{ alignItems: 'center', gap: 12, paddingBottom: 8 }}>
            <View
              style={{
                height: 56,
                width: 56,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 16,
                backgroundColor: destructive
                  ? `${colors.destructive}26`
                  : `${colors.warning}26`,
              }}
            >
              <AlertTriangle
                size={26}
                color={destructive ? colors.destructive : colors.warning}
              />
            </View>
            <Text variant="heading" className="text-center">
              {title}
            </Text>
            {description ? (
              <Text variant="body" tone="muted" className="text-center">
                {description}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmLabel ?? t('common.actions.confirm')}
            disabled={loading}
            onPress={onConfirm}
            style={{
              height: 56,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: destructive
                ? colors.destructive
                : colors.primary,
              opacity: loading ? 0.45 : 1,
            }}
          >
            {loading ? (
              <ActivityIndicator
                color={
                  destructive
                    ? colors.destructiveForeground
                    : colors.primaryForeground
                }
              />
            ) : (
              <Text
                variant="bodyStrong"
                className={
                  destructive
                    ? 'text-destructive-foreground'
                    : 'text-primary-foreground'
                }
              >
                {confirmLabel ?? t('common.actions.confirm')}
              </Text>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cancelLabel ?? t('common.actions.cancel')}
            disabled={loading}
            onPress={onClose}
            style={{
              height: 56,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: loading ? 0.45 : 1,
            }}
          >
            <Text variant="bodyStrong">
              {cancelLabel ?? t('common.actions.cancel')}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
