import { View } from 'react-native';
import { LocalePicker } from '~/components/app/LocalePicker';
import { ThemeModePicker } from '~/components/app/ThemeModePicker';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Sozlamalardagi «Ko'rinish» bloki — web PreferencesPanel bilan bir xil
 * mantiq, lekin mobil uchun ixchamroq balandlik.
 */
export function AppearancePanel() {
  const { t } = useTranslation();

  return (
    <View className="gap-4 p-4">
      <View className="gap-2">
        <Text variant="label" tone="muted">
          {t('theme.title')}
        </Text>
        <ThemeModePicker />
      </View>

      <View className="gap-2">
        <Text variant="label" tone="muted">
          {t('locale.title')}
        </Text>
        <LocalePicker variant="panel" />
      </View>
    </View>
  );
}
