import { Droplets, Home, Package, Truck, type LucideIcon } from 'lucide-react';
import type { IncentiveMetric } from '@/modules/incentives';

/** Nima sanaladi — ikonka (qoida oynasi, ro'yxat va tafsilot bir xil). */
export const METRIC_ICON: Record<IncentiveMetric, LucideIcon> = {
  washed_area: Droplets,
  packed_area: Package,
  on_site_area: Home,
  driver_orders: Truck,
};
