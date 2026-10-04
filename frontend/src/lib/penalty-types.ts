import {
  Banknote,
  CircleHelp,
  Clock,
  PackageX,
  RefreshCw,
  Scale,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import type { BadgeProps } from '@/components/ui/badge';

export {
  PENALTY_TYPE_IDS,
  MANUAL_PENALTY_TYPE_IDS,
  isPenaltyTypeId,
  manualPenaltyTypesForRole,
  rolesForManualPenalty,
  roleAcceptsManualPenalty,
  isManualPenaltyType,
  isSystemPenaltyType,
} from '@/modules/payroll/penalty-type-ids';
export type { PenaltyTypeId } from '@/modules/payroll/penalty-type-ids';

import type { PenaltyTypeId } from '@/modules/payroll/penalty-type-ids';

export const PENALTY_TYPE_META: Record<
  PenaltyTypeId,
  { icon: LucideIcon; variant: NonNullable<BadgeProps['variant']> }
> = {
  waiver_rejected: { icon: Scale, variant: 'danger' },
  rewash: { icon: RefreshCw, variant: 'warning' },
  cash_shortage: { icon: Banknote, variant: 'danger' },
  payment_discrepancy: { icon: Smartphone, variant: 'danger' },
  late_logistics: { icon: Clock, variant: 'warning' },
  lost_item: { icon: PackageX, variant: 'danger' },
  quality: { icon: Sparkles, variant: 'warning' },
  discipline: { icon: ShieldAlert, variant: 'outline' },
  other: { icon: CircleHelp, variant: 'muted' },
  incentive_revoked: { icon: Undo2, variant: 'warning' },
  rewash_pay_back: { icon: RefreshCw, variant: 'warning' },
};
