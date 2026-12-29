import type { AssistantActionCard } from './actions';

/**
 * «Kartani tekshiring… bosilmaguncha hech narsa yozilmaydi» — karta bosilgach
 * bu gap yolg'on bo'lib qolardi (egasi, 2026-12-30): matn yashiriladi, natija
 * o'z xabarida.
 */
export function answerText(m: {
  text: string;
  cardPrompt?: boolean;
  actions?: AssistantActionCard[];
}): string {
  const settled =
    !!m.actions?.length &&
    m.actions.every((a) => a.state === 'done' || a.state === 'cancelled');
  return m.cardPrompt && settled ? '' : m.text;
}
