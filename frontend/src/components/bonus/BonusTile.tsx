import { cn } from '@/lib/utils';
import { BONUS_LOOK } from './bonus-look';

/** Rangli katakdagi bonus belgisi: `sm` — ro'yxat qatorida, `md` — sozlamada. */
export function BonusTile({ kind, size = 'md' }: { kind: keyof typeof BONUS_LOOK; size?: 'sm' | 'md' }) {
  const { icon: Icon, tile } = BONUS_LOOK[kind];
  return (
    <span className={cn('grid shrink-0 place-items-center', size === 'sm' ? 'size-7 rounded-lg' : 'size-10 rounded-xl', tile)}>
      <Icon className={size === 'sm' ? 'size-4' : 'size-5'} aria-hidden />
    </span>
  );
}
