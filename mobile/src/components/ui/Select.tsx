import { Check, ChevronDown, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cn } from '~/lib/utils';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { IconButton } from './Button';
import { Field, SearchField } from './Input';
import { Text } from './Text';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

/**
 * Tanlov maydoni — pastdan chiqadigan ro'yxat (RN Modal).
 *
 * `animationType="slide"` butun Modalni (qora fon bilan) siljitadi — g'alati
 * miltillash. `fade` — fon va varaq birga silliq paydo bo'ladi.
 * Gorhom Sheet ichida ochilganda ham ishlaydi (ichma-ich sheet muammosi yo'q).
 */
export function Select<T extends string = string>({
  value,
  onChange,
  options,
  label,
  placeholder,
  error,
  hint,
  required,
  searchable,
  disabled,
  sheetTitle,
}: {
  value: T | null | undefined;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  label?: string;
  placeholder?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  searchable?: boolean;
  disabled?: boolean;
  sheetTitle?: string;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const emptyLabel = placeholder ?? t('common.actions.select');
  const [query, setQuery] = useState('');

  const selected = options.find((option) => option.value === value);
  const autoSearch = searchable ?? options.length > 8;
  const title = sheetTitle ?? label ?? emptyLabel;

  const filtered = useMemo(() => {
    if (!autoSearch || !query.trim()) return options;
    const needle = query.trim().toLowerCase();
    return options.filter((option) =>
      option.label.toLowerCase().includes(needle),
    );
  }, [autoSearch, options, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <Field label={label} error={error} hint={hint} required={required}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label ?? emptyLabel}
          accessibilityValue={{ text: selected?.label ?? emptyLabel }}
          disabled={disabled}
          onPress={() => setOpen(true)}
          className={cn(
            'min-h-12 flex-row items-center gap-2 rounded-xl border border-input bg-card px-3 py-2.5',
            error && 'border-destructive',
            disabled && 'bg-muted opacity-60',
          )}
        >
          <Text
            variant="body"
            tone={selected ? 'default' : 'muted'}
            className="min-w-0 shrink flex-1"
          >
            {selected?.label ?? emptyLabel}
          </Text>
          <ChevronDown size={18} color={colors.mutedForeground} />
        </Pressable>
      </Field>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
        statusBarTranslucent
      >
        <View className="flex-1 justify-end bg-black/45">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.actions.close')}
            className="absolute inset-0"
            onPress={close}
          />
          <View
            style={{
              maxHeight: screenHeight * 0.72,
              paddingBottom: Math.max(insets.bottom, 12),
              backgroundColor: colors.card,
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              borderTopWidth: 1,
              borderTopColor: colors.divider,
            }}
          >
            <View className="flex-row items-start gap-2 px-4 pb-3 pt-4">
              <View className="min-w-0 flex-1">
                <Text variant="heading">{title}</Text>
              </View>
              <IconButton
                icon={X}
                onPress={close}
                accessibilityLabel={t('common.actions.close')}
              />
            </View>

            {autoSearch ? (
              <View className="px-4 pb-3">
                <SearchField
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('common.search.placeholder')}
                />
              </View>
            ) : null}

            <ScrollView
              keyboardShouldPersistTaps="handled"
              bounces={filtered.length > 6}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingBottom: 8,
              }}
            >
              <View className="overflow-hidden rounded-xl border border-border">
                {filtered.map((option, index) => {
                  const isSelected = option.value === value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      disabled={option.disabled}
                      onPress={() => {
                        onChange(option.value);
                        close();
                      }}
                      style={({ pressed }) => ({
                        opacity: option.disabled ? 0.4 : 1,
                        backgroundColor: pressed
                          ? colors.muted
                          : isSelected
                            ? `${colors.primary}14`
                            : 'transparent',
                      })}
                      className={cn(
                        'min-h-13 flex-row items-center gap-3 px-4 py-3',
                        index > 0 && 'border-t border-divider',
                      )}
                    >
                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          variant="bodyStrong"
                          tone={isSelected ? 'primary' : 'default'}
                        >
                          {option.label}
                        </Text>
                        {option.description ? (
                          <Text variant="caption" tone="muted">
                            {option.description}
                          </Text>
                        ) : null}
                      </View>
                      {isSelected ? (
                        <Check size={18} color={colors.primary} />
                      ) : null}
                    </Pressable>
                  );
                })}
                {filtered.length === 0 ? (
                  <View className="p-4">
                    <Text variant="body" tone="muted" className="text-center">
                      {t('common.search.noResults')}
                    </Text>
                  </View>
                ) : null}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
