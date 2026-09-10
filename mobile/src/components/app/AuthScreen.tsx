import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LocalePicker } from '~/components/app/LocalePicker';
import { PlatformLogo } from '~/components/app/PlatformLogo';
import { ThemeModePicker } from '~/components/app/ThemeModePicker';
import { IconButton, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Auth ekranlari — mobil tizim foni va tokenlar.
 * Yuqori: ortga / tema. Til pastga — forma e'tibordan chetga tushmasin.
 */
export function AuthScreen({
  title,
  description,
  onBack,
  leading,
  children,
  footer,
  showBrand = true,
}: {
  title: string;
  description?: string;
  onBack?: () => void;
  leading?: ReactNode;
  children: ReactNode;
  /** Forma ostidagi yordamchi matn (masalan, «Tizimga kirish»). */
  footer?: ReactNode;
  showBrand?: boolean;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-background">
      {/* Yumshoq brend fon — marketing hero emas, faqat atmosfera. */}
      <View
        pointerEvents="none"
        className="absolute left-0 right-0 top-0 h-56 bg-primary/10"
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: insets.top + 4,
            paddingBottom: Math.max(insets.bottom, 16) + 16,
            paddingHorizontal: 20,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            className={
              onBack
                ? 'mb-5 flex-row items-center justify-between'
                : 'mb-5 flex-row items-center justify-end'
            }
          >
            {onBack ? (
              <IconButton
                icon={ChevronLeft}
                onPress={onBack}
                accessibilityLabel={t('common.actions.back')}
              />
            ) : null}
            <ThemeModePicker variant="compact" />
          </View>

          {showBrand ? (
            <View className="mb-8 items-center gap-2">
              <View className="h-16 w-16 items-center justify-center rounded-2xl bg-card border border-border">
                <PlatformLogo size={40} variant="bare" />
              </View>
              <Text variant="title" className="text-center" style={{ letterSpacing: -1 }}>
                {t('common.brand.shortName')}
              </Text>
              <Text variant="caption" tone="muted" className="text-center">
                {t('common.brand.tagline')}
              </Text>
            </View>
          ) : null}

          <View className="gap-5 rounded-2xl border border-border bg-card p-5">
            <View className="gap-1.5">
              {leading ? <View className="mb-1">{leading}</View> : null}
              <Text variant="heading">{title}</Text>
              {description ? (
                <Text variant="body" tone="muted" className="leading-5">
                  {description}
                </Text>
              ) : null}
            </View>

            {children}
          </View>

          {footer ? <View className="mt-6">{footer}</View> : null}

          <View className="mt-auto items-center gap-3 pt-10">
            <LocalePicker />
            <Text variant="caption" tone="muted" className="text-center">
              {t('common.brand.copyright')}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
