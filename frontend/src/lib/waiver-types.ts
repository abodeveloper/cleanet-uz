import {
  AlertTriangle,
  CircleHelp,
  Coins,
  Gift,
  HeartCrack,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import type { BadgeProps } from '@/components/ui/badge';

export {
  WAIVER_TYPE_IDS,
  WAIVER_TYPE_MANUAL_IDS,
  isWaiverTypeId,
} from '@/modules/reports/waiver-type-ids';
export type {
  WaiverTypeId,
  ManualWaiverTypeId,
} from '@/modules/reports/waiver-type-ids';
export { formatWaiverReason } from '@/modules/reports/waiver-reason';

import type { WaiverTypeId } from '@/modules/reports/waiver-type-ids';

export const WAIVER_TYPE_META: Record<
  WaiverTypeId,
  { icon: LucideIcon; variant: NonNullable<BadgeProps['variant']> }
> = {
  threshold: { icon: Coins, variant: 'muted' },
  uncollectible: { icon: UserX, variant: 'danger' },
  goodwill: { icon: Gift, variant: 'info' },
  quality: { icon: HeartCrack, variant: 'warning' },
  error: { icon: AlertTriangle, variant: 'warning' },
  other: { icon: CircleHelp, variant: 'outline' },
};
