import { useWorkshopOps } from '@/modules/operations';

/**
 * Bo'lim jamoasi. `busyElsewhere` — shu bo'limda ishi yo'q, lekin boshqasida
 * band xodimlar: bo'lim javobining o'zida ular «bo'sh» ko'rinadi.
 */
export function useLineTeam(lineId: string) {
  const whole = lineId === 'all';
  const line = useWorkshopOps(true, whole ? null : lineId);
  const all = useWorkshopOps(!whole);
  const busyElsewhere = new Map<string, number>();
  for (const w of [...(all.data?.washers ?? []), ...(all.data?.packagers ?? [])]) {
    if (w.activeCount) busyElsewhere.set(w.workerId, (busyElsewhere.get(w.workerId) ?? 0) + w.activeCount);
  }
  for (const w of [...(line.data?.washers ?? []), ...(line.data?.packagers ?? [])]) {
    const left = (busyElsewhere.get(w.workerId) ?? 0) - w.activeCount;
    if (left > 0) busyElsewhere.set(w.workerId, left);
    else busyElsewhere.delete(w.workerId);
  }
  return { ...line, busyElsewhere };
}
