import * as Haptics from 'expo-haptics';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  FadeInUp,
  FadeOutUp,
  LinearTransition,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { translate } from '~/i18n';
import type { TranslationParams } from '~/i18n/types';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';
import { Text } from './Text';

type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
  /** Berilsa, toast bosilganda dismiss o'rniga (yoki bilan) ishlaydi. */
  onPress?: () => void;
}

interface ToastState {
  items: ToastItem[];
  push: (tone: ToastTone, message: string, onPress?: () => void) => void;
  dismiss: (id: string) => void;
}

const useToastStore = create<ToastState>((set) => ({
  items: [],
  push: (tone, message, onPress) =>
    set((state) => ({
      // Bir xil xabar ketma-ket kelsa takrorlanmasin (mutatsiya qayta urinishi).
      items: state.items.some((item) => item.message === message)
        ? state.items
        : [
            ...state.items,
            {
              id: `${Date.now()}-${Math.random()}`,
              tone,
              message,
              onPress,
            },
          ],
    })),
  dismiss: (id) =>
    set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
}));

export function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return undefined;
}

/**
 * Xabar ko'rsatish — web `appToast` bilan bir xil API.
 * Muvaffaqiyat/xato haptik bilan quvvatlanadi: shovqinli sexda ekranga
 * qaramay ham amal o'tgani sezilsin.
 */
export const appToast = {
  success(key: string, params?: TranslationParams) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    useToastStore.getState().push('success', translate(key, params));
  },
  info(key: string, params?: TranslationParams) {
    useToastStore.getState().push('info', translate(key, params));
  },
  warning(message: string) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    useToastStore.getState().push('warning', message);
  },
  /** Tayyor matn (tarjima qilinmaydi) — masalan real vaqt bildirishnomasi. */
  raw(title: string, body?: string | null, onPress?: () => void) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    useToastStore
      .getState()
      .push('info', body ? `${title} — ${body}` : title, onPress);
  },
  error(message: string) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    useToastStore.getState().push('error', message);
  },
  fromError(error: unknown) {
    const message = getErrorMessage(error) ?? translate('toast.error.generic');
    appToast.error(message);
  },
};

const TONE_ICON = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

function ToastCard({ item }: { item: ToastItem }) {
  const colors = useThemeColors();
  const dismiss = useToastStore((s) => s.dismiss);
  const Icon = TONE_ICON[item.tone];

  const color = {
    success: colors.success,
    error: colors.destructive,
    warning: colors.warning,
    info: colors.info,
  }[item.tone];

  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), 4000);
    return () => clearTimeout(timer);
  }, [dismiss, item.id]);

  return (
    <Animated.View
      entering={FadeInUp.springify().damping(18)}
      exiting={FadeOutUp.duration(180)}
      layout={LinearTransition}
    >
      {/* Soya shaffof o'ramda emas, fon va burchak bor ko'rinishda:
          aks holda Android orqasiga qora to'rtburchak chizadi. */}
      <Pressable
        style={shadow.overlay}
        accessibilityRole="alert"
        accessibilityLabel={item.message}
        onPress={() => {
          const action = item.onPress;
          dismiss(item.id);
          action?.();
        }}
        className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
      >
        <Icon size={20} color={color} />
        <Text variant="body" className="flex-1">
          {item.message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** Root layout'da bir marta joylashtiriladi. */
export function ToastHost() {
  const items = useToastStore((s) => s.items);
  const insets = useSafeAreaInsets();

  if (items.length === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={{ top: insets.top + 8 }}
      className="absolute left-4 right-4 z-50 gap-2"
    >
      {items.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </View>
  );
}
