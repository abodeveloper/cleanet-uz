import 'react-native-reanimated';
import '../global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { SubscriptionBlockSheet } from '~/components/app/SubscriptionBlockSheet';
import { usePushNotifications } from '~/features/notifications/use-push-notifications';
// Fon vazifasi modul darajasida ro'yxatdan o'tishi shart (ilova yopiq bo'lganda ham).
import '~/features/tracking/driver-location-task';
import { useDriverTracking } from '~/features/tracking/use-driver-tracking';
import { VehiclePickNudge } from '~/features/vehicles/VehiclePickNudge';
import { useRealtimeStream } from '~/features/notifications/use-realtime-stream';
import { ToastHost } from '~/components/ui';
import { useLocaleStore } from '~/i18n/locale-store';
import { queryClient, setupAppStateFocus } from '~/lib/query-client';
import { useAuthStore } from '~/stores/auth-store';
import { PreferenceSync } from '~/features/settings/PreferenceSync';
import { useColorScheme, useThemeSync } from '~/theme/ThemeProvider';
import { useThemeStore } from '~/theme/theme-store';

void SplashScreen.preventAutoHideAsync();

/**
 * Sessiya darvozasi. Token yo'q bo'lsa faqat ochiq auth sahifalariga
 * (login, parol tiklash) ruxsat beradi.
 */
function useAuthGate(ready: boolean) {
  const router = useRouter();
  const segments = useSegments();
  const token = useAuthStore((s) => s.token);
  const hydrated = useAuthStore((s) => s.hydrated);

  useEffect(() => {
    if (!ready || !hydrated) return;

    const root = segments[0];
    const isPublicAuth = root === 'login' || root === 'password-reset';

    if (!token && !isPublicAuth) {
      router.replace('/login');
    } else if (token && isPublicAuth) {
      router.replace('/');
    }
  }, [ready, hydrated, token, segments, router]);
}

export default function RootLayout() {
  const hydrate = useAuthStore((s) => s.hydrate);
  const authHydrated = useAuthStore((s) => s.hydrated);
  const localeHydrated = useLocaleStore((s) => s.hydrated);
  const themeHydrated = useThemeStore((s) => s.hydrated);
  const scheme = useColorScheme();

  // Tailwind `font-*` klasslari shu qisqa nomlarga tayanadi (tailwind.config.js).
  const [fontsLoaded] = useFonts({
    Jakarta_400Regular: PlusJakartaSans_400Regular,
    Jakarta_500Medium: PlusJakartaSans_500Medium,
    Jakarta_600SemiBold: PlusJakartaSans_600SemiBold,
    Jakarta_700Bold: PlusJakartaSans_700Bold,
  });

  useThemeSync();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => setupAppStateFocus(), []);

  const ready =
    fontsLoaded && authHydrated && localeHydrated && themeHydrated;

  useAuthGate(ready);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
              contentStyle: { backgroundColor: 'transparent' },
            }}
          >
            <Stack.Screen name="login" options={{ animation: 'fade' }} />
            <Stack.Screen
              name="password-reset"
              options={{ animation: 'slide_from_right' }}
            />
            <Stack.Screen name="(tabs)" />
          </Stack>
          <RealtimeBridge />
          <PreferenceSync />
          <SubscriptionBlockSheet />
          <VehiclePickNudge />
          <ToastHost />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * SSE oqimi provayderlar ichida turishi kerak (react-query va toast'ga
 * murojaat qiladi), shuning uchun alohida ko'rinmas komponent.
 */
function RealtimeBridge() {
  useRealtimeStream();
  usePushNotifications();
  useDriverTracking();
  return null;
}
