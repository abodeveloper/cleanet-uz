import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { cn } from '~/lib/utils';

/** Web `components/common/PlatformLogo.tsx` dagi belgi bilan bir xil shakl. */
const MARK_PATH =
  'M12 2.4C12 2.4 4.8 10.7 4.8 15.2C4.8 19.18 7.98 22.4 12 22.4C16.02 22.4 19.2 19.18 19.2 15.2C19.2 10.7 12 2.4 12 2.4ZM12 10.6L15.9 15.3L12 20L8.1 15.3Z';

/** Cleanet belgisi — «naqsh tomchisi». Rangi va o'lchami tashqaridan beriladi. */
export function BrandMark({
  size,
  color = '#14d34b',
}: {
  size: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="3 1.4 18 22">
      <Path d={MARK_PATH} fill={color} fillRule="evenodd" />
    </Svg>
  );
}

/**
 * Cleanet platforma logosi — web PlatformLogo bilan bir xil.
 * Tenant o'zgartira olmaydi.
 *
 * `tile` — gradientli plitka ichida oq belgi (to'q yoki rasmli fonda).
 * `bare` — plitkasiz belgi (toza fonda yengilroq ko'rinadi).
 * Ikkala variantda ham `size` TASHQI o'lchamni beradi.
 */
export function PlatformLogo({
  size = 40,
  className,
  variant = 'tile',
  color,
}: {
  size?: number;
  className?: string;
  variant?: 'tile' | 'bare';
  /** Faqat `bare` uchun — plitkada belgi doim oq. */
  color?: string;
}) {
  if (variant === 'bare') {
    return (
      <View
        className={cn('items-center justify-center', className)}
        style={{ width: size, height: size }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <BrandMark size={size} color={color} />
      </View>
    );
  }

  return (
    <View
      className={cn('overflow-hidden rounded-xl', className)}
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LinearGradient
        colors={['#14d34b', '#0f9f3f']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <BrandMark size={Math.round(size * 0.52)} color="#ffffff" />
      </LinearGradient>
    </View>
  );
}
