import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'bg-primary/10 text-primary',
        success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
        danger: 'bg-red-500/10 text-red-600 dark:text-red-400',
        info: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
        muted: 'bg-muted text-muted-foreground',
        outline: 'bg-muted/60 text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function StatusBadge({
  status,
  labels,
}: {
  status: string;
  labels?: Record<string, string>;
}) {
  const map: Record<string, BadgeProps['variant']> = {
    pending: 'warning',
    in_transit: 'default',
    queued: 'muted',
    washing: 'default',
    packaging: 'default',
    packaged: 'success',
    pending_intake: 'warning',
    pending_storage: 'warning',
    in_storage: 'info',
    ready_for_delivery: 'success',
    out_for_delivery: 'default',
    completed: 'muted',
    cancelled: 'danger',
    approved: 'success',
    rejected: 'danger',
    trial: 'warning',
    active: 'success',
    suspended: 'danger',
    driver_pickup_pending: 'warning',
    driver_pickup_en_route: 'default',
    driver_pickup_done: 'success',
    driver_delivery_scheduled: 'warning',
    driver_delivery_en_route: 'default',
    driver_delivery_done: 'success',
    pool: 'muted',
    assigned: 'warning',
    en_route: 'default',
    working: 'default',
    done: 'success',
  };
  return (
    <Badge variant={map[status] ?? 'outline'} className="w-fit whitespace-nowrap">
      {labels?.[status] ?? status}
    </Badge>
  );
}
