import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { IconButton } from './Button';
import { Text } from './Text';

/**
 * Mobil «modal» — pastdan chiqadigan varaq. Web'dagi Dialog o'rniga shu:
 * bosh barmoq yetadigan joyda ochiladi.
 *
 * **Nega RN `Modal`, `@gorhom/bottom-sheet` emas.** Gorhom varaqlari bu
 * ilovada umuman ochilmasdi: filtr, saralash, sana, forma varaqlari —
 * tugma bosilardi, holat o'zgarardi, lekin ekranda hech nima chiqmasdi.
 * `Select` shu sababdan allaqachon RN Modal'ga o'tkazilgan edi; endi butun
 * `Sheet` shunga o'tdi va barcha varaqlar bir xil yo'l bilan ishlaydi.
 *
 * Sudrab yopish yo'q. Fon bosilishi yopmaydi — faqat X / «Bekor qilish»
 * (forma to‘ldirilayotganda tasodifan yopilmasin). Android Back — X bilan bir xil.
 */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  snapPoints,
  scrollable = false,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /**
   * Balandlik ulushi (masalan `['90%']`) — birinchi qiymat ishlatiladi.
   * Berilmasa varaq mazmuniga qarab o'sadi, ekranning 72% igacha.
   */
  snapPoints?: (string | number)[];
  scrollable?: boolean;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();

  const maxHeight = resolveHeight(snapPoints, screenHeight);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View className="flex-1 justify-end bg-black/45">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={{
              maxHeight,
              backgroundColor: colors.card,
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              borderTopWidth: 1,
              borderTopColor: colors.divider,
            }}
          >
            {/* Tutqich chizig'i — varaq ekanini ko'rsatadi. */}
            <View className="items-center pt-2">
              <View
                style={{ backgroundColor: colors.border }}
                className="h-1 w-10 rounded-full"
              />
            </View>

            <View className="flex-row items-start gap-2 px-4 pb-3 pt-3">
              <View className="min-w-0 flex-1">
                {title ? <Text variant="heading">{title}</Text> : null}
                {subtitle ? (
                  <Text variant="caption" tone="muted">
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <IconButton
                icon={X}
                onPress={onClose}
                accessibilityLabel={t('common.actions.close')}
              />
            </View>

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              scrollEnabled={scrollable}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingTop: 0,
                paddingBottom: footer ? 12 : Math.max(insets.bottom, 16),
                gap: 12,
              }}
            >
              {children}
            </ScrollView>

            {footer ? (
              <View
                style={{ paddingBottom: Math.max(insets.bottom, 12) }}
                className="border-t border-divider px-4 pt-3"
              >
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/** `['90%']` → ekran balandligining 90% i; berilmasa 72%. */
function resolveHeight(
  snapPoints: (string | number)[] | undefined,
  screenHeight: number,
): number {
  const first = snapPoints?.[0];
  if (typeof first === 'number') return first;
  if (typeof first === 'string' && first.endsWith('%')) {
    const percent = Number(first.slice(0, -1));
    if (Number.isFinite(percent)) return (screenHeight * percent) / 100;
  }
  return screenHeight * 0.72;
}
