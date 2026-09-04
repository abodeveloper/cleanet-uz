import { BadgeCheck, CircleX, Clock3 } from 'lucide-react';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

function statusVariant(status: string): BadgeProps['variant'] {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'pending') return 'warning';
  return 'outline';
}

function StatusIcon({ status }: { status: string }) {
  if (status === 'approved') {
    return <BadgeCheck className="size-3 shrink-0" aria-hidden />;
  }
  if (status === 'rejected') {
    return <CircleX className="size-3 shrink-0" aria-hidden />;
  }
  if (status === 'pending') {
    return <Clock3 className="size-3 shrink-0" aria-hidden />;
  }
  return null;
}

export function WaiverRejectReasonNote({
  reason,
  className,
}: {
  reason: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const text = reason.trim();
  if (!text) return null;

  return (
    <div
      className={cn(
        'rounded-lg border border-red-200/90 bg-red-50/90 px-2.5 py-2 dark:border-red-900/45 dark:bg-red-950/35',
        className,
      )}
      title={text}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-red-800/80 dark:text-red-300/80">
        {t('waiverRequests.rejectReasonLabel')}
      </p>
      <p className="mt-0.5 text-xs leading-snug text-red-900/90 dark:text-red-200/90">
        {text}
      </p>
    </div>
  );
}

export function WaiverRequestStatusCell({
  status,
  rejectReason,
  className,
  showRejectNote = true,
}: {
  status: string;
  rejectReason?: string | null;
  className?: string;
  /** Rad sababini status ostida ko‘rsatish (jadval uchun). */
  showRejectNote?: boolean;
}) {
  const { t } = useTranslation();

  const label =
    status === 'approved'
      ? t('waiverRequests.statusApproved')
      : status === 'rejected'
        ? t('waiverRequests.statusRejected')
        : status === 'pending'
          ? t('waiverRequests.pending')
          : status;

  return (
    <div className={cn('min-w-[7.5rem]', className)}>
      <Badge
        variant={statusVariant(status)}
        className="gap-1 whitespace-nowrap font-medium"
      >
        <StatusIcon status={status} />
        {label}
      </Badge>

      {showRejectNote && status === 'rejected' && rejectReason?.trim() ? (
        <WaiverRejectReasonNote
          reason={rejectReason}
          className="mt-2 max-w-[16rem]"
        />
      ) : null}
    </div>
  );
}
