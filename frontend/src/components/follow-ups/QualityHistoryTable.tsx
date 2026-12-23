import { Link } from 'react-router-dom';
import {
  RatingStars,
  TableIndexCell,
  TableIndexHead,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FulfillmentModeBadge } from '@/components/orders/FulfillmentModeBadge';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatPhoneOrDash } from '@/lib/phone';
import type {
  CustomerSatisfaction,
  FollowUpHistoryItem,
} from '@/modules/follow-ups';

function resultLabelKey(satisfaction: CustomerSatisfaction | null): string {
  if (satisfaction === 'satisfied') {
    return 'followUps.quality.feedback.results.satisfied';
  }
  if (satisfaction === 'neutral') {
    return 'followUps.quality.feedback.results.neutral';
  }
  if (satisfaction === 'dissatisfied') {
    return 'followUps.quality.feedback.results.dissatisfied';
  }
  return 'followUps.quality.feedback.results.unreachable';
}

function resultBadgeVariant(
  satisfaction: CustomerSatisfaction | null,
): 'success' | 'warning' | 'danger' | 'muted' {
  if (satisfaction === 'satisfied') return 'success';
  if (satisfaction === 'neutral') return 'warning';
  if (satisfaction === 'dissatisfied') return 'danger';
  return 'muted';
}

type QualityHistoryTableProps = {
  items: FollowUpHistoryItem[];
  rowOffset: number;
};

export function QualityHistoryTable({
  items,
  rowOffset,
}: QualityHistoryTableProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <Table phone="cards" phoneHideEmpty>
      <TableHeader>
        <TableRow>
          <TableIndexHead />
          <TableHead>{t('followUps.quality.history.table.customer')}</TableHead>
          <TableHead>{t('followUps.quality.history.table.result')}</TableHead>
          <TableHead>{t('followUps.quality.history.table.order')}</TableHead>
          <TableHead>{t('followUps.quality.history.table.fulfillmentMode')}</TableHead>
          <TableHead>{t('followUps.quality.history.table.operator')}</TableHead>
          <TableHead>{t('followUps.quality.history.table.completedAt')}</TableHead>
          <TableHead>{t('followUps.quality.history.table.note')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item, index) => (
          <TableRow key={item.id}>
            <TableIndexCell index={index} rowOffset={rowOffset} />
            <TableCell className="whitespace-nowrap">
              {item.customer ? (
                <div className="space-y-0.5">
                  <Link
                    to={`/customers/${item.customer.id}`}
                    className="font-medium hover:text-primary"
                  >
                    {item.customer.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {formatPhoneOrDash(item.customer.phoneNumber)}
                  </p>
                </div>
              ) : (
                '—'
              )}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={resultBadgeVariant(item.satisfaction)}>
                  {t(resultLabelKey(item.satisfaction))}
                </Badge>
                {item.order?.customerRating ? (
                  <RatingStars rating={item.order.customerRating} />
                ) : null}
                {item.hasComplaint && item.satisfaction !== 'dissatisfied' ? (
                  <Badge variant="danger">
                    {t('followUps.quality.history.complaintBadge')}
                  </Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {item.order ? (
                <Link
                  to={`/orders/${item.order.id}`}
                  className="font-semibold text-primary hover:underline"
                >
                  № {item.order.orderNumber}
                </Link>
              ) : (
                '—'
              )}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {item.order ? (
                <FulfillmentModeBadge
                  mode={item.order.fulfillmentMode ?? 'workshop'}
                  short
                />
              ) : (
                '—'
              )}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {item.operator?.fullName ??
                // Operatorsiz yopilgan sifat qo'ng'irog'i — mijoz botda
                // yuqori baho qo'ygan (`applyBotRating`).
                (item.order?.customerRating
                  ? t('customerRating.closedByBot')
                  : '—')}
            </TableCell>
            <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
              {item.completedAt ? formatDateTime(item.completedAt) : '—'}
            </TableCell>
            <TableCell className="max-w-[280px] truncate text-sm text-muted-foreground">
              {item.outcomeNote ? (
                <span title={item.outcomeNote}>{item.outcomeNote}</span>
              ) : item.order?.customerRatingComment ? (
                <span title={item.order.customerRatingComment}>
                  «{item.order.customerRatingComment}»
                </span>
              ) : (
                '—'
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
