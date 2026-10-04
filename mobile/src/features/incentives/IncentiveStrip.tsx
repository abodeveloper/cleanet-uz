import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { goalSummary, useIncentiveProgress, type IncentiveProgress } from '@/modules/incentives';
import { Card, ProgressBar, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';

/**
 * Ish navbatidagi rag'bat lentasi — web `IncentiveStrip` ko'zgusi: har reja
 * bitta ixcham qator (nomi, summa, ingichka chiziq, qancha qolgani).
 * Navbat — xodimning asosiy ish joyi; to'liq kartalar uni ekrandan surib
 * yuborardi. Batafsili «Natijalarim → Rag'bat».
 */
export function IncentiveStrip({ metrics }: { metrics?: IncentiveProgress['metric'][] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data } = useIncentiveProgress();
  const rows = (data ?? []).filter((r) => r.eligible && (!metrics || metrics.includes(r.metric)));
  if (!rows.length) return null;
  return (
    <Card>
      {rows.map((p) => {
        const g = goalSummary(p);
        const unit = p.unit === 'sqm' ? 'm²' : t('myToday.orders');
        return (
          <Pressable
            key={p.ruleId}
            onPress={() => router.push('/my-work?view=incentives')}
            className="gap-1.5 active:opacity-70"
          >
            <View className="flex-row items-baseline justify-between gap-2">
              <Text variant="bodyStrong" numberOfLines={1} className="flex-1">
                {p.name}
              </Text>
              <Text variant="bodyStrong" tone={p.selfEstimate > 0 ? 'success' : 'muted'}>
                {formatMoney(p.selfEstimate)}
              </Text>
            </View>
            <ProgressBar value={g.ratio} tone={p.reached ? 'success' : 'primary'} />
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {g.next != null
                ? t(g.team ? 'myToday.goalTeam' : 'myToday.goalSelf', {
                    done: formatNumber(g.done),
                    goal: formatNumber(g.next),
                    unit,
                    left: formatNumber(g.left),
                  })
                : t('myToday.goalTop')}
            </Text>
          </Pressable>
        );
      })}
    </Card>
  );
}
