import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { RotateCcw } from 'lucide-react-native';
import {
  hasRewashExposure,
  rewashChargeNoteKey,
  rewashLimitView,
  rewashRuleSentence,
  useMyRewash,
} from '@/modules/payroll';
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  ListRow,
  ProgressBar,
  StatRow,
  Text,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useCurrentRole } from '~/stores/auth-store';

/**
 * Xodimning «Qayta yuvish» kartasi — web `MyRewashCard` ko'zgusi: shu oy
 * qancha qaytdi va ushlandi, limitdan qancha qoldi, qanday qoida ishlaydi
 * (kelgusi oydan o'zgarish bo'lsa — u ham). Faqat o'z ma'lumoti.
 */
export function MyRewashCard({ compact = false }: { compact?: boolean } = {}) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useLabels();
  const { formatMonth, formatDateAbsolute, formatDate } = useFormatDate();
  const role = useCurrentRole();
  const exposed = hasRewashExposure(role);
  const { data } = useMyRewash(exposed);
  if (!exposed || !data) return null;

  const [y, m] = data.month.split('-').map(Number);
  // «Hisobim» — bitta qator: shu oy qancha ushlangani; batafsil «Natijalarim» da.
  if (compact) {
    if (data.me.returns === 0) return null;
    return (
      <Card>
        <ListRow
          title={t('myRewash.compactTitle', { month: formatMonth(y!, m! - 1) })}
          subtitle={t('myRewash.compactSub', { count: data.me.returns })}
          icon={RotateCcw}
          iconTone="warning"
          right={<Text variant="bodyStrong">{formatMoney(data.me.total)}</Text>}
          onPress={() => router.push('/my-work?view=rewash')}
        />
      </Card>
    );
  }
  const sentence = rewashRuleSentence(data.rule);
  const limit = rewashLimitView(data.me.limit);
  const next = data.pending ? rewashRuleSentence(data.pending) : null;
  const quota = data.me.limit?.kind === 'window' ? data.me.limit : null;

  return (
    <Card>
      <CardHeader
        title={t('myRewash.title', { month: formatMonth(y!, m! - 1) })}
        subtitle={t('myRewash.subtitle')}
        icon={RotateCcw}
        iconTone="warning"
        right={
          limit ? (
            <Badge
              label={t(limit.key, limit.params)}
              tone={limit.tone === 'danger' ? 'destructive' : limit.tone === 'warning' ? 'warning' : 'neutral'}
            />
          ) : undefined
        }
      />
      <StatRow label={t('myRewash.returns')} value={String(data.me.returns)} />
      <StatRow
        label={t('myRewash.penalty')}
        value={data.me.penalty > 0 ? formatMoney(data.me.penalty) : '—'}
        tone={data.me.penalty > 0 ? 'destructive' : 'muted'}
      />
      <StatRow
        label={t('myRewash.payBack')}
        value={data.me.payBack > 0 ? formatMoney(data.me.payBack) : '—'}
        tone="muted"
      />
      {quota && quota.quota > 0 ? (
        <View className="gap-1.5">
          <ProgressBar
            value={Math.min(1, quota.used / quota.quota)}
            tone={quota.used > quota.quota ? 'destructive' : quota.used === quota.quota ? 'warning' : 'success'}
          />
          <Text variant="caption" tone="muted">
            {quota.used > quota.quota
              ? t('myRewash.quotaOver', { quota: quota.quota, over: quota.used - quota.quota, window: quota.window })
              : quota.remaining > 0
                ? t('myRewash.quotaLeft', { left: quota.remaining, quota: quota.quota, window: quota.window })
                : t('myRewash.quotaDone', { quota: quota.quota, window: quota.window })}
          </Text>
        </View>
      ) : null}
      <Callout
        tone="info"
        title={t('rewashPage.rule.current')}
        description={[
          t(sentence.key, sentence.params),
          data.rule.enabled ? formatMoney(data.rule.amount) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      {data.pending && next ? (
        <Callout
          tone="info"
          title={t('rewashPage.pending.bannerTitle')}
          description={t('rewashPage.pending.bannerText', {
            date: formatDateAbsolute(data.pending.effectiveFrom!),
            rule: t(next.key, next.params),
          })}
        />
      ) : null}
      {data.events.length ? (
        data.events.slice(0, 3).map((e) => {
          const c = e.charges[0];
          const note = c ? rewashChargeNoteKey(c.status) : null;
          return (
            <ListRow
              key={`${e.orderItemId}-${e.returnedAt}`}
              title={`${e.orderNumber != null ? `#${e.orderNumber}` : ''}${e.shortId ? ` · ${e.shortId}` : ''} · ${
                labels.rewashCategories[e.category || 'other'] ?? e.category
              }`}
              subtitle={[formatDate(e.returnedAt), note ? t(note) : null].filter(Boolean).join(' · ')}
              right={
                <Text variant="bodyStrong">
                  {c && c.penalty + c.payBack > 0 ? formatMoney(c.penalty + c.payBack) : '—'}
                </Text>
              }
              showChevron={false}
            />
          );
        })
      ) : (
        <Text variant="caption" tone="muted">
          {t('myRewash.empty')}
        </Text>
      )}
      <ListRow
        title={t('myRewash.openAccount')}
        onPress={() => router.push('/my-account?filter=penalty')}
      />
    </Card>
  );
}
