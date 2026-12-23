import type { InboxItem } from '../types/order-request.types';

export type MyTodoKind = 'waiting' | 'due' | 'later';
export type MyTodoRow = {
  item: InboxItem;
  kind: MyTodoKind;
  /** Yozishmada kutyapti — yozadi; raqami bor — qo'ng'iroq; aks holda murojaatni ochadi. */
  action: 'write' | 'call' | 'open';
};

const CHAT_SOURCES = ['instagram', 'bot_chat'];

/**
 * Operatorning «Hozir qilish kerak» ro'yxati — «Murojaatlar → Meniki» dagi
 * holatlardan: javob kutayotganlar, vaqti kelgan qo'ng'iroqlar, bugungi qo'ng'iroqlar.
 */
export function myTodoRows(
  lists: Partial<Record<MyTodoKind, InboxItem[]>>,
  isToday: (iso: string) => boolean,
): MyTodoRow[] {
  const row = (kind: MyTodoKind) => (item: InboxItem): MyTodoRow => ({
    item,
    kind,
    action:
      kind === 'later'
        ? 'open'
        : kind === 'waiting' && CHAT_SOURCES.includes(item.source)
          ? 'write'
          : item.customer.phoneNumber
            ? 'call'
            : 'open',
  });
  const at = (i: InboxItem) => new Date(i.callbackAt ?? 0).getTime();
  return [
    ...(lists.waiting ?? []).map(row('waiting')),
    ...[...(lists.due ?? [])].sort((a, b) => at(a) - at(b)).map(row('due')),
    ...(lists.later ?? [])
      .filter((i) => i.callbackAt && isToday(i.callbackAt))
      .sort((a, b) => at(a) - at(b))
      .map(row('later')),
  ];
}

/** Mijoz qachondan beri kutyapti: xabaridan yoki kelishilgan vaqtdan. */
export const myTodoSince = ({ item, kind }: MyTodoRow): string | null =>
  kind === 'waiting' ? item.inbox.waitingSince : item.callbackAt;
