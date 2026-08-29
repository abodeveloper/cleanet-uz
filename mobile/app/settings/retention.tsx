import { History } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import type { CompanySettingsFormData } from '@/modules/auth/schemas/auth.schema';
import {
  Button,
  Card,
  CardHeader,
  NumberField,
  Screen,
  ScreenHeader,
  SkeletonList,
} from '~/components/ui';
import { useCompanySettings } from '~/features/settings/use-company-settings';
import { useTranslation } from '~/i18n';

type RetentionDraft = {
  auditRetentionDays: string;
  orderHistoryRetentionDays: string;
};

function toDraft(values: CompanySettingsFormData): RetentionDraft {
  return {
    auditRetentionDays: values.auditRetentionDays,
    orderHistoryRetentionDays: values.orderHistoryRetentionDays,
  };
}

/**
 * Jurnallar va tarix saqlash muddati — ish jarayoni emas, ma'lumot saqlash.
 * Web'da «Ish qoidalari» tabida turadi; mobilda alohida ekran — tushunarliroq IA.
 */
export default function RetentionSettingsScreen() {
  const { t } = useTranslation();
  const { values, isLoading, isSaving, save, refetch, isRefetching } =
    useCompanySettings();

  const serverSnapshot = useMemo(
    () => (values ? JSON.stringify(toDraft(values)) : null),
    [values],
  );

  const [draft, setDraft] = useState<RetentionDraft | null>(null);
  const [loadedSnapshot, setLoadedSnapshot] = useState<string | null>(null);

  useEffect(() => {
    if (!values || !serverSnapshot) {
      setDraft(null);
      setLoadedSnapshot(null);
      return;
    }
    if (serverSnapshot === loadedSnapshot) return;
    setDraft(toDraft(values));
    setLoadedSnapshot(serverSnapshot);
  }, [values, serverSnapshot, loadedSnapshot]);

  const auditValue = Number(draft?.auditRetentionDays);
  const auditInvalid =
    !Number.isInteger(auditValue) || auditValue < 30 || auditValue > 3650;

  const orderValue = Number(draft?.orderHistoryRetentionDays || '0');
  const orderInvalid =
    !Number.isInteger(orderValue) || orderValue < 0 || orderValue > 3650;

  const canSave = Boolean(draft) && !isSaving && !auditInvalid && !orderInvalid;

  return (
    <>
      <ScreenHeader
        title={t('companies.overview.retentionTitle')}
        subtitle={t('companies.overview.retentionDescription')}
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
            loading={isSaving}
            disabled={!canSave}
            onPress={() => {
              if (!draft) return;
              save(
                {
                  auditRetentionDays: draft.auditRetentionDays,
                  orderHistoryRetentionDays:
                    draft.orderHistoryRetentionDays || '0',
                },
                {
                  onSuccess: () => {
                    setLoadedSnapshot(null);
                  },
                },
              );
            }}
          />
        }
      >
        {isLoading || !draft ? (
          <SkeletonList count={1} />
        ) : (
          <Card>
            <CardHeader
              title={t('settings.company.auditRetention.title')}
              subtitle={t('settings.company.auditRetention.description')}
              icon={History}
            />
            <NumberField
              label={t('settings.company.auditRetention.label')}
              hint={t('settings.company.auditRetention.hint')}
              value={draft.auditRetentionDays}
              onChangeValue={(value) =>
                setDraft((prev) =>
                  prev ? { ...prev, auditRetentionDays: value } : prev,
                )
              }
              error={
                auditInvalid
                  ? t('settings.company.auditRetention.hint')
                  : undefined
              }
            />
            <NumberField
              label={t('settings.company.orderHistoryRetention.label')}
              hint={t('settings.company.orderHistoryRetention.hint')}
              value={draft.orderHistoryRetentionDays}
              onChangeValue={(value) =>
                setDraft((prev) =>
                  prev
                    ? { ...prev, orderHistoryRetentionDays: value }
                    : prev,
                )
              }
              error={
                orderInvalid
                  ? t('settings.company.orderHistoryRetention.hint')
                  : undefined
              }
            />
          </Card>
        )}
      </Screen>
    </>
  );
}
