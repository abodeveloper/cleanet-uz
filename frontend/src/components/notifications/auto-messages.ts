/**
 * Bosqichlar — rahbar xabarni buyurtma yo'lida qidiradi. Ro'yxatda yo'q yangi
 * mavzu oxirgi bosqichga tushadi (yo'qolmaydi).
 */
export const MESSAGE_STAGES = [
  { key: 'pickup', topics: ['customer_pickup', 'customer_onsite_visit'] },
  { key: 'delivery', topics: ['customer_ready', 'customer_delivery'] },
  { key: 'money', topics: ['customer_debt', 'customer_status'] },
] as const;

export type MessageStageKey = (typeof MESSAGE_STAGES)[number]['key'] | 'login';

/** O'z nomi va «qachon ketadi» matni bor mavzular (`smsSection.auto.messages`). */
export const NAMED_MESSAGES: readonly string[] = MESSAGE_STAGES.flatMap((s) => [...s.topics]);

export type MessageRoute = 'nothing' | 'botOnly' | 'smsOnly' | 'everyone' | 'either';

/**
 * Xabar mijozga qanday yetishi — jadval ustidagi bitta gap. Holatga qarab: bot
 * ulanmagan yoki SMS o'chiq bo'lsa «botda bo'lsa Telegram, bo'lmasa SMS» yolg'on.
 */
export function messageRoute(bot: boolean, sms: boolean, smsToEveryone: boolean): MessageRoute {
  if (!bot) return sms ? 'smsOnly' : 'nothing';
  if (!sms) return 'botOnly';
  return smsToEveryone ? 'everyone' : 'either';
}
