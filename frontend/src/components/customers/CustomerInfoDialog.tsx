import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatCustomerSource } from '@/lib/customer-display';
import { buildMapLink } from '@/lib/map-utils';
import { useCustomerLocationHistory, type Customer } from '@/modules/customers';

/**
 * Kam kerak bo'ladigan ma'lumot «⋯» ichida (maket, 2026-12-25): manba,
 * roziliklar, sanalar va joylashuv tarixi. Ilgari ular sahifaning o'rtasida
 * turib, manzil va bonusni pastga surardi.
 */
export function CustomerInfoDialog({
  customer,
  onClose,
}: {
  customer: Customer;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { data: history = [] } = useCustomerLocationHistory(customer.id);
  const yesNo = (at: string | null | undefined) =>
    at ? t('customers.info.given', { date: formatDate(at) }) : t('customers.info.notGiven');
  const rows: [string, React.ReactNode][] = [
    [t('customers.fields.source'), formatCustomerSource(customer, t)],
    [
      t('customers.fields.segment'),
      customer.segment ? (
        <CustomerSegmentBadge key="s" segment={customer.segment} />
      ) : (
        t('customerSegment.none')
      ),
    ],
    [t('customers.info.pdConsent'), yesNo(customer.pdConsentAt)],
    [
      t('customers.info.promoSms'),
      customer.smsOptOut ? t('customers.smsOptOut.label') : yesNo(customer.promoSmsConsentAt),
    ],
    [t('customers.detail.registeredAt'), formatDate(customer.createdAt)],
    [t('customers.detail.updatedAt'), formatDateTime(customer.updatedAt)],
  ];
  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('customers.info.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="grid gap-5">
          <dl className="divide-y divide-border/60 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <section>
            <h3 className="text-sm font-semibold">{t('customers.locationHistory.title')}</h3>
            {history.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {t('customers.locationHistory.empty')}
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {history.map((row) => (
                  <li key={row.id} className="flex items-start gap-3 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {row.actorName ??
                          t(
                            row.source === 'erp'
                              ? 'customers.locationHistory.unknownStaff'
                              : 'customers.locationHistory.customerSelf',
                          )}
                        {row.actorRole ? (
                          <span className="font-normal text-muted-foreground">
                            {', '}
                            {t(`roles.${row.actorRole}`)}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t(`customers.locationSource.${row.source}`)}
                        {', '}
                        {formatDateTime(row.createdAt)}
                      </p>
                    </div>
                    <a
                      href={buildMapLink(Number(row.locationLat), Number(row.locationLng))}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 font-medium text-emerald-800 hover:underline dark:text-emerald-300"
                    >
                      {t('customers.location.openInMaps')}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
