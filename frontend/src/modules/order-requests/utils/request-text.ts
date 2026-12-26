import { formatPhoneOrDash } from '@/lib/phone';
import type { InboxItem, OrderRequest } from '../types/order-request.types';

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

/**
 * Telegram so'rovi QAYERDA to'ldirilgan — bot formasi, Kabinet yoki AI
 * qoralamasi; eski yozuvda `unknown` (taxmin qilinmaydi). Boshqa kanalda null.
 */
export function requestVia(r: Pick<OrderRequest, 'source' | 'via'>): 'bot' | 'app' | 'ai' | 'unknown' | null {
  if (r.source !== 'telegram') return null;
  return r.via ?? 'unknown';
}

/**
 * Brauzerdagi Kabinet AI suhbatidan ochilgan murojaat (2026-12-07):
 * `bot_chat` qatori `via = 'app'` bilan — Telegram emas, operator qo'ng'iroq qiladi.
 */
export function isKabinetChatRequest(r: Pick<OrderRequest, 'source' | 'via'>): boolean {
  return r.source === 'bot_chat' && r.via === 'app';
}

/** Sarlavhadagi manba: Telegram so'rovida aniq joyi, boshqasida kanal nomi. */
export function requestSourceLabel(r: Pick<OrderRequest, 'source' | 'via'>, t: T): string {
  if (isKabinetChatRequest(r)) return t('orderRequests.sources.kabinetChat');
  const via = requestVia(r);
  return via ? t(`orderRequests.via.${via}`) : t(`orderRequests.sources.${r.source}`);
}

type RequestServiceLine = OrderRequest['services'][number];

/**
 * Buyum va miqdor — mijoz nimani bermoqchi («Gilam · 2 ta · 3×4; 2×3 m»).
 * Buyum nomi so'rovda muzlatilgan; eski yozuvda yo'q — xizmat nomi.
 */
export function requestItemText(s: RequestServiceLine): string {
  const item = s.itemName?.trim() || s.name;
  return s.detail ? `${item}: ${s.detail}` : item;
}

/** Xizmat nomi faqat buyumdan FARQ qilsa (aks holda bir so'z ikki marta). */
export function requestServiceName(s: RequestServiceLine): string | null {
  const item = s.itemName?.trim();
  return item && item.toLowerCase() !== s.name.trim().toLowerCase() ? s.name : null;
}

/** Oxirgi xabar bo'lmagan kanalda — nima bo'lganini qisqa aytadi. */
export function requestSummary(r: OrderRequest, t: T): string {
  switch (r.source) {
    case 'telegram': {
      const label = t(`${K}.summary.via.${requestVia(r)}`);
      return r.services.length
        ? t(`${K}.summary.telegramWith`, {
            label,
            services: r.services.map((s) => s.itemName?.trim() || s.name).join(', '),
          })
        : label;
    }
    case 'missed_call':
      return t(`${K}.summary.missed`, {
        count: Math.max(1, r.missedCalls ?? 1),
      });
    case 'outreach':
      return t(`${K}.summary.outreach`);
    case 'bot_chat':
      return t(isKabinetChatRequest(r) ? `${K}.summary.kabinetChat` : `${K}.summary.botChat`);
    case 'instagram':
      return t(`${K}.summary.instagram`);
    default:
      // Javob berilgan, natijasi yozilmagan qo'ng'iroq (`sweepAnswered`).
      return r.source === 'call' && !r.firstContactAt
        ? t(`${K}.summary.callUnrecorded`)
        : t(`${K}.summary.call`);
  }
}

/** «Doimiy, 6 ta buyurtma» — odam kimligi bitta qatorda. */
export function whoLine(request: OrderRequest, t: (key: string, params?: Record<string, string | number>) => string): string {
  const p = request.profile;
  if (request.customer.removed) return t('orderRequests.customer.removed');
  if (!p) return t(`orderRequests.inbox.who.notInBase`);
  return `${t(`customers.stageBadge.${p.stage}`)}, ${
    p.ordersCount > 0
      ? t(`orderRequests.inbox.who.orders`, { count: p.ordersCount })
      : t(`orderRequests.inbox.who.noOrders`)
  }`;
}

/**
 * Ro'yxat qatoridagi ikkinchi satr: oxirgi gap yoki nima bo'lgani. «Siz» — faqat
 * o'zi yozgan bo'lsa; muallifi noma'lum (Instagram ilovasidan) — bo'sh.
 */
export function requestPreview(item: InboxItem, userId: string | undefined, t: T): string {
  const { inbox } = item;
  // Mijoz oxirgi xabardan KEYIN so'rov yuborgan — qatorda yangi so'rov turadi.
  const submitted = item.source === 'telegram' ? item.submittedAt : null;
  const last = submitted && inbox.lastMessage && submitted > inbox.lastMessage.at ? null : inbox.lastMessage;
  if (!last) return requestSummary(item, t);
  const author =
    last.direction === 'in'
      ? null
      : last.byAi
        ? t(`${K}.prefixAi`)
        : last.by?.id === userId
          ? t(`${K}.prefixYou`)
          : (last.by?.fullName ?? null);
  return `${author ? `${author}: ` : ''}${
    last.text || (last.hasAttachment ? t('orderRequests.instagram.attachment') : '')
  }`;
}
