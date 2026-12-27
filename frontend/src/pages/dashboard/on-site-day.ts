import { businessDayKey } from '@/lib/format-date';
import type { OnSiteTask } from '@/modules/orders';

export type OnSiteStage = 'working' | 'en_route' | 'assigned';
export type OnSiteVisit = { task: OnSiteTask; stage: OnSiteStage; at: string | null };

const visitAt = (task: OnSiteTask) => task.onSiteScheduledAt ?? task.pickupScheduledAt ?? null;

/**
 * Yuvuvchining navbati: ish ustidagisi, yo'ldagisi, keyin tashrif vaqti bo'yicha.
 * «Ish jarayonida» ro'yxatida hamkasbniki ham bor (qo'shilish uchun) — bosh
 * sahifa faqat O'ZINIKI. `today` — bugungi va o'tib ketgani; vaqti kelishilmagani
 * ham: unutilmasin.
 */
export function onSiteDay(
  lists: { working: OnSiteTask[]; enRoute: OnSiteTask[]; assigned: OnSiteTask[] },
  now: number,
): { today: OnSiteVisit[]; next: OnSiteVisit | null } {
  const today = businessDayKey(now);
  const all: OnSiteVisit[] = [
    ...lists.working.filter((x) => x.isMyWash || x.isLead).map((task) => ({ task, stage: 'working' as const, at: visitAt(task) })),
    ...lists.enRoute.map((task) => ({ task, stage: 'en_route' as const, at: visitAt(task) })),
    ...lists.assigned.map((task) => ({ task, stage: 'assigned' as const, at: visitAt(task) })),
  ];
  return {
    today: all.filter((v) => v.stage !== 'assigned' || !v.at || businessDayKey(v.at) <= today),
    next: all[0] ?? null,
  };
}

/** Mijoz yana qancha to'laydi; `null` — summa hali hisoblanmagan (buyum joyida yoziladi). */
export function onSiteDue(task: OnSiteTask): number | null {
  const total = Number(task.totalAmount ?? 0);
  if (!total) return null;
  return Math.max(0, total - Number(task.paidAmount ?? 0) - Number(task.waivedAmount ?? 0));
}
