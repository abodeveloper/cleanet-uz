import { Droplets } from 'lucide-react-native';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { cn } from '~/lib/utils';

/**
 * SmartWash platforma logosi — web PlatformLogo bilan bir xil.
 * Tenant o'zgartira olmaydi.
 */
export function PlatformLogo({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const icon = Math.round(size * 0.5);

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
        <Droplets size={icon} color="#ffffff" strokeWidth={2.25} />
      </LinearGradient>
    </View>
  );
}
