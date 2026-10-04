import { useRouter } from 'expo-router';
import { RotateCcw, Target, Trophy } from 'lucide-react-native';
import { useIncentiveProgress, type IncentiveProgress } from '@/modules/incentives';
import { hasRewashExposure, rewashLimitView, useMyRewash, type MyRewash } from '@/modules/payroll';
import { Card, ListRow, Text } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney, formatNumber } from '~/lib/format';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * Bosh sahifadagi «Bugun» kartasi — web `MyTodayCard` ko'zgusi: rag'bat va
 * qayta yuvishning bir qatorli xulosasi, batafsili «Natijalarim» da. Qayta
 * yuvish qatori faqat diqqat kerak bo'lganda; aytadigan gap bo'lmasa karta
 * umuman yo'q.
 */
export function MyTodayCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { formatDateAbsolute } = useFormatDate();
  const role = useCurrentRole();
  const { data: incentives } = useIncentiveProgress();
  const { data: rewash } = useMyRewash(hasRewashExposure(role));

  const mine = (incentives ?? []).filter((r) => r.eligible);
  const goal: IncentiveProgress | null = mine.find((r) => r.period === 'day') ?? mine[0] ?? null;
  const rw: MyRewash | null = rewash && (rewash.me.returns > 0 || rewash.pending) ? rewash : null;
  if (!goal && !rw) return null;

  let goalSub: string | null = null;
  if (goal) {
    const unit = goal.unit === 'sqm' ? 'm²' : t('myToday.orders');
    const team = goal.scope !== 'individual';
    const done = team ? goal.teamTotal : goal.self;
    goalSub = goal.next
      ? t(team ? 'myToday.goalTeam' : 'myToday.goalSelf', {
          done: formatNumber(done),
          goal: formatNumber(goal.next.threshold),
          unit,
          left: formatNumber(Math.max(0, goal.next.threshold - done)),
        })
      : t('myToday.goalTop');
  }
  let rwSub: string | null = null;
  let rwTone: 'warning' | 'destructive' = 'warning';
  if (rw) {
    const limit = rewashLimitView(rw.me.limit);
    if (limit?.tone === 'danger') rwTone = 'destructive';
    rwSub =
      rw.me.returns === 0 && rw.pending
        ? t('myToday.rewashPending', { date: formatDateAbsolute(rw.pending.effectiveFrom!) })
        : [t('myToday.rewashReturns', { count: rw.me.returns }), limit ? t(limit.key, limit.params) : null]
            .filter(Boolean)
            .join(' · ');
  }

  return (
    <Card>
      <Text variant="caption" tone="muted">
        {t('myToday.title')}
      </Text>
      {goal ? (
        <ListRow
          title={goal.name}
          subtitle={goalSub ?? undefined}
          icon={goal.reached ? Trophy : Target}
          iconTone={goal.reached ? 'success' : 'primary'}
          right={
            goal.selfEstimate > 0 ? (
              <Text variant="bodyStrong">{formatMoney(goal.selfEstimate)}</Text>
            ) : undefined
          }
          onPress={() => router.push('/my-work?view=incentives')}
        />
      ) : null}
      {rw ? (
        <ListRow
          title={t('myToday.rewashTitle')}
          subtitle={rwSub ?? undefined}
          icon={RotateCcw}
          iconTone={rwTone}
          right={rw.me.total > 0 ? <Text variant="bodyStrong">{formatMoney(rw.me.total)}</Text> : undefined}
          onPress={() => router.push('/my-work?view=rewash')}
        />
      ) : null}
    </Card>
  );
}
