import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Sessiya kalitini saqlash.
 *
 * Telefonda — Keychain / Keystore (`expo-secure-store`): token shifrlangan
 * joyda turadi. Web'da bu modul umuman yo'q (chaqirilsa ilova ishga
 * tushmaydi), shuning uchun u yerda `AsyncStorage` (localStorage) ishlatiladi.
 * Web faqat ichki ko'rish/tekshirish uchun — asosiy maqsad mobil.
 */
const isWeb = Platform.OS === 'web';

export async function getSecureItem(key: string): Promise<string | null> {
  if (isWeb) return AsyncStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}

export async function setSecureItem(
  key: string,
  value: string,
): Promise<void> {
  if (isWeb) {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (isWeb) {
    await AsyncStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
