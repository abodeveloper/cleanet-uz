import { RefreshCw } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate } from '@/i18n/useFormatDate';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { useEskizHealth, useSmsPriceCheck } from '@/modules/sms-balance';

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));

/**
 * Super admin: Eskiz hisobi tannarx rejimidagi korxonalar oldindan to'lagan pulni
 * va kirish kodlari zaxirasini qoplaydimi; va Eskiz narx javobini OLDINDAN
 * tekshirish (rejimni yoqishdan oldin — narx tanilmasa korxona taxminni to'laydi).
 */
export function EskizHealthCard() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const health = useEskizHealth();
  const check = useSmsPriceCheck();
  const h = health.data;
  const r = check.data;
  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{t('smsBalance.health.title')}</p>
            <p className="text-sm text-muted-foreground">{t('smsBalance.health.hint')}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={health.isFetching}
            onClick={() => void health.refetch()}
          >
            <RefreshCw className="size-4" />
            {t('smsBalance.health.refresh')}
          </Button>
        </div>
        {h ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-muted/40 p-3">
              <dt className="text-muted-foreground">{t('smsBalance.health.eskiz')}</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {h.eskiz == null ? t('smsBalance.health.unknown') : formatMoney(h.eskiz)}
              </dd>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <dt className="text-muted-foreground">
                {t('smsBalance.health.atCost', { count: h.prepaidCompanies })}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">{formatMoney(h.prepaidTotal)}</dd>
            </div>
            {h.freeLeftCost != null && (
              <div className="rounded-lg bg-muted/40 p-3">
                <dt className="text-muted-foreground">
                  {t('smsBalance.health.freeLeft', { count: h.freeLeftCompanies ?? 0 })}
                </dt>
                <dd className="text-lg font-semibold tabular-nums">{formatMoney(h.freeLeftCost)}</dd>
                <dd className="text-xs text-muted-foreground tabular-nums">
                  {t('smsBalance.health.freeLeftParts', { count: h.freeLeftParts ?? 0 })}
                </dd>
              </div>
            )}
            <div className="rounded-lg bg-muted/40 p-3">
              <dt className="text-muted-foreground">{t('smsBalance.health.reserve')}</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatMoney(h.reserve)}</dd>
            </div>
          </dl>
        ) : null}
        {h?.shortfall ? (
          <InfoCallout tone="warning">
            {t('smsBalance.health.short', { sum: formatMoney(h.shortfall) })}
          </InfoCallout>
        ) : null}

        <div className="space-y-3 border-t border-border/60 pt-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t('smsBalance.health.priceTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('smsBalance.health.priceHint')}</p>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={check.isPending} onClick={() => check.mutate()}>
              {t('smsBalance.health.priceCheck')}
            </Button>
          </div>
          {r && !r.found ? (
            <InfoCallout tone="info">{t('smsBalance.health.priceNone')}</InfoCallout>
          ) : null}
          {r && r.found ? (
            <>
              <InfoCallout tone={r.recognized != null ? 'primary' : 'warning'}>
                {r.recognized != null
                  ? t('smsBalance.health.priceOk', { sum: formatMoney(r.recognized) })
                  : r.answered
                    ? t('smsBalance.health.priceBad')
                    : t('smsBalance.health.priceNoAnswer')}
              </InfoCallout>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatDateTime(r.sentAt)} · status: {show(r.status)} · price: {show(r.price)} · total_price:{' '}
                {show(r.totalPrice)} · parts_count: {show(r.parts)}
              </p>
            </>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
