import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useAuthStore } from '../stores/auth-store';

export default function RootLayout() {
  const router = useRouter();
  const { token, hydrated, hydrate } = useAuthStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      router.replace('/login');
    }
  }, [hydrated, token, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="home" />
      <Stack.Screen name="scanner" />
      <Stack.Screen name="my-pay" />
      <Stack.Screen name="my-account" />
      <Stack.Screen name="my-stats" />
      <Stack.Screen name="my-reports" />
      <Stack.Screen name="settings" />
    </Stack>
  );
}
