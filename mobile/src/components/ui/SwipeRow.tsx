import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Text } from './Text';

export interface SwipeAction {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  tone?: 'primary' | 'success' | 'warning' | 'destructive';
}

/**
 * Qatorni chapga surganda chiqadigan tezkor amallar.
 *
 * Web jadvalidagi qator tugmalarining mobil ekvivalenti: kartaga uchta mayda
 * tugma tiqishdan afzal — barmoq uchun keng va ro'yxat toza qoladi.
 *
 * `react-native-gesture-handler/Swipeable` (eski, RN `Animated` ustida)
 * ataylab tanlangan: reanimated worklet'lariga bog'liq emas.
 */
export function SwipeRow({
  actions,
  children,
}: {
  actions: SwipeAction[];
  children: ReactNode;
}) {
  const colors = useThemeColors();
  const ref = useRef<Swipeable>(null);

  if (actions.length === 0) return <>{children}</>;

  const background = (tone: SwipeAction['tone']) =>
    tone === 'destructive'
      ? colors.destructive
      : tone === 'warning'
        ? colors.warning
        : tone === 'success'
          ? colors.success
          : colors.primary;

  const renderActions = (
    _progress: Animated.AnimatedInterpolation<number>,
    drag: Animated.AnimatedInterpolation<number>,
  ) => {
    const width = actions.length * 84;
    const translateX = drag.interpolate({
      inputRange: [-width, 0],
      outputRange: [0, width],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View
        style={{ transform: [{ translateX }] }}
        className="flex-row"
      >
        {actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              ref.current?.close();
              action.onPress();
            }}
            style={{ backgroundColor: background(action.tone), width: 80 }}
            className="ml-1 items-center justify-center gap-1 rounded-2xl active:opacity-80"
          >
            <action.icon size={20} color="#ffffff" />
            <Text
              variant="caption"
              numberOfLines={1}
              className="px-1 text-center text-white"
            >
              {action.label}
            </Text>
          </Pressable>
        ))}
      </Animated.View>
    );
  };

  return (
    <Swipeable
      ref={ref}
      renderRightActions={renderActions}
      overshootRight={false}
      friction={1.6}
      rightThreshold={32}
    >
      <View>{children}</View>
    </Swipeable>
  );
}
