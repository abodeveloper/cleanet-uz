import { SnowLayer } from './SnowLayer';
import { useSnow } from './use-snow';

/** Xodim ekranlaridagi qor: platforma sozlamasi va shaxsiy tanlov bilan. */
export function StaffSnow({ place }: { place: 'bar' | 'page' }) {
  const { on } = useSnow();
  return on ? <SnowLayer place={place} /> : null;
}
