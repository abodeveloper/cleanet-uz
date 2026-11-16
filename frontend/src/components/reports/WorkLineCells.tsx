import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatShortId } from '@/modules/orders/utils/short-id';

/** Buyurtma raqami — chip + ixtiyoriy link. */
export function OrderNumberChip({
  orderId,
  orderNumber,
  link = true,
  onNavigate,
}: {
  orderId: string;
  orderNumber: number;
  link?: boolean;
  onNavigate?: () => void;
}) {
  const label = `№ ${orderNumber}`;
  const className =
    'inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-primary transition-colors hover:bg-primary/15';

  if (link) {
    return (
      <Link
        to={`/orders/${orderId}`}
        className={className}
        onClick={onNavigate}
      >
        {label}
      </Link>
    );
  }
  return <span className={cn(className, 'hover:bg-primary/10')}>{label}</span>;
}

/** Buyum shortId — mono chip. */
export function ItemShortIdChip({
  orderId,
  orderItemId,
  shortId,
  link = true,
  onNavigate,
}: {
  orderId: string;
  orderItemId?: string | null;
  shortId: string;
  link?: boolean;
  onNavigate?: () => void;
}) {
  const label = formatShortId(shortId || '—');
  const className =
    'inline-flex max-w-[9rem] items-center truncate whitespace-nowrap rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium text-foreground transition-colors hover:bg-muted/80';

  if (link && orderItemId) {
    return (
      <Link
        to={`/orders/${orderId}/items/${orderItemId}`}
        className={cn(className, 'text-primary hover:text-primary')}
        onClick={onNavigate}
        title={shortId || '—'}
      >
        {label}
      </Link>
    );
  }
  return (
    <span className={className} title={shortId || '—'}>
      {label}
    </span>
  );
}

/** Qayta yuvish sababi badge. */
export function RewashReasonBadge({ label }: { label: string }) {
  if (!label || label === '—') {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <Badge
      variant="warning"
      className="h-auto max-w-full whitespace-normal rounded-md px-2 py-0.5 text-left font-normal leading-snug"
    >
      {label}
    </Badge>
  );
}

/** O‘lcham — asosiy qiymat + birlik. */
export function DimensionCell({ text }: { text: string }) {
  if (!text || text === '—') {
    return <span className="text-muted-foreground">—</span>;
  }
  const parts = text.trim().split(/\s+/);
  const unit = parts.length > 1 ? parts.pop() : '';
  const value = parts.join(' ');
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1 tabular-nums">
      <span className="font-medium text-foreground">{value}</span>
      {unit ? (
        <span className="text-xs text-muted-foreground">{unit}</span>
      ) : null}
    </span>
  );
}
