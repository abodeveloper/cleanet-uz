import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageSquareText } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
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

/**
 * Holat yorlig'i: rahbar o'zi bekor qilgani — «Bekor qilindi» (kulrang, sababsiz);
 * tizim to'xtatgani — «To'xtatildi» + sabab. Ilgari ikkalasi «To'xtatildi»
 * edi va ostida «bekor qilindi» yozilardi — ikki xil gap bir narsa haqida.
 */
export function CampaignStatusBadge({ c, withReason = false }: { c: PromoSmsCampaign; withReason?: boolean }) {
  const { t } = useTranslation();
  if (c.status === 'cancelled' && (!c.error || c.error === 'by_owner')) {
    return <Badge variant="muted">{t('smsCampaigns.status.cancelledByOwner')}</Badge>;
  }
  const reason =
    c.status === 'cancelled' && c.error
      ? (SEND_ERRORS as readonly string[]).includes(c.error)
        ? c.error
        : 'other'
      : null;
  return (
    <>
      <Badge variant={CAMPAIGN_TONE[c.status]}>{t(`smsCampaigns.status.${c.status}`)}</Badge>
      {withReason && reason ? (
        <p className="mt-1 whitespace-normal text-xs text-muted-foreground">{t(`smsCampaigns.stopped.${reason}`)}</p>
      ) : null}
    </>
  );
}

export const SEND_ERRORS = ['by_owner', 'not_approved', 'text_changed', 'sms_off', 'subscription', 'no_recipients', 'eskiz_low', 'balance', 'send_failed'] as const;

export function Stat({
  label,
  value,
  hint,
  warn,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  warn?: boolean;
  /** Asosiy natija («Yetdi») — yagona yashil raqam. */
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 text-lg font-bold tabular-nums leading-tight sm:text-2xl sm:leading-none',
          warn ? 'text-destructive' : accent ? 'text-primary' : undefined,
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * SMS xabarnomaning ichki sahifalari (yangi jo'natma, natija) sarlavhasi —
 * asosiy sahifadagi `PageHeader` bilan BIR xil: kichik belgi, nom, yonida
 * holat, «Sahifa haqida»; tepada «← SMS xabarnoma». Owner 2026-12-06:
 * `DetailHeader` ning katta belgisi va boshqa joylashuvi «boshqacha ekan».
 */
export function PromoSmsSubHeader({
  title,
  adornment,
  description,
  action,
}: {
  title: string;
  adornment?: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <Link
        to="/promo-sms"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
        {t('smsCampaigns.back')}
      </Link>
      <PageHeader
        title={title}
        icon={MessageSquareText}
        titleAdornment={adornment}
        description={description}
        action={action}
      />
    </div>
  );
}
