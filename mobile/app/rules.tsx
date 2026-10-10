import { useMemo } from 'react';
import { View } from 'react-native';
import { BookMarked } from 'lucide-react-native';
import { useRules } from '@/modules/rules';
import { RuleText } from '~/features/rules/RuleText';
import {
  Badge,
  Card,
  EmptyState,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * «Tartib-qoidalar» — faqat O'QISH.
 *
 * Tahrir ATAYLAB mobilda yo'q: qo'llanma uzun matn, uni telefonda
 * yozish amalda ishlamaydi. Matnni rahbar kompyuterda yozadi, xodim esa
 * uni aynan shu yerda — ish joyida, qo'lidagi telefonda o'qiydi.
 *
 * Bo'lim tanlovi YO'Q: server faqat umumiy va xodimning o'z roliga
 * tegishli qoidalarni yuboradi — boshqa rolning qoidasi unga kerak emas.
 */
export default function RulesScreen() {
  const { t } = useTranslation();
  const { data, isLoading, refetch, isRefetching } = useRules();

  const visible = useMemo(() => data?.sections ?? [], [data]);

  return (
    <>
      <ScreenHeader title={t('rules.title')} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        {isLoading ? (
          <SkeletonList count={4} />
        ) : data && !data.enabled ? (
          <EmptyState
            icon={BookMarked}
            title={t('rules.title')}
            description={t('rules.disabled')}
          />
        ) : (
          <>
            {visible.length === 0 ? (
              <EmptyState
                icon={BookMarked}
                title={t('rules.empty')}
              />
            ) : (
              visible.map((section) => (
                <Card key={section.key} className="gap-3">
                  <View className="gap-2">
                    <Text variant="heading">{section.title}</Text>
                    <View className="flex-row flex-wrap gap-1.5">
                      {section.roles.length === 0 ? (
                        <Badge tone="neutral" label={t('rules.forEveryone')} />
                      ) : (
                        section.roles.map((r) => (
                          <Badge key={r} tone="neutral" label={t(`roles.${r}`)} />
                        ))
                      )}
                    </View>
                  </View>
                  <RuleText body={section.body} />
                </Card>
              ))
            )}
          </>
        )}
      </Screen>
    </>
  );
}
