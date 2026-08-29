import { useRouter } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cn } from '~/lib/utils';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';
import { IconButton } from './Button';
import { SafeTopSpacer } from './SafeTopSpacer';
import { Text } from './Text';

/**
 * Ekran sarlavhasi. Native stack header o'rniga o'zimizniki: mavzu ranglari,
 * o'zbekcha «ortga» tugmasi va o'ng tarafdagi amallar bir xil turadi.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  showBack = true,
  right,
  large = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  showBack?: boolean;
  right?: ReactNode;
  /** Ro'yxat ekranlari uchun katta sarlavha (iOS «large title» tuyg'usi). */
  large?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();

  const handleBack = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
  };

  const back = showBack ? (
    <IconButton
      icon={ChevronLeft}
      onPress={handleBack}
      accessibilityLabel={t('common.actions.back')}
    />
  ) : null;

  return (
    <View
      style={[
        shadow.bar,
        {
          backgroundColor: colors.card,
          borderBottomWidth: 0,
        },
      ]}
    >
      <SafeTopSpacer />
      <View className="min-h-13 flex-row items-center gap-1 px-2 py-2.5">
        {back ?? <View className="w-2" />}
        {/* Katta sarlavhada yuqori qator faqat tugmalar uchun — sarlavha
            pastda, keng joyda turadi. */}
        <View className="min-w-0 flex-1 pr-1">
          {large ? null : (
            <>
              <Text variant="subheading">{title}</Text>
              {subtitle ? (
                <Text variant="caption" tone="muted" className="mt-0.5 leading-4">
                  {subtitle}
                </Text>
              ) : null}
            </>
          )}
        </View>
        <View className="flex-row items-center gap-1">{right}</View>
      </View>
      {large ? (
        <View className={cn('pb-3 pr-4', showBack ? 'pl-4' : 'pl-4')}>
          <Text variant="title">{title}</Text>
          {subtitle ? (
            <Text variant="caption" tone="muted" className="mt-0.5 leading-4">
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export interface ScreenProps {
  children: ReactNode;
  /** `false` bo'lsa kontent o'zi scroll qiladi (FlashList va h.k.). */
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Pastda turadigan doimiy panel (asosiy amal tugmasi). */
  footer?: ReactNode;
  padded?: boolean;
  className?: string;
  contentClassName?: string;
}

/**
 * Ekran konteyneri: xavfsiz zona, klaviatura siljishi va pull-to-refresh
 * bir joyda. Har ekran o'zi hal qilsa — biri unutadi va xatolik chiqadi.
 */
export function Screen({
  children,
  scroll = true,
  onRefresh,
  refreshing = false,
  footer,
  padded = true,
  className,
  contentClassName,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();

  const body = scroll ? (
    <ScrollView
      className="flex-1"
      contentContainerClassName={cn(padded && 'gap-4 p-4', contentClassName)}
      // Oxirgi karta ekran chetiga yopishmasin. Panel bo'lsa u o'z
      // bo'shlig'ini o'zi beradi, shuning uchun bu yerda kamroq.
      contentContainerStyle={{ paddingBottom: footer ? 16 : insets.bottom + 28 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View className={cn('flex-1', padded && 'p-4')}>{children}</View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className={cn('flex-1 bg-background', className)}
    >
      {body}
      {footer ? (
        <View
          style={[shadow.float, { paddingBottom: insets.bottom || 12 }]}
          className="border-t border-divider bg-card px-4 pb-1 pt-3"
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const colors = useThemeColors();

  return (
    <View className="items-center justify-center gap-3 px-8 py-16">
      {Icon ? (
        <View className="h-16 w-16 items-center justify-center rounded-2xl bg-muted">
          <Icon size={28} color={colors.mutedForeground} />
        </View>
      ) : null}
      <Text variant="subheading" className="text-center">
        {title}
      </Text>
      {description ? (
        <Text variant="body" tone="muted" className="text-center leading-5">
          {description}
        </Text>
      ) : null}
      {action ? <View className="mt-2">{action}</View> : null}
    </View>
  );
}
