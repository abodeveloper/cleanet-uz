import * as Device from 'expo-device';
import { Platform } from 'react-native';
import type { ClientDeviceInfo } from '@/modules/sessions/types';

/**
 * Kirishda serverga aytiladigan qurilma — «Faol qurilmalar» ro'yxatida
 * «iPhone 15 Pro» deb ko'rinsin. React Native brauzer User-Agent'ini
 * yubormaydi, shuning uchun nomni faqat ilova o'zi bera oladi.
 */
export function clientDevice(): ClientDeviceInfo {
  const clientPlatform = Platform.OS === 'ios' ? 'ios' : 'android';
  const deviceName = Device.modelName ?? undefined;
  return deviceName ? { clientPlatform, deviceName } : { clientPlatform };
}
