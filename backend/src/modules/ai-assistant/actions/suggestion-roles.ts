import type { UserRole } from '../../../common/enums';
import { foldText, isQuestionLike } from './action-text.util';
import {
  ASSIGN_DRIVER_INTENT,
  ASSISTANT_ACTION_ROLES,
  isActionRequest,
  URGENT_INTENT,
  type AssistantActionType,
} from './assistant-actions';
import { parseReschedule } from './schedule-rules';

const KIND: Array<[(q: string) => boolean, AssistantActionType]> = [
  [(q) => URGENT_INTENT.test(foldText(q)), 'mark_urgent'],
  [(q) => ASSIGN_DRIVER_INTENT.test(foldText(q)), 'assign_driver'],
  [(q) => parseReschedule(q) !== null, 'reschedule_order'],
  [
    (q) => /qongiroq\S*\s+(\S+\s+)?(rejala|qoy|belgila)/.test(foldText(q)),
    'schedule_call',
  ],
  [(q) => /izoh\S*\s+(yoz|qosh)/.test(foldText(q)), 'add_order_note'],
];

/**
 * Taklif tugmasi bosilganda ISHLASIN. Model yuvuvchiga «№ 6 ni shoshilinch
 * qil», haydovchiga «№ 8 ni tsexga topshirdim» deb taklif qilardi — birinchisi
 * «huquqingiz yo'q», ikkinchisi hech narsa qilmasdi (rol sinovi, 2026-12-25).
 */
export function suggestionsFor(list: string[], role: UserRole): string[] {
  return list.filter((q) => {
    const t = foldText(q);
    // «Topshirdim», «yuvdim» — xodim o'rniga aytilgan hisobot, savol emas.
    if (/\p{L}+(dim|dik)[.!]?$/u.test(t) && !isQuestionLike(q)) return false;
    const kind = KIND.find(([is]) => is(q))?.[1];
    if (kind) return ASSISTANT_ACTION_ROLES[kind].includes(role);
    if (!isActionRequest(q)) return true;
    // Boshqa amallar (xabar, eslatma, hisobot) — rolning ro'yxatida bo'lsa.
    return /eslat|hisobot|xabar ber|kuzat/.test(t)
      ? ASSISTANT_ACTION_ROLES.remind_me.includes(role)
      : ASSISTANT_ACTION_ROLES.message_staff.includes(role);
  });
}
