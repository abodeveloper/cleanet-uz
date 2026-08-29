import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { api } from '~/api/client';
import { resolveNotificationHref } from '~/features/notifications/notification-href';
import { useAuthStore } from '~/stores/auth-store';

/**
 * Ilova ochiq turganda ham xabar ko'rinsin: SSE toast'i faqat ilova
 * ichida ishlaydi, push esa tizim bannerida chiqadi. Ikkalasi bir vaqtda
 * chiqmasligi uchun ilova old planda bo'lganda banner ko'rsatilmaydi —
 * u yerda allaqachon toast bor.
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

async function registerDevice(): Promise<string | null> {
  // Simulyatorda push tokeni berilmaydi — bu xato emas.
  if (!Device.isDevice) return null;

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;

  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }

  if (status !== 'granted') return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'SmartWash',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#14d34b',
    });
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants.easConfig as { projectId?: string } | undefined)?.projectId;

  const tokenResult = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined,
  );

  return tokenResult.data;
}

/**
 * Push bildirishnomalar.
 *
 * Token har kirishda serverga yuboriladi (`POST /notifications/push-token`) —
 * shu bilan `last_seen_at` yangilanadi va boshqa xodim shu telefonga kirsa
 * token unga ko'chadi. Chiqishda esa token o'chiriladi, aks holda oldingi
 * xodimning xabarlari yangisining telefoniga tushib qolardi.
 *
 * Xabar bosilganda `data.orderId` bo'yicha buyurtmaga o'tiladi — bu yerda
 * `data` backenddagi bildirishnoma bilan bir xil shaklda keladi.
 */
export function usePushNotifications() {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const pushTokenRef = useRef<string | null>(null);
  /** Chiqishda DELETE uchun — store tozalanganda JWT yo'qoladi. */
  const lastAuthRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token) return;
    lastAuthRef.current = token;
    let cancelled = false;

    void (async () => {
      try {
        const pushToken = await registerDevice();
        if (!pushToken || cancelled) return;

        pushTokenRef.current = pushToken;
        await api.post('/notifications/push-token', {
          token: pushToken,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
        });
      } catch {
        // Push ishlamasa ham ilova ishlayveradi — xabar SSE va ro'yxatda bor.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Chiqish: push tokenni oxirgi JWT bilan o'chirish (store allaqachon bo'sh).
  useEffect(() => {
    if (token || !pushTokenRef.current) return;
    const stale = pushTokenRef.current;
    const auth = lastAuthRef.current;
    pushTokenRef.current = null;
    lastAuthRef.current = null;
    void api
      .delete('/notifications/push-token', {
        data: { token: stale },
        headers: auth ? { Authorization: `Bearer ${auth}` } : undefined,
      })
      .catch(() => undefined);
  }, [token]);

  useEffect(() => {
    const subscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as
          | { orderId?: string; customerId?: string; url?: string }
          | undefined;

        const href = resolveNotificationHref(data);
        if (href) {
          router.push(href as never);
        } else {
          router.push('/notifications');
        }
      });

    return () => subscription.remove();
  }, [router]);
}
