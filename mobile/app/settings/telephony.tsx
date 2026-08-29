import * as Clipboard from 'expo-clipboard';
import { Copy, PhoneCall } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  useTelephonySettings,
  useUpdateTelephonySettings,
} from '@/modules/telephony';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Screen,
  ScreenHeader,
  SkeletonList,
  Switch,
  Text,
  TextField,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * IP telefoniya. Secret hech qachon qaytarilmaydi — bo'sh qoldirilsa
 * joriysi saqlanadi (backend shartnomasi).
 */
export default function TelephonyScreen() {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isRefetching } = useTelephonySettings(true);
  const update = useUpdateTelephonySettings();

  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!data) return;
    setApiKey(data.apiKey ?? '');
    setApiSecret('');
    setEnabled(data.enabled);
  }, [data]);

  return (
    <>
      <ScreenHeader
        title={t('settings.telephony.title')}
        subtitle={t('settings.telephony.description')}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <Button
            label={t('common.actions.save')}
            size="lg"
            fullWidth
            haptic="success"
            loading={update.isPending}
            disabled={!data}
            onPress={() =>
              update.mutate(
                {
                  provider: 'zadarma',
                  apiKey: apiKey.trim(),
                  apiSecret: apiSecret.trim() || undefined,
                  enabled,
                },
                {
                  onSuccess: () => appToast.success('settings.telephony.saved'),
                },
              )
            }
          />
        }
      >
        {isLoading ? (
          <SkeletonList count={2} />
        ) : (
          <>
            <Card>
              <CardHeader
                title={t('settings.telephony.provider')}
                subtitle={t('settings.telephony.providerHint')}
                icon={PhoneCall}
              />
              <TextField
                label={t('settings.telephony.apiKey')}
                placeholder={t('settings.telephony.apiKeyPlaceholder')}
                value={apiKey}
                onChangeText={setApiKey}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label={t('settings.telephony.apiSecret')}
                placeholder={t('settings.telephony.apiSecretPlaceholder')}
                hint={t('settings.telephony.apiSecretHint')}
                value={apiSecret}
                onChangeText={setApiSecret}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                suffix={
                  <Badge
                    label={
                      data?.hasApiSecret
                        ? t('settings.telephony.configured')
                        : t('settings.telephony.notConfigured')
                    }
                    tone={data?.hasApiSecret ? 'success' : 'neutral'}
                  />
                }
              />
              <View className="flex-row items-center justify-between py-1">
                <View className="flex-1 pr-3">
                  <Text variant="body">{t('settings.telephony.enabled')}</Text>
                  <Text variant="caption" tone="muted">
                    {t('settings.telephony.enabledHint')}
                  </Text>
                </View>
                <Switch value={enabled} onValueChange={setEnabled} />
              </View>
            </Card>

            <Card>
              <CardHeader
                title={t('settings.telephony.webhookTitle')}
                subtitle={t('settings.telephony.webhookHint')}
              />
              {data?.webhookUrl ? (
                <>
                  <Text variant="caption" numberOfLines={3}>
                    {data.webhookUrl}
                  </Text>
                  <Button
                    label={t('common.actions.copy')}
                    icon={Copy}
                    variant="outline"
                    size="sm"
                    onPress={() => {
                      void Clipboard.setStringAsync(data.webhookUrl ?? '');
                      appToast.success('settings.telephony.urlCopied');
                    }}
                  />
                </>
              ) : (
                <Text variant="body" tone="muted">
                  {t('settings.telephony.webhookNotReady')}
                </Text>
              )}
            </Card>

            <Card>
              <CardHeader title={t('settings.telephony.stepsTitle')} />
              {['step1', 'step2', 'step3', 'step4'].map((step, index) => (
                <Text key={step} variant="body" className="py-1">
                  {index + 1}. {t(`settings.telephony.${step}`)}
                </Text>
              ))}
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
