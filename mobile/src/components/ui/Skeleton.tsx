import { useEffect } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { cn } from '~/lib/utils';

/**
 * Yuklanish holati spinner emas, skelet bilan ko'rsatiladi: ekran tuzilishi
 * darhol ko'rinadi va ma'lumot kelganda «sakrash» bo'lmaydi.
 */
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: ViewStyle;
}) {
  const opacity = useSharedValue(0.4);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.85, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[animatedStyle, style]}
      className={cn('rounded-lg bg-muted', className)}
    />
  );
}

export function SkeletonCard() {
  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-4">
      <View className="flex-row items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-lg" />
        <View className="flex-1 gap-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </View>
      </View>
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </View>
  );
}

export function SkeletonList({ count = 4 }: { count?: number }) {
  return (
    <View className="gap-3">
      {Array.from({ length: count }, (_, index) => (
        <SkeletonCard key={index} />
      ))}
    </View>
  );
}

export function SkeletonMetrics({ count = 4 }: { count?: number }) {
  const rows: number[][] = [];
  for (let i = 0; i < count; i += 2) {
    rows.push(
      Array.from({ length: Math.min(2, count - i) }, (_, j) => i + j),
    );
  }

  return (
    <View className="w-full gap-2.5">
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} className="w-full flex-row gap-2.5">
          {row.map((key) => (
            <View
              key={key}
              className="min-w-0 flex-1 gap-1.5 rounded-xl border border-border bg-card p-3"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </View>
          ))}
          {row.length === 1 ? <View className="min-w-0 flex-1" /> : null}
        </View>
      ))}
    </View>
  );
}
