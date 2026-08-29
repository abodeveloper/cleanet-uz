import Constants from 'expo-constants';
import { Platform, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Status bar / notch balandligi.
 *
 * 1) `useSafeAreaInsets().top` — asosiy manba (notch, Dynamic Island, gesture).
 * 2) `Constants.statusBarHeight` / `StatusBar.currentHeight` — SafeArea 0
 *    qaytarganda (Android edge-to-edge birinchi kadr, ba'zi qurilmalar).
 *
 * `Math.max` — eng katta qiymat olinadi, shunda kontent status bar ostiga
 * kirib ketmaydi. Web preview'da ham statusBarHeight ~0/24 bo'ladi, lekin
 * telefonda bu majburiy.
 */
export function useTopInset(): number {
  const insets = useSafeAreaInsets();
  const fallback =
    Platform.OS === 'android'
      ? (StatusBar.currentHeight ?? Constants.statusBarHeight ?? 0)
      : (Constants.statusBarHeight ?? 0);
  return Math.max(insets.top, fallback);
}
