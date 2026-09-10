import { useMemo, useState } from 'react';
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
  SegmentedControl,
  SkeletonList,
  Text,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useAuthStore } from '~/stores/auth-store';

type View$ = 'mine' | 'all';

/**
 * «Tartib-qoidalar» — faqat O'QISH.
 *
 * Tahrir ATAYLAB mobilda yo'q: qo'llanma uzun matn, uni telefonda
 * yozish amalda ishlamaydi. Matnni rahbar kompyuterda yozadi, xodim esa
 * uni aynan shu yerda — ish joyida, qo'lidagi telefonda o'qiydi.
 */
export default function RulesScreen() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const [view, setView] = useState<View$>('mine');
  const { data, isLoading, refetch, isRefetching } = useRules();

  const sections = useMemo(() => data?.sections ?? [], [data]);
  const mine = useMemo(
    () =>
      role
        ? sections.filter((s) => s.roles.length === 0 || s.roles.includes(role))
        : sections,
    [sections, role],
  );

  const visible = view === 'mine' ? mine : sections;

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
            <SegmentedControl<View$>
              value={view}
              onChange={setView}
              options={[
                { value: 'mine', label: t('rules.views.mine'), count: mine.length },
                { value: 'all', label: t('rules.views.all'), count: sections.length },
              ]}
            />

            {visible.length === 0 ? (
              <EmptyState
                icon={BookMarked}
                title={t(view === 'mine' ? 'rules.emptyMine' : 'rules.empty')}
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
