import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  History,
  Package,
  Droplets,
  Archive,
  Ruler,
  User,
  RefreshCw,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { useItemDetail } from '@/modules/orders';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { OrderActivityTimeline } from '@/components/orders/OrderActivityTimeline';
import { DefectView } from '@/components/orders/DefectView';
import { RewashBadge } from '@/pages/tasks/TaskCards';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney, formatMeasureValue, formatSqMeterLabel } from '@/lib/utils';

function measureText(item: {
  unitType: string | null;
  quantity: number;
  area: string | null;
  width: string | null;
  length: string | null;
}): string {
  if (item.unitType === 'piece') return `${item.quantity} dona`;
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : '—';
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || '—'
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2 py-1 text-sm">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="text-muted-foreground">{label}:</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

export function ItemDetailPage() {
  const { orderId, itemId } = useParams<{ orderId: string; itemId: string }>();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus, serviceUnits, roles, rewashCategories } = useLabels();
  const { data: item, isLoading, isError } = useItemDetail(itemId ?? '');

  if (isLoading) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    );
  }
  if (isError || !item) {
    return (
      <div className="space-y-4">
        <p className="py-10 text-center text-sm text-muted-foreground">
          {t('itemDetail.notFound')}
        </p>
        <div className="text-center">
          <Button variant="outline" asChild>
            <Link to={orderId ? `/orders/${orderId}` : '/orders'}>
              <ArrowLeft size={16} />
              {t('common.actions.back')}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const backTo = `/orders/${item.orderId}`;
  const roleLabel = (r: string | null) => (r ? roles[r] ?? r : '');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold tracking-tight">
              {item.shortId}
            </h1>
            <StatusBadge status={item.itemStatus} labels={orderStatus} />
            {item.isRewash && <RewashBadge itemStatus={item.itemStatus} />}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {item.serviceName}
            {item.unitType ? ` · ${serviceUnits[item.unitType] ?? ''}` : ''}
            {' · '}
            <Link to={backTo} className="text-primary hover:underline">
              {t('itemDetail.orderLink', { number: item.orderNumber ?? '' })}
            </Link>
            {item.customerFullName ? ` · ${item.customerFullName}` : ''}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to={backTo}>
            <ArrowLeft size={16} />
            {t('common.actions.back')}
          </Link>
        </Button>
      </div>

      {/* Info */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t('itemDetail.infoTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          <InfoRow icon={Ruler} label={t('tasks.fields.dimensions')} value={measureText(item)} />
          <InfoRow
            icon={Package}
            label={t('orderDetail.fields.unitPrice')}
            value={item.unitPrice ? formatMoney(item.unitPrice) : '—'}
          />
          {item.rackNumber && (
            <InfoRow icon={Archive} label={t('orderDetail.fields.rack')} value={item.rackNumber} />
          )}
          {(item.rewashCount ?? 0) > 0 && (
            <InfoRow
              icon={RefreshCw}
              label={t('tasks.queue.washCountLabel')}
              value={t('tasks.queue.washCountValue', { count: item.washCount })}
            />
          )}
          {item.washedAt && (
            <InfoRow icon={Clock} label={t('itemDetail.washedAt')} value={formatDateTime(item.washedAt)} />
          )}
          {item.packagedAt && (
            <InfoRow icon={Clock} label={t('itemDetail.packagedAt')} value={formatDateTime(item.packagedAt)} />
          )}
          {item.washers.length > 0 && (
            <InfoRow
              icon={Droplets}
              label={t('orderDetail.fields.washer')}
              value={item.washers
                .map((w) => (w.isLead ? `${w.workerName} (${t('tasks.washers.lead')})` : w.workerName))
                .join(', ')}
            />
          )}
          {item.packagers.length > 0 && (
            <InfoRow
              icon={Package}
              label={t('orderDetail.fields.packager')}
              value={item.packagers
                .map((p) => (p.isLead ? `${p.workerName} (${t('tasks.washers.lead')})` : p.workerName))
                .join(', ')}
            />
          )}
        </CardContent>
      </Card>

      {/* Defect / rewash reason */}
      {((item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote) && (
        <DefectView photos={item.defectPhotos} note={item.defectNote} />
      )}
      {item.isRewash &&
        ((item.rewashPhotos?.length ?? 0) > 0 ||
          !!item.rewashCategory ||
          !!item.rewashReason) && (
          <DefectView
            photos={item.rewashPhotos}
            note={formatRewashDisplay(rewashCategories, {
              category: item.rewashCategory,
              extraCategories: item.rewashExtraCategories,
              note: item.rewashReason,
            })}
            title={t('tasks.queue.rewashReasonTitle')}
          />
        )}

      {/* Wash / package attempts */}
      {item.workLog.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <RefreshCw className="size-4 text-primary" />
              {t('itemDetail.attemptsTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {item.workLog.map((l, i) => {
              const rewashText = formatRewashDisplay(rewashCategories, {
                category: l.rewashCategory,
                extraCategories: l.rewashExtraCategories,
                note: l.rewashReason,
              });
              return (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
              >
                <div className="flex items-center gap-2">
                  {l.role === 'washer' ? (
                    <Droplets className="size-4 text-muted-foreground" />
                  ) : (
                    <Package className="size-4 text-muted-foreground" />
                  )}
                  <span className="font-medium">{l.workerName}</span>
                  <span className="text-muted-foreground">
                    ·{' '}
                    {l.role === 'washer'
                      ? t('orderDetail.fields.washer')
                      : t('orderDetail.fields.packager')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {l.status === 'returned' ? (
                    <Badge variant="warning" className="gap-1">
                      <RefreshCw className="size-3" />
                      {t('tasks.workLog.returned')}
                    </Badge>
                  ) : (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="size-3" />
                      {t('tasks.workLog.counted')}
                    </Badge>
                  )}
                  {l.completedAt && (
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(l.completedAt)}
                    </span>
                  )}
                </div>
                {l.status === 'returned' && (rewashText || l.returnedByName) && (
                  <div className="w-full text-xs text-muted-foreground">
                    {rewashText && <span>{rewashText}</span>}
                    {l.returnedByName && (
                      <span>
                        {rewashText ? ' · ' : ''}
                        {t('tasks.queue.rewashHistoryBy', {
                          who: `${l.returnedByName}${
                            l.returnedByRole ? ` · ${roleLabel(l.returnedByRole)}` : ''
                          }`,
                        })}
                      </span>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Separator />

      {/* Activity timeline */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4 text-primary" />
            {t('itemDetail.timelineTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <OrderActivityTimeline logs={item.activityLogs} />
        </CardContent>
      </Card>
    </div>
  );
}
