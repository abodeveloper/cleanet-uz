import type { AssistantActionCard } from './actions';

/** Shu ishlarni suhbatda tuzatsa bo'ladi; yuborilgan xabar yoki pulni — yo'q. */
const CHANGEABLE: ReadonlySet<AssistantActionCard['type']> = new Set([
  'create_order_draft',
  'assign_driver',
  'reschedule_order',
  'change_order',
  'mark_urgent',
  'remind_me',
]);

/**
 * Karta bosilgandan keyin yordamchi AYTADIGAN gap: nima bo'ldi va (mumkin
 * bo'lsa) qanday tuzatiladi. Ekranga ham, ovozga ham shu matn. Sof.
 */
export function actionSpoken(
  t: (key: string, values?: Record<string, string | number>) => string,
  state: 'done' | 'failed' | 'cancelled',
  type: AssistantActionCard['type'],
  note?: string,
): string {
  const text = (note ?? '').trim().replace(/[.\s]+$/, '');
  if (state === 'cancelled') return t('assistant.actions.say.cancelled');
  if (state === 'failed') {
    return text
      ? t('assistant.actions.say.failedWhy', { why: text })
      : t('assistant.actions.say.failed');
  }
  return [
    t('assistant.actions.say.done', { what: text }),
    CHANGEABLE.has(type) ? t('assistant.actions.say.change') : '',
  ]
    .filter(Boolean)
    .join(' ');
}
