import type { CompanySubscription } from '@/modules/subscription';
import type { CompanyUsage } from '@/modules/companies';

type T = (key: string, params?: Record<string, string | number>) => string;

export type SummaryTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

/**
 * Obuna holati — bitta katta javob («12 kun qoldi», «Muddatsiz») va uning
 * isboti (sana yoki izoh). Sarlavhadagi belgi va «Umumiy»dagi karta shu
 * yerdan oladi, ikkalasi bir xil gapirsin.
 */
export function subscriptionSummary(
  data: CompanySubscription,
  usage: CompanyUsage | undefined,
  t: T,
  formatDate: (value: string) => string,
  stateLabel: (state: string) => string,
): { headline: string; sub: string; tone: SummaryTone } {
  const { snapshot } = data;
  const isArchived = !data.isActive;
  const paidThroughAt = data.expiresAt ?? data.paidThroughAt;

  if (isArchived) {
    const days = usage?.daysArchived;
    const purge =
      days == null
        ? ''
        : usage?.canPurge
          ? t('companies.purge.ready', { days })
          : t('companies.purge.countdown', {
              days,
              left: (usage?.purgeAfterDays ?? 0) - days,
            });
    return {
      headline: stateLabel(snapshot.state),
      sub: [t('companies.archivedNotice'), purge].filter(Boolean).join(' '),
      tone: 'neutral',
    };
  }

  if (snapshot.isUnlimited) {
    return {
      headline: t('companies.detail.summary.unlimited'),
      sub: paidThroughAt
        ? t('companies.detail.summary.unlimitedSaved', { date: formatDate(paidThroughAt) })
        : t('companies.detail.summary.unlimitedSub'),
      tone: 'info',
    };
  }

  if (data.status === 'suspended') {
    return {
      headline: stateLabel(snapshot.state),
      sub:
        snapshot.frozenDaysLeft !== null && snapshot.frozenDaysLeft >= 0
          ? t('subscription.detail.frozenLine', { days: snapshot.frozenDaysLeft })
          : t('subscription.detail.frozenNoDays'),
      tone: 'warning',
    };
  }

  const tone: SummaryTone =
    (snapshot.daysLeft !== null && snapshot.daysLeft < 0) || snapshot.severity === 'critical'
      ? 'danger'
      : snapshot.severity === 'warning'
        ? 'warning'
        : 'success';

  if (!data.expiresAt || snapshot.daysLeft === null) {
    // Sana yo'q holatlar (bekor qilingan, sinov) — server izohi zaxira.
    return { headline: stateLabel(snapshot.state), sub: snapshot.message ?? '', tone };
  }

  return snapshot.daysLeft < 0
    ? {
        headline: t('subscription.expiredAgo', { days: Math.abs(snapshot.daysLeft) }),
        sub: t('companies.detail.summary.endedOn', { date: formatDate(data.expiresAt) }),
        tone,
      }
    : {
        headline: t('subscription.daysLeft', { days: snapshot.daysLeft }),
        sub: t('companies.detail.summary.endsOn', { date: formatDate(data.expiresAt) }),
        tone,
      };
}
