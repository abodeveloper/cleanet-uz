import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Meta webhook qoidalari — sof funksiyalar (testlanadi).
 *
 * GET: Meta «Configure webhooks» da manzil saqlanganda tekshiradi —
 * `hub.mode=subscribe` va bizning `hub.verify_token` bo'lsa
 * `hub.challenge` ni o'zgarmay qaytaramiz.
 * POST: har hodisa `X-Hub-Signature-256: sha256=<HMAC(App Secret, xom tana)>`
 * bilan keladi — imzo XOM tanadan hisoblanadi (JSON qayta yozilsa mos kelmaydi).
 */
export function verifyChallenge(
  query: Record<string, unknown>,
  expectedToken: string | null,
): string | null {
  if (!expectedToken) return null;
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];
  if (mode !== 'subscribe' || typeof challenge !== 'string') return null;
  if (typeof token !== 'string' || !safeEqual(token, expectedToken)) {
    return null;
  }
  return challenge;
}

export function validSignature(
  rawBody: Buffer | undefined,
  header: string | undefined,
  appSecret: string | null,
): boolean {
  if (!rawBody || !header || !appSecret) return false;
  const [algo, sent] = header.split('=', 2);
  if (algo !== 'sha256' || !sent) return false;
  const expected = createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');
  return safeEqual(sent, expected);
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

type MetaEntry = {
  id?: string;
  time?: number;
  messaging?: Array<Record<string, unknown>>;
  changes?: Array<{ field?: string }>;
};

/**
 * Logga yoziladigan qisqa ko'rinish — xabar MATNI yozilmaydi (shaxsiy
 * ma'lumot), faqat tuzilishi: qaysi hisob, nechta xabar, qaysi maydon.
 */
export function describeWebhook(body: unknown): string {
  const b = (body ?? {}) as { object?: string; entry?: MetaEntry[] };
  const entries = Array.isArray(b.entry) ? b.entry : [];
  const parts = entries.map((e) => {
    const messaging = Array.isArray(e.messaging) ? e.messaging : [];
    const kinds = messaging.map((m) =>
      Object.keys(m)
        .filter((k) => !['sender', 'recipient', 'timestamp'].includes(k))
        .join('+'),
    );
    const fields = (Array.isArray(e.changes) ? e.changes : [])
      .map((c) => c.field)
      .filter(Boolean);
    return `${e.id ?? '?'}:[${[...kinds, ...fields].join(',')}]`;
  });
  return `${b.object ?? '?'} ${parts.join(' ')}`.trim();
}

/** Webhook'dagi bitta Direct xabari — sof ko'rinish. */
export type InstagramInbound = {
  igAccountId: string;
  /** Mijozning Instagram-scoped ID si (echo'da ham mijoz tomoni). */
  igsid: string;
  mid: string;
  /** `true` — korxona o'zi yozgan (Instagram ilovasidan yoki API'dan). */
  echo: boolean;
  text: string | null;
  attachments: { type: string; url: string | null }[];
  sentAt: Date;
  /** «Xabar yozish» reklamasidan (`message.referral`): Meta reklama ID si va `ref`. */
  adId?: string | null;
  adRef?: string | null;
};

type RawMessaging = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  read?: { mid?: string };
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    is_unsupported?: boolean;
    is_self?: boolean;
    attachments?: { type?: string; payload?: { url?: string } }[];
    referral?: { ad_id?: string | number; ref?: string; source?: string };
  };
};

/**
 * `object = instagram` hodisasidan Direct xabarlarini ajratadi. O'chirilgan,
 * qo'llab-quvvatlanmaydigan, o'ziga yozilgan va bo'sh (matnsiz ham,
 * ilovasiz ham) xabar — tashlanadi. Reaksiya, «ko'rildi» va boshqa
 * hodisalarda `message` yo'q — ular ham tashlanadi.
 */
export function parseInstagramMessages(body: unknown): InstagramInbound[] {
  const b = (body ?? {}) as {
    object?: string;
    entry?: { id?: string; messaging?: RawMessaging[] }[];
  };
  if (b.object !== 'instagram' || !Array.isArray(b.entry)) return [];
  const out: InstagramInbound[] = [];
  for (const entry of b.entry) {
    const account = entry.id;
    if (!account || !Array.isArray(entry.messaging)) continue;
    for (const ev of entry.messaging) {
      const m = ev.message;
      if (!m?.mid) continue;
      if (m.is_deleted || m.is_unsupported || m.is_self) continue;
      const echo = m.is_echo === true;
      const igsid = echo ? ev.recipient?.id : ev.sender?.id;
      if (!igsid || igsid === account) continue;
      const text = m.text?.trim() ? m.text.trim() : null;
      const attachments = (m.attachments ?? [])
        .filter((a) => a.type)
        .map((a) => ({ type: a.type!, url: a.payload?.url ?? null }));
      if (!text && !attachments.length) continue;
      out.push({
        igAccountId: account,
        igsid,
        mid: m.mid,
        echo,
        text,
        attachments,
        sentAt: new Date(ev.timestamp ?? Date.now()),
        ...(m.referral && !echo
          ? {
              adId: m.referral.ad_id != null ? String(m.referral.ad_id).slice(0, 64) : null,
              adRef: m.referral.ref?.trim() ? m.referral.ref.trim().slice(0, 64) : null,
            }
          : {}),
      });
    }
  }
  return out;
}

/** Mijoz suhbatni ko'rdi — shu xabargacha (yoki shu paytgacha) hammasi o'qilgan. */
export type InstagramRead = {
  igAccountId: string;
  igsid: string;
  mid: string | null;
  at: Date;
};

export function parseInstagramReads(body: unknown): InstagramRead[] {
  const b = (body ?? {}) as {
    object?: string;
    entry?: { id?: string; messaging?: RawMessaging[] }[];
  };
  if (b.object !== 'instagram' || !Array.isArray(b.entry)) return [];
  const out: InstagramRead[] = [];
  for (const entry of b.entry) {
    const account = entry.id;
    if (!account || !Array.isArray(entry.messaging)) continue;
    for (const ev of entry.messaging) {
      if (!ev.read) continue;
      const igsid = ev.sender?.id;
      if (!igsid || igsid === account) continue;
      out.push({
        igAccountId: account,
        igsid,
        mid: ev.read.mid ?? null,
        at: new Date(ev.timestamp ?? Date.now()),
      });
    }
  }
  return out;
}

/** Instagram javob oynasi: mijozning oxirgi xabaridan shuncha soat. */
export const INSTAGRAM_REPLY_WINDOW_HOURS = 24;

export function replyWindowOpen(
  lastInboundAt: Date | null,
  now = new Date(),
): boolean {
  if (!lastInboundAt) return false;
  return (
    now.getTime() - lastInboundAt.getTime() <
    INSTAGRAM_REPLY_WINDOW_HOURS * 3_600_000
  );
}

/** Instagram xabar matni ko'pi bilan 1000 bayt. */
export const INSTAGRAM_TEXT_MAX_BYTES = 1000;
