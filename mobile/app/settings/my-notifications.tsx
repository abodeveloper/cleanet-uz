import { BellRing } from 'lucide-react-native';
import { View } from 'react-native';
import {
  useMyNotificationPreferences,
  useUpdateMyNotificationPreferences,
} from '@/modules/notifications/hooks/useNotifications';
import type { MyNotificationPreferences } from '@/modules/notifications/types/notification.types';
import {
  WATCH_MODES,
  defaultWatchPreferences,
  isWatchLevelCustomized,
  nextWatchPreferences,
  watchMode,
} from '@/modules/notifications/watch-levels';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  ChoiceChips,
  Divider,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * «Mening bildirishnomalarim» — web «Sozlamalar» dagi tab bilan bir xil
 * ma'lumot. Telefon aynan shu yerda jiringlaydi, shuning uchun sozlama
 * mobilda ham bor (faqat o'qish emas).
 */
export default function MyNotificationsScreen() {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isRefetching } =
    useMyNotificationPreferences();
  const update = useUpdateMyNotificationPreferences();

  const save = (preferences: MyNotificationPreferences) =>
    update.mutate(preferences, {
      onSuccess: () => appToast.success('myNotifications.saved'),
    });

  const levels = data?.levels ?? [];
  const customized = levels.some(isWatchLevelCustomized);
  const modeOptions = WATCH_MODES.map((mode) => ({
    value: mode,
    label: t(`myNotifications.modes.${mode}`),
  }));

  return (
    <>
      <ScreenHeader
        title={t('myNotifications.title')}
        subtitle={t('myNotifications.description')}
      />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={3} />
        ) : (
          <>
            <Callout
              tone="info"
              title={t('myNotifications.alwaysTitle')}
              description={t('myNotifications.alwaysBody')}
            />

            <Card padded={false}>
              <View className="border-b border-divider px-4 py-3.5">
                <CardHeader title={t('myNotifications.tab')} icon={BellRing} />
              </View>
              {levels.map((level, index) => (
                <View key={level.key}>
                  {index > 0 ? <Divider /> : null}
                  <View className="gap-2.5 px-4 py-3.5">
                    <Text variant="bodyStrong">
                      {t(`myNotifications.levels.${level.key}.title`)}
                    </Text>
                    <Text variant="caption" tone="muted" className="leading-4">
                      {t(`myNotifications.levels.${level.key}.examples`)}
                    </Text>
                    <ChoiceChips
                      value={watchMode(level)}
                      options={modeOptions}
                      disabled={update.isPending}
                      onChange={(mode) =>
                        save(nextWatchPreferences(levels, level.key, mode))
                      }
                    />
                  </View>
                </View>
              ))}
            </Card>

            <Text variant="caption" tone="muted" className="px-1 leading-4">
              {t('myNotifications.modesHint')}
            </Text>

            {customized ? (
              <Button
                label={t('myNotifications.reset')}
                variant="outline"
                fullWidth
                disabled={update.isPending}
                onPress={() => save(defaultWatchPreferences(levels))}
              />
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}
