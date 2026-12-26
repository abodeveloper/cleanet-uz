import type { InboxItem } from '../types/order-request.types';

export type MyTodoKind = 'waiting' | 'due' | 'later';
export type MyTodoRow = {
  item: InboxItem;
  kind: MyTodoKind;
  /** Yozishmada kutyapti — yozadi; raqami bor — qo'ng'iroq; aks holda murojaatni ochadi. */
  action: 'write' | 'call' | 'open';
};

const CHAT_SOURCES = ['instagram', 'bot_chat'];

/** Oxirgi gap mijozniki va o'sha yerga yozib bo'ladi: qo'ng'iroq emas, javob kutyapti. */
const wroteLast = (i: InboxItem) =>
  CHAT_SOURCES.includes(i.source) || (!!i.chatId && i.inbox.lastMessage?.direction === 'in');

/**
 * «Murojaatlar» ro'yxatidan ish: javob kutayotganlar va vaqti kelgan qo'ng'iroqlar
 * (turidan qat'i nazar eng uzoq kutgani tepada), keyin bugungi kelgusi qo'ng'iroqlar.
 */
export function myTodoRows(items: InboxItem[], isToday: (iso: string) => boolean): MyTodoRow[] {
  const rows = items.flatMap((item): MyTodoRow[] => {
    const kind = item.inbox.group;
    if (kind !== 'waiting' && kind !== 'due' && kind !== 'later') return [];
    if (kind === 'later')
      return item.callbackAt && isToday(item.callbackAt) ? [{ item, kind, action: 'open' }] : [];
    const action =
      kind === 'waiting' && wroteLast(item) ? 'write' : item.customer.phoneNumber ? 'call' : 'open';
    return [{ item, kind, action }];
  });
  const since = (r: MyTodoRow) => new Date(myTodoSince(r) ?? 0).getTime();
  return rows.sort(
    (a, b) => Number(a.kind === 'later') - Number(b.kind === 'later') || since(a) - since(b),
  );
}

/** Mijoz qachondan beri kutyapti: xabaridan yoki kelishilgan vaqtdan. */
export const myTodoSince = ({ item, kind }: MyTodoRow): string | null =>
  kind === 'waiting' ? item.inbox.waitingSince : item.callbackAt;
