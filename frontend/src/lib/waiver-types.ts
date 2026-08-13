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

export type WaiverTypeId =
  | 'threshold'
  | 'uncollectible'
  | 'goodwill'
  | 'quality'
  | 'error'
  | 'other';

/** Hisobot filtr / badge — barcha turlar. */
export const WAIVER_TYPE_IDS: WaiverTypeId[] = [
  'threshold',
  'uncollectible',
  'goodwill',
  'quality',
  'error',
  'other',
];

/** Qarz yopishda qo‘lda tanlanadigan turlar (threshold tizimniki). */
export const WAIVER_TYPE_MANUAL_IDS: Exclude<WaiverTypeId, 'threshold'>[] = [
  'uncollectible',
  'goodwill',
  'quality',
  'error',
  'other',
];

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

export function isWaiverTypeId(value: string | null | undefined): value is WaiverTypeId {
  return !!value && (WAIVER_TYPE_IDS as string[]).includes(value);
}
