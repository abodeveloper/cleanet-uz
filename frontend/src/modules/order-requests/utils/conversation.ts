import type {
  BotChatMessage,
  ChatMediaView,
  InstagramThread,
  OrderRequest,
  OrderRequestNote,
  TelegramThread,
} from '../types/order-request.types';

export type ChatChannel = 'telegram' | 'instagram';
type Author = { fullName: string; avatarUrl: string | null };

export type ConversationEntry =
  | {
      kind: 'message';
      id: string;
      /** Xabarning o'z id si (fayl so'rovi uchun). */
      messageId: string;
      at: string;
      channel: ChatChannel;
      side: 'in' | 'ai' | 'operator';
      text: string;
      author: Author | null;
      /** Telegram fayli — alohida so'rov bilan olinadi. */
      media: ChatMediaView | null;
      /** Instagram ilovalari — tayyor havola. */
      attachments: { type: string; url: string | null }[];
      readAt: string | null;
    }
  | { kind: 'note'; id: string; at: string; text: string; by: string | null }
  | { kind: 'opened'; id: string; at: string }
  | { kind: 'missed'; id: string; at: string; count: number }
  | { kind: 'aiFailed'; id: string; at: string }
  | {
      kind: 'attempt';
      id: string;
      at: string;
      by: string | null;
      result: 'no_answer' | 'callback' | 'call_in';
    };

/**
 * Odam bilan bo'lgan HAMMA gap — bitta oqimda (egasi tasdiqlagan maket,
 * 2026-12-25): Instagram, Telegram, qo'ng'iroqlar va ichki izohlar vaqti
 * bo'yicha. Ilgari kanallar alohida tabda edi: operator Instagram'da aytilgan
 * gapni Telegram tabida ko'rmay, mijozdan qayta so'rardi.
 */
export function buildConversation(input: {
  request: Pick<
    OrderRequest,
    'source' | 'submittedAt' | 'createdAt' | 'lastMissedCallAt' | 'missedCalls' | 'attemptLog'
  >;
  telegram?: Pick<TelegramThread, 'messages'> | null;
  instagram?: Pick<InstagramThread, 'messages'> | null;
  /** Yozishma saqlana boshlashidan oldingi bot AI suhbati. */
  oldBotChat?: BotChatMessage[] | null;
  notes?: OrderRequestNote[] | null;
}): ConversationEntry[] {
  const { request: r } = input;
  const message = (
    channel: ChatChannel,
    id: string,
    at: string,
    side: 'in' | 'ai' | 'operator',
    text: string,
    more: Partial<Extract<ConversationEntry, { kind: 'message' }>> = {},
  ): ConversationEntry => ({
    kind: 'message',
    id: `${channel}-${id}`,
    messageId: id,
    at,
    channel,
    side,
    text,
    author: null,
    media: null,
    attachments: [],
    readAt: null,
    ...more,
  });
  const side = (m: { direction: 'in' | 'out'; byAi?: boolean }) =>
    m.direction === 'in' ? 'in' : m.byAi ? 'ai' : 'operator';

  const entries: ConversationEntry[] = [
    // Instagram'dagi birinchi xabar murojaatning o'zi — «ochildi» qatori ortiqcha.
    ...(r.source === 'instagram'
      ? []
      : [
          {
            kind: 'opened' as const,
            id: 'opened',
            at: r.source === 'telegram' ? (r.submittedAt ?? r.createdAt) : r.createdAt,
          },
        ]),
    ...(r.source === 'missed_call' && r.lastMissedCallAt
      ? [
          {
            kind: 'missed' as const,
            id: 'missed',
            at: r.lastMissedCallAt,
            count: r.missedCalls ?? 1,
          },
        ]
      : []),
    ...(input.telegram?.messages ?? []).map((m) =>
      message('telegram', m.id, m.sentAt, side(m), m.text, {
        author: m.sentBy ?? null,
        media: m.media ?? null,
      }),
    ),
    ...(input.instagram?.messages ?? []).map((m) =>
      message('instagram', m.id, m.sentAt, side(m), m.text ?? '', {
        author: m.sentBy ?? null,
        attachments: m.attachments,
        readAt: m.readAt ?? null,
      }),
    ),
    ...(input.oldBotChat ?? []).flatMap((m) => [
      message('telegram', `q-${m.id}`, m.at, 'in', m.question),
      m.answer
        ? message('telegram', `a-${m.id}`, m.at, 'ai', m.answer)
        : { kind: 'aiFailed' as const, id: `f-${m.id}`, at: m.at },
    ]),
    ...r.attemptLog.map((a, i) => ({
      kind: 'attempt' as const,
      id: `attempt-${i}`,
      at: a.at,
      by: a.byName ?? null,
      result: a.result,
    })),
    ...(input.notes ?? []).map((n) => ({
      kind: 'note' as const,
      id: n.id,
      at: n.createdAt,
      text: n.text,
      by: n.author?.fullName ?? null,
    })),
  ];
  // Vaqti teng bo'lsa kelgan tartibi qoladi (`sort` barqaror): eski bot
  // suhbatida savol va javobning vaqti bitta.
  return entries.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/**
 * Javob qaysi kanalga ketadi (operator tanlamagan bo'lsa): mijoz OXIRGI marta
 * qayerdan yozgan bo'lsa o'sha yerga, u yerga yozib bo'lmasa — ikkinchisiga.
 */
export function replyChannel(
  entries: ConversationEntry[],
  can: Record<ChatChannel, boolean>,
): ChatChannel | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.kind === 'message' && e.side === 'in' && can[e.channel]) return e.channel;
  }
  return can.telegram ? 'telegram' : can.instagram ? 'instagram' : null;
}
