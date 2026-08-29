import { CalendarClock } from 'lucide-react';
import { ErrorAlert, LoadingState, StatCard } from '@/components/common';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useMySubscriptionInvoices,
  useSubscriptionStatus,
} from '@/modules/subscription';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/number-format';

/**
 * «Sozlamalar → Obuna» — korxona rahbari uchun.
 *
 * Bu yerda hech narsa o'zgartirilmaydi: muddatni faqat platforma uzaytiradi.
 * Maqsad — rahbar holatini, qolgan kunini va o'z to'lovlari tarixini ko'rsin
 * hamda kimga murojaat qilishni bilsin.
 */
export function SubscriptionSettingsPanel() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { subscriptionStatus } = useLabels();
  const { data, isLoading, isError } = useSubscriptionStatus();
  const { data: invoices } = useMySubscriptionInvoices();

  if (isLoading) return <LoadingState />;

  // Bo'sh yorliq — eng yomon xato ko'rinishi: foydalanuvchi nima bo'lganini
  // bilmaydi va tugma ishlamayapti deb o'ylaydi. Sababni ko'rsatamiz.
  if (isError || !data) {
    return <ErrorAlert message={t('subscription.settings.loadFailed')} />;
  }

  const contacts = [
    data.contacts.supportPhone,
    data.contacts.salesPhone,
    data.contacts.contactTelegram,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label={t('common.fields.status')}
          value={
            <StatusBadge status={data.status} labels={subscriptionStatus} />
          }
          icon={CalendarClock}
        />
        <StatCard
          label={t('subscription.fields.expiresAt')}
          value={
            data.expiresAt
              ? formatDate(data.expiresAt)
              : t('subscription.unlimited')
          }
          trend={
            data.daysLeft === null
              ? undefined
              : data.daysLeft < 0
                ? t('subscription.expiredAgo', { days: Math.abs(data.daysLeft) })
                : t('subscription.daysLeft', { days: data.daysLeft })
          }
          icon={CalendarClock}
        />
        <StatCard
          label={t('subscription.fields.startedAt')}
          value={data.startedAt ? formatDate(data.startedAt) : '—'}
          icon={CalendarClock}
        />
      </div>

      {data.message && (
        <div className="rounded-md border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          {data.message}
        </div>
      )}

      {contacts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('subscription.settings.contactTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="text-muted-foreground">
              {t('subscription.settings.contactHint')}
            </p>
            <ul className="pt-1 font-medium">
              {contacts.map((contact) => (
                <li key={contact}>{contact}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('subscription.detail.invoices')}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!invoices || invoices.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {t('subscription.detail.noInvoices')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('subscription.fields.period')}</TableHead>
                  <TableHead>{t('subscription.fields.amount')}</TableHead>
                  <TableHead>{t('common.fields.paymentMethod')}</TableHead>
                  <TableHead>{t('subscription.fields.paidAt')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(invoice.periodStart)} — {formatDate(invoice.periodEnd)}
                    </TableCell>
                    <TableCell className="font-semibold tabular-nums">
                      {formatMoney(invoice.amount)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="muted">
                        {t(`subscription.methods.${invoice.method}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {invoice.paidAt ? formatDateTime(invoice.paidAt) : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
