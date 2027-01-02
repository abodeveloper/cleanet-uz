import { CreditCard, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useRahmatIssueAction, useRahmatIssues } from '@/modules/company-click/rahmat';
import { useReconcileClickPayment, useUnresolvedClickPayments } from '@/modules/payments';

function IssueRow({
  orderId,
  orderNumber,
  customerName,
  amount,
  note,
  children,
}: {
  orderId: string;
  orderNumber: number | null;
  customerName?: string | null;
  amount: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border/60 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-medium">
          <Link to={`/orders/${orderId}`} className="text-primary hover:underline">
            №&nbsp;{orderNumber ?? '—'}
          </Link>
          <span className="tabular-nums">{formatMoney(amount)}</span>
        </p>
        {customerName ? <p className="text-sm text-muted-foreground">{customerName}</p> : null}
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Rahmat bilan mos kelmagan to'lovlar — bo'lmasa hech narsa chizilmaydi. */
export function RahmatIssues() {
  const { t } = useTranslation();
  const { data } = useRahmatIssues();
  const act = useRahmatIssueAction();
  if (!data?.length) return null;
  return (
    <Card>
      <SectionHeader
        icon={TriangleAlert}
        title={t('settings.companyRahmat.issuesTitle')}
        description={t('settings.companyRahmat.issuesDescription')}
      />
      <CardContent className="space-y-3">
        {data.map((row) => (
          <IssueRow key={row.paymentId} {...row} note={t(`settings.companyRahmat.${row.issue}`)}>
            {row.issue === 'unconfirmed' ? (
              <Button
                type="button"
                size="sm"
                disabled={act.isPending}
                onClick={() => act.mutate({ paymentId: row.paymentId, action: 'confirm' })}
              >
                {t('settings.companyRahmat.confirm')}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={act.isPending}
              onClick={() => act.mutate({ paymentId: row.paymentId, action: 'resolve' })}
            >
              {t('settings.companyRahmat.resolve')}
            </Button>
          </IssueRow>
        ))}
      </CardContent>
    </Card>
  );
}

/**
 * Boshlangan, lekin tasdig'i kelmagan Click to'lovlari. Bo'lmasa chizilmaydi;
 * ro'yxat OCHILMASA aytiladi — pul osilib turgan bo'lishi mumkin.
 */
export function ClickUnresolved() {
  const { t } = useTranslation();
  const unresolved = useUnresolvedClickPayments(true);
  const reconcile = useReconcileClickPayment();
  const failed = !unresolved.data && unresolved.isError;
  if (!failed && !unresolved.data?.length) return null;
  return (
    <Card>
      <SectionHeader
        icon={CreditCard}
        title={t('settings.companyClick.unresolvedTitle')}
        description={failed ? undefined : t('settings.companyClick.unresolvedDescription')}
      />
      <CardContent className="space-y-3">
        {failed ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">{t('settings.companyClick.unresolvedLoadError')}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={unresolved.isFetching}
              onClick={() => void unresolved.refetch()}
            >
              {t('readiness.retry')}
            </Button>
          </div>
        ) : null}
        {unresolved.data?.map((row) => (
          <IssueRow
            key={row.paymentId}
            orderId={row.orderId}
            orderNumber={row.orderNumber}
            customerName={row.customerName}
            amount={row.amount}
            note={
              row.clickTransId
                ? t('settings.companyClick.transaction', { id: row.clickTransId })
                : undefined
            }
          >
            {(
              [
                ['auto', 'reconcileAuto', 'secondary'],
                ['confirm', 'reconcileConfirm', 'default'],
                ['reject', 'reconcileReject', 'outline'],
              ] as const
            ).map(([action, label, variant]) => (
              <Button
                key={action}
                type="button"
                size="sm"
                variant={variant}
                disabled={reconcile.isPending}
                onClick={() => reconcile.mutate({ paymentId: row.paymentId, action })}
              >
                {t(`settings.companyClick.${label}`)}
              </Button>
            ))}
          </IssueRow>
        ))}
      </CardContent>
    </Card>
  );
}
