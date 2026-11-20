import { ListFilter, Lock, SearchX, type LucideIcon } from 'lucide-react';
import type { SceneName } from './scene-rules';

/**
 * `EmptyState` ga sahna berilmagan bo'lsa, ikonkadan tanlanadi — 60+ joyni
 * birma-bir o'zgartirmaslik uchun. Filtr/qidiruv ikonkasi — lupa; qulf —
 * rasm emas (obuna qulfi bo'sh ro'yxat emas); qolgani — bo'sh savat.
 */
export function emptySceneFor(icon: LucideIcon | undefined): SceneName | false {
  if (icon === SearchX || icon === ListFilter) return 'searchEmpty';
  if (icon === Lock) return false;
  return 'empty';
}
