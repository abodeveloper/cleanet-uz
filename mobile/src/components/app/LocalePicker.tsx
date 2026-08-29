import * as Haptics from 'expo-haptics';
import { Pressable, View } from 'react-native';
import { Text } from '~/components/ui';
import { LOCALE_OPTIONS, useTranslation } from '~/i18n';
import type { Locale } from '~/i18n/types';
import { useSavePreference } from '~/lib/use-save-preference';
import { cn } from '~/lib/utils';

/**
 * Til tanlagich.
 *
 * - `compact` — oddiy yengil pillalar
 * - `onDark` — login fonidagi shaffof pillalar (oq matn)
 * - `panel` — sozlamalar: 2×2 ixcham grid
 */
export function LocalePicker({
  compact = true,
  variant,
}: {
  compact?: boolean;
  variant?: 'compact' | 'panel' | 'onDark';
}) {
  const { t, locale, setLocale } = useTranslation();
  const savePreference = useSavePreference();
  const mode =
    variant ?? (compact ? 'compact' : 'panel');

  const apply = (value: Locale) => {
    void Haptics.selectionAsync();
    setLocale(value);
    savePreference({ preferredLocale: value });
  };

  if (mode === 'panel') {
    const rows = [LOCALE_OPTIONS.slice(0, 2), LOCALE_OPTIONS.slice(2, 4)];

    return (
      <View className="gap-1.5">
        {rows.map((row) => (
          <View
            key={row.map((o) => o.value).join('-')}
            className="flex-row gap-1.5"
          >
            {row.map((option) => {
              const active = option.value === locale;
              const labelKey =
                option.value === 'uz-Latn'
                  ? 'locale.uzLatn'
                  : option.value === 'uz-Cyrl'
                    ? 'locale.uzCyrl'
                    : option.value === 'ru'
                      ? 'locale.ru'
                      : 'locale.en';

              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={t(labelKey)}
                  onPress={() => apply(option.value)}
                  className={cn(
                    'h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-lg px-2',
                    active ? 'bg-primary' : 'bg-muted',
                  )}
                >
                  <Text
                    variant="label"
                    className={
                      active ? 'text-primary-foreground' : 'text-foreground'
                    }
                  >
                    {option.short}
                  </Text>
                  <Text
                    variant="caption"
                    numberOfLines={1}
                    className={
                      active
                        ? 'text-primary-foreground/80'
                        : 'text-muted-foreground'
                    }
                  >
                    {t(labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    );
  }

  const onDark = mode === 'onDark';

  return (
    <View
      className={cn(
        'flex-row gap-1 rounded-full p-1',
        onDark
          ? 'border border-white/20 bg-white/10'
          : 'border border-border bg-card',
      )}
    >
      {LOCALE_OPTIONS.map((option) => {
        const active = option.value === locale;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => apply(option.value)}
            className={cn(
              'h-9 min-w-11 items-center justify-center rounded-full px-2.5',
              active && (onDark ? 'bg-white' : 'bg-primary'),
            )}
          >
            <Text
              variant="label"
              className={
                active
                  ? onDark
                    ? 'text-[#002a30]'
                    : 'text-primary-foreground'
                  : onDark
                    ? 'text-white/80'
                    : 'text-muted-foreground'
              }
            >
              {option.short}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
