import { formatPhoneOrDash } from '@/lib/phone';
import type { OrderRequest } from '../types/order-request.types';

const K = 'orderRequests.inbox';
type T = (k: string, p?: Record<string, string | number>) => string;

/** Odamning ismi: bazadagi ism → Instagram nomi → raqam → «Telegram mehmoni». */
export function requestDisplayName(r: OrderRequest, t: T): string {
  if (r.customer.fullName && !r.customer.unknown) return r.customer.fullName;
  if (r.instagram?.username) return `@${r.instagram.username}`;
  if (r.customer.phoneNumber) return formatPhoneOrDash(r.customer.phoneNumber);
  return r.source === 'bot_chat' || r.source === 'telegram'
    ? t(`${K}.guest`)
    : t('orderRequests.call.unknownName');
}

/** Oxirgi xabar bo'lmagan kanalda — nima bo'lganini qisqa aytadi. */
export function requestSummary(r: OrderRequest, t: T): string {
  switch (r.source) {
    case 'telegram':
      return r.services.length
        ? t(`${K}.summary.telegramWith`, {
            services: r.services.map((s) => s.name).join(', '),
          })
        : t(`${K}.summary.telegram`);
    case 'missed_call':
      return t(`${K}.summary.missed`, {
        count: Math.max(1, r.missedCalls ?? 1),
      });
    case 'outreach':
      return t(`${K}.summary.outreach`);
    case 'bot_chat':
      return t(`${K}.summary.botChat`);
    case 'instagram':
      return t(`${K}.summary.instagram`);
    default:
      // Javob berilgan, natijasi yozilmagan qo'ng'iroq (`sweepAnswered`).
      return r.source === 'call' && !r.firstContactAt
        ? t(`${K}.summary.callUnrecorded`)
        : t(`${K}.summary.call`);
  }
}

