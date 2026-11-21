import type { OrderRequest } from '../types/order-request.types';

export type LeadStep = {
  key: 'new' | 'working' | 'later' | 'closed';
  /** Tarjima kaliti oxiri (`orderRequests.inbox.board.col.<label>`). */
  label: 'new' | 'ai' | 'working' | 'later' | 'converted' | 'lost';
  state: 'done' | 'now' | 'todo';
};

/** Sof: qadamlar va har birining holati (`label` — tarjima kaliti oxiri). */
export function leadSteps(
  request: Pick<OrderRequest, 'status' | 'stage' | 'callbackAt'>,
): LeadStep[] {
  const closed = request.status !== 'pending';
  const stage = closed ? 'closed' : (request.stage ?? 'new');
  const order = ['new', 'working', 'later', 'closed'] as const;
  const at = order.indexOf(stage === 'ai' ? 'new' : stage);
  const final = request.status === 'converted' ? 'converted' : closed ? 'lost' : 'converted';
  return order.map((key, i) => {
    const label: LeadStep['label'] =
      key === 'new' ? (stage === 'ai' ? 'ai' : 'new') : key === 'closed' ? final : key;
    let state: LeadStep['state'] = i < at ? 'done' : i === at ? 'now' : 'todo';
    // «Keyinroq» o'tkazib yuborilgan bo'lishi mumkin — qayta qo'ng'iroq vaqti
    // qo'yilmagan bo'lsa u bosib o'tilgan qadam emas.
    if (key === 'later' && state === 'done' && !request.callbackAt) state = 'todo';
    return { key, label, state };
  });
}

/**
 * Bosqich rangi — faqat kichik NUQTA va ingichka chiziq uchun (doska ustuni,
 * ro'yxat qatori). Kartaning o'zi bo'yalmaydi.
 */
export const STAGE_DOT: Record<string, string> = {
  new: 'bg-amber-500',
  ai: 'bg-violet-500',
  working: 'bg-sky-500',
  later: 'bg-indigo-400',
  converted: 'bg-primary',
  lost: 'bg-slate-400',
};
