import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native';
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
  /** Oddiy toast matni (success/error). */
  message?: string;
  /** Bildirishnoma uslubi — sarlavha + qatorlar. */
  title?: string;
  lines?: string[];
  icon?: LucideIcon;
  /** Sarlavha oldidagi belgi (masalan shoshilinch — qizil AlertTriangle). */
  titleIcon?: LucideIcon;
  titleIconColor?: string;
  /** Berilsa, toast bosilganda dismiss o'rniga (yoki bilan) ishlaydi. */
  onPress?: () => void;
}

interface ToastState {
  items: ToastItem[];
  push: (item: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: string) => void;
}

const useToastStore = create<ToastState>((set) => ({
  items: [],
  push: (item) =>
    set((state) => {
      const key = item.title
        ? `${item.title}|${(item.lines ?? []).join('|')}`
        : (item.message ?? '');
      if (
        state.items.some((existing) => {
          const existingKey = existing.title
            ? `${existing.title}|${(existing.lines ?? []).join('|')}`
            : (existing.message ?? '');
          return existingKey === key;
        })
      ) {
        return state;
      }
      return {
        items: [
          ...state.items,
          {
            ...item,
            id: `${Date.now()}-${Math.random()}`,
          },
        ],
      };
    }),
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
    useToastStore.getState().push({
      tone: 'success',
      message: translate(key, params),
    });
  },
  info(key: string, params?: TranslationParams) {
    useToastStore.getState().push({
      tone: 'info',
      message: translate(key, params),
    });
  },
  warning(message: string) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    useToastStore.getState().push({ tone: 'warning', message });
  },
  /**
   * Real-vaqt bildirishnoma — sarlavha + tafsilot qatorlari (· emas).
   */
  notification(input: {
    title: string;
    lines?: string[];
    icon?: LucideIcon;
    /** Chap ikonka ohangi: jarima → error, ogohlantirish → warning. */
    tone?: ToastTone;
    titleIcon?: LucideIcon;
    titleIconColor?: string;
    onPress?: () => void;
  }) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    useToastStore.getState().push({
      tone: input.tone ?? 'info',
      title: input.title,
      lines: input.lines ?? [],
      icon: input.icon,
      titleIcon: input.titleIcon,
      titleIconColor: input.titleIconColor,
      onPress: input.onPress,
    });
  },
  /** @deprecated O‘rniga `notification` ishlating. */
  raw(title: string, body?: string | null, onPress?: () => void) {
    appToast.notification({
      title,
      lines: body
        ? body
            .split(' · ')
            .map((part) => part.trim())
            .filter(Boolean)
        : [],
      onPress,
    });
  },
  error(message: string) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    useToastStore.getState().push({ tone: 'error', message });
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
  const Icon = item.icon ?? TONE_ICON[item.tone];
  const isNotification = Boolean(item.title);

  const color = {
    success: colors.success,
    error: colors.destructive,
    warning: colors.warning,
    info: colors.info,
  }[item.tone];

  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), isNotification ? 5500 : 4000);
    return () => clearTimeout(timer);
  }, [dismiss, item.id, isNotification]);

  const label = item.title ?? item.message ?? '';

  return (
    <Animated.View
      entering={FadeInUp.springify().damping(18)}
      exiting={FadeOutUp.duration(180)}
      layout={LinearTransition}
    >
      <View
        style={shadow.overlay}
        className="overflow-visible rounded-2xl border border-border bg-card"
      >
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={label}
          onPress={() => {
            const action = item.onPress;
            dismiss(item.id);
            action?.();
          }}
          className="flex-row items-start gap-3 px-3.5 py-3.5 pr-10"
        >
          <View
            className="size-10 items-center justify-center rounded-full"
            style={{ backgroundColor: `${color}22` }}
          >
            <Icon size={20} color={color} />
          </View>
          <View className="min-w-0 flex-1 gap-1 pt-0.5">
            {item.title ? (
              <>
                <View className="flex-row items-start gap-1">
                  {item.titleIcon ? (
                    <item.titleIcon
                      size={14}
                      color={item.titleIconColor ?? colors.destructive}
                      style={{ marginTop: 2 }}
                    />
                  ) : null}
                  <Text variant="bodyStrong" className="flex-1">
                    {item.title}
                  </Text>
                </View>
                {(item.lines ?? []).map((line, i) => (
                  <Text key={i} variant="caption" tone="muted">
                    {line}
                  </Text>
                ))}
              </>
            ) : (
              <Text variant="body">{item.message}</Text>
            )}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translate('common.actions.close')}
          onPress={() => dismiss(item.id)}
          className="absolute -left-1.5 -top-1.5 size-6 items-center justify-center rounded-full border border-border bg-card"
          style={shadow.overlay}
        >
          <X size={12} color={colors.mutedForeground} />
        </Pressable>
      </View>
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
