import * as Haptics from 'expo-haptics';
import { Monitor, Moon, Sun } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useSavePreference } from '~/lib/use-save-preference';
import { cn } from '~/lib/utils';
import { useThemeColors, useThemeMode } from '~/theme/ThemeProvider';
import type { ThemeMode } from '~/theme/theme-store';

const MODES: {
  value: ThemeMode;
  icon: typeof Sun;
  labelKey: string;
}[] = [
  { value: 'light', icon: Sun, labelKey: 'theme.light' },
  { value: 'dark', icon: Moon, labelKey: 'theme.dark' },
  { value: 'system', icon: Monitor, labelKey: 'theme.system' },
];

/**
 * Mavzu tanlagich.
 * - `compact` — auth va boshqa ixcham joylar (faqat ikonka)
 * - `panel` — sozlamalar (ikonka + matn)
 */
export function ThemeModePicker({
  variant = 'panel',
}: {
  variant?: 'compact' | 'panel';
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { mode, setMode } = useThemeMode();
  const savePreference = useSavePreference();

  const apply = (value: ThemeMode) => {
    void Haptics.selectionAsync();
    setMode(value);
    savePreference({ themeMode: value });
  };

  if (variant === 'compact') {
    return (
      <View className="flex-row gap-0.5 rounded-full border border-border bg-card p-1">
        {MODES.map(({ value, icon: Icon, labelKey }) => {
          const active = mode === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(labelKey)}
              onPress={() => apply(value)}
              hitSlop={4}
              className={cn(
                'h-9 w-9 items-center justify-center rounded-full',
                active && 'bg-primary',
              )}
            >
              <Icon
                size={15}
                color={active ? colors.primaryForeground : colors.mutedForeground}
                strokeWidth={2}
              />
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View className="flex-row gap-1.5">
      {MODES.map(({ value, icon: Icon, labelKey }) => {
        const active = mode === value;
        return (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={t(labelKey)}
            onPress={() => apply(value)}
            className={cn(
              'h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg px-1.5',
              active ? 'bg-primary' : 'bg-muted',
            )}
          >
            <Icon
              size={15}
              color={active ? colors.primaryForeground : colors.mutedForeground}
            />
            <Text
              variant="caption"
              className={cn(
                'font-medium',
                active ? 'text-primary-foreground' : 'text-muted-foreground',
              )}
              numberOfLines={1}
            >
              {t(labelKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
