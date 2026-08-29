import { Stack } from 'expo-router';

/** Sozlamalar ichki sahifalari — ortga tugmasi ScreenHeader da. */
export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: 'transparent' },
      }}
    />
  );
}
