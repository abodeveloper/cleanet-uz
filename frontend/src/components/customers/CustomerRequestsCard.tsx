import { Link } from 'react-router-dom';
import { CalendarClock, Inbox } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatOperatorCallReason } from '@/modules/follow-ups/operator-call-reasons';
import { useCustomerOrderRequests, type OrderRequest } from '@/modules/order-requests';
import { ClosedOutcome } from '@/components/order-requests/request-parts';

/**
 * Odamning qiziqish TARIXI — har murojaat: qachon, qayerdan, natija va
 * sababi. Odam bitta, murojaatlari ko'p: kuzda narx tufayli voz kechgan
 * odam bahorda qaytib kelishi shu yerda ko'rinadi.
 */
export function CustomerRequestsCard({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const { data, isLoading } = useCustomerOrderRequests(customerId);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t('customers.requests.title')}</CardTitle>
        <CardDescription>{t('customers.requests.description')}</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <LoadingState kind="data" />
        ) : !data?.length ? (
          <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Inbox className="size-4" />
            {t('customers.requests.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {data.map((r) => (
              <RequestRow key={r.id} request={r} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function RequestRow({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const reason = formatOperatorCallReason(
    request.deferReason,
    request.status === 'pending' ? request.note : null,
    t,
    'followUpDeferReasons',
  );
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {t(`orderRequests.sources.${request.source}`)}
        </p>
        <p className="text-xs text-muted-foreground">{formatDateTime(request.createdAt)}</p>
      </div>
      <div className="min-w-0 sm:max-w-[60%] sm:text-right">
        {request.status === 'pending' ? (
          <div className="space-y-1 text-sm">
            <p className="flex items-center gap-1.5 font-medium text-primary sm:justify-end">
              <CalendarClock className="size-4" />
              {request.callbackAt
                ? t('orderRequests.state.callbackShort', {
                    when: formatDateTime(request.callbackAt),
                  })
                : t('customers.requests.open')}
            </p>
            {reason ? (
              <p className="text-xs text-muted-foreground">
                {t('orderRequests.sourceCall.reason')}: {reason}
              </p>
            ) : null}
            <Button size="sm" variant="outline" asChild>
              <Link to={`/order-requests?id=${request.id}`}>{t('customers.requests.goToQueue')}</Link>
            </Button>
          </div>
        ) : (
          <ClosedOutcome request={request} />
        )}
      </div>
    </li>
  );
}
