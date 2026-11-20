import { ListFilter, Lock, SearchX, type LucideIcon } from 'lucide-react';
import { emptySceneForDomain, type EmptyDomain, type SceneName } from './scene-rules';

/**
 * `EmptyState` ga sahna berilmagan bo'lsa, ikonkadan tanlanadi — 60+ joyni
 * birma-bir o'zgartirmaslik uchun. Filtr/qidiruv ikonkasi — lupa; qulf —
 * rasm emas (obuna qulfi bo'sh ro'yxat emas); qolgani — sahifa sohasining rasmi.
 */
export function emptySceneFor(
  icon: LucideIcon | undefined,
  domain: EmptyDomain = 'general',
): SceneName | false {
  if (icon === SearchX || icon === ListFilter) return 'searchEmpty';
  if (icon === Lock) return false;
  return emptySceneForDomain(domain);
}
