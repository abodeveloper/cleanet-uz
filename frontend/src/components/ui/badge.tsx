import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary/10 text-primary dark:bg-black/30 dark:border-primary/35',
        success:
          'border-transparent bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-black/30 dark:text-emerald-300',
        warning:
          'border-transparent bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-black/30 dark:text-amber-300',
        danger:
          'border-transparent bg-red-500/10 text-red-700 dark:border-red-400/35 dark:bg-black/30 dark:text-red-300',
        info:
          'border-transparent bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/35 dark:bg-black/30 dark:text-indigo-300',
        muted:
          'border-transparent bg-muted text-muted-foreground dark:border-white/15 dark:bg-black/25 dark:text-foreground/75',
        outline:
          'border-border bg-muted/60 text-foreground dark:border-white/20 dark:bg-black/25',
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
    // Obunaning hisoblangan holatlari (`SubscriptionState`).
    expiring_soon: 'warning',
    grace: 'danger',
    expired: 'danger',
    archived: 'muted',
    driver_pickup_pending: 'warning',
    driver_pickup_en_route: 'default',
    driver_pickup_at_customer: 'default',
    driver_pickup_in_van: 'default',
    driver_pickup_pending_intake: 'warning',
    driver_pickup_accepted: 'success',
    driver_pickup_done: 'success',
    driver_delivery_scheduled: 'warning',
    driver_delivery_in_van: 'default',
    driver_delivery_en_route: 'default',
    driver_delivery_at_customer: 'default',
    driver_delivery_pending_intake: 'warning',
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
