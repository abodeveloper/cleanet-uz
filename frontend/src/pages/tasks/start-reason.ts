import type { TranslationParams } from '@/i18n';
import type { ItemStart, StartGroup } from '@/modules/orders';

/** Ekrandagi tartib — serverdagi `START_GROUPS` bilan bir xil. */
export const START_GROUPS: readonly StartGroup[] = ['urgent', 'overdue', 'today', 'later'];

/** `?group=today` — navbat shu guruhdan ochiladi. */
export const START_GROUP_PARAM = 'group';
export const startAnchor = (group: StartGroup) => `start-${group}`;

/**
 * Nega aynan shu buyum shu yerda turibdi — bitta gap. Soat faqat server
 * bergan bo'lsa yoziladi: taxminiy soat xodimni aldaydi.
 */
export function startReason(
  start: ItemStart,
  t: (key: string, params?: TranslationParams) => string,
  format: {
    /** «Bugun 18:00», «24-dek, 18:00» */
    day: (iso: string) => string;
    time: (iso: string) => string;
    duration: (minutes: number) => string;
  },
): string {
  const say = (name: string, params?: TranslationParams) => t(`tasks.start.reason.${name}`, params);
  const lower = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1);
  // O'zbekchada gap sanadan boshlanishi mumkin: «Ertaga 11:00 gacha …».
  const sentence = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
  const when = start.deadlineAt ? lower(format.day(start.deadlineAt)) : null;
  // Shoshilinchning ham muddati o'tgan bo'lishi mumkin: gap o'tgan zamonda.
  if (when && start.late) return say('overdue', { when });
  if (start.group === 'urgent') return when ? say('urgent', { when }) : say('urgentNoDate');
  if (!when) return say('noDate');
  if (start.group === 'later') {
    return start.startBy ? sentence(say('laterBy', { by: lower(format.day(start.startBy)), when })) : say('later', { when });
  }
  if (start.passed) return say('passed', { when });
  const main = start.startBy ? say('todayBy', { time: format.time(start.startBy), when }) : say('today', { when });
  return start.dryingMinutes ? `${say('dries', { time: format.duration(start.dryingMinutes) })} ${main}` : main;
}
