import { useTranslation } from '@/i18n';
import type { PromoAudience, PromoSmsCampaign, PromoSmsModeration } from '@/modules/promo-sms';

/** «Kimga» yorlig'i — ro'yxat, natija va qadamlarda bir xil. */
export function useAudienceLabel() {
  const { t } = useTranslation();
  return (a: PromoAudience) =>
    a.kind === 'inactive'
      ? t('smsCampaigns.inactiveLine', { days: a.days ?? 60 })
      : t(`smsCampaigns.audience.${a.kind}`);
}

export const CAMPAIGN_TONE: Record<PromoSmsCampaign['status'], 'muted' | 'warning' | 'success' | 'info'> = {
  scheduled: 'info',
  sending: 'info',
  sent: 'success',
  cancelled: 'warning',
};

export const MODERATION_TONE: Record<PromoSmsModeration | 'none', 'muted' | 'warning' | 'success' | 'danger'> = {
  none: 'muted',
  moderation: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export const SEND_ERRORS = ['by_owner', 'not_approved', 'text_changed', 'sms_off', 'no_recipients', 'eskiz_low', 'balance', 'send_failed'] as const;

export function Stat({ label, value, hint, warn }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-muted/50 p-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={warn ? 'text-xl font-bold tabular-nums text-destructive' : 'text-xl font-bold tabular-nums'}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
