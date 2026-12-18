import { cva, type VariantProps } from 'class-variance-authority';
import {
  Ban,
  CheckCircle2,
  CircleCheckBig,
  Clock,
  Droplets,
  Inbox,
  ListOrdered,
  PackageCheck,
  PackageOpen,
  PackageX,
  Truck,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary/10 text-accent-foreground dark:bg-primary/15',
        success:
          'border-transparent bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
        warning:
          'border-transparent bg-amber-500/10 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
        danger:
          'border-transparent bg-red-500/10 text-red-700 dark:bg-red-400/15 dark:text-red-300',
        info:
          'border-transparent bg-indigo-500/10 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300',
        // Buyurtma bosqichlari uchun — `StatusBadge` dagi xaritaga qarang.
        sky:
          'border-transparent bg-sky-500/12 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300',
        blue:
          'border-transparent bg-blue-500/12 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300',
        violet:
          'border-transparent bg-violet-500/12 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300',
        teal:
          'border-transparent bg-teal-500/12 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300',
        orange:
          'border-transparent bg-orange-500/12 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300',
        muted:
          'border-transparent bg-muted text-muted-foreground dark:bg-white/10 dark:text-foreground/80',
        outline:
          'border-border bg-muted/60 text-foreground dark:border-white/15 dark:bg-transparent',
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

/**
 * Buyurtma/buyum bosqichining ikonkasi. Rang bilan birga ishlaydi: uzun
 * ro'yxatda holat matnni o'qimasdan ham topilsin, rang ajratmaydigan
 * odam ham adashmasin.
 */
const STATUS_ICONS: Record<string, LucideIcon> = {
  pending: Clock,
  in_transit: Truck,
  pending_intake: Inbox,
  queued: ListOrdered,
  washing: Droplets,
  washed: CheckCircle2,
  packaging: PackageOpen,
  packaged: PackageCheck,
  pending_storage: Warehouse,
  in_storage: Warehouse,
  ready_for_delivery: CircleCheckBig,
  out_for_delivery: Truck,
  completed: CheckCircle2,
  cancelled: Ban,
  lost: PackageX,
};

export function StatusBadge({
  status,
  labels,
}: {
  status: string;
  labels?: Record<string, string>;
}) {
  const map: Record<string, BadgeProps['variant']> = {
    /*
      Har bosqich O'Z rangida (egasi, 2026-12-18): ilgari «Yuvilmoqda»,
      «Qadoqlanmoqda» va «Yetkazilmoqda» bir xil yashil edi va ro'yxatda
      farqlanmasdi. Bir xil ish — bir xil rang: yo'ldagi ikkala bosqich
      (olib kelish, yetkazish) havorang.
    */
    pending: 'warning',
    in_transit: 'sky',
    pending_intake: 'orange',
    queued: 'muted',
    washing: 'blue',
    washed: 'teal',
    packaging: 'violet',
    packaged: 'teal',
    pending_storage: 'warning',
    in_storage: 'info',
    ready_for_delivery: 'success',
    out_for_delivery: 'sky',
    completed: 'muted',
    cancelled: 'danger',
    lost: 'danger',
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
  const Icon = STATUS_ICONS[status];
  return (
    <Badge variant={map[status] ?? 'outline'} className="w-fit gap-1 whitespace-nowrap">
      {Icon ? <Icon className="size-3 shrink-0" aria-hidden /> : null}
      {labels?.[status] ?? status}
    </Badge>
  );
}
