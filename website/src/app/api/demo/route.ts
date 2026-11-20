import { NextResponse } from 'next/server';

/**
 * Demo so'rovi. Sayt bazaga yozmaydi — so'rovni Cleanet jamoasining
 * Telegram chatiga yuboradi (`DEMO_TELEGRAM_BOT_TOKEN`, `DEMO_TELEGRAM_CHAT_ID`).
 * Sozlanmagan bo'lsa 503 — forma foydalanuvchiga xatoni aytadi, so'rov jim yo'qolmaydi.
 */
const MAX = 120;
const clean = (v: unknown) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, MAX);

// Bitta IP dan daqiqasiga 3 ta so'rov — oddiy himoya (bitta jarayon xotirasida).
const hits = new Map<string, number[]>();
const limited = (ip: string) => {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 3;
};

export async function POST(req: Request) {
  const token = process.env.DEMO_TELEGRAM_BOT_TOKEN;
  const chatId = process.env.DEMO_TELEGRAM_CHAT_ID;
  if (!token || !chatId) return NextResponse.json({ ok: false, error: 'not_configured' }, { status: 503 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  // Tuzoq maydon to'ldirilgan bo'lsa — bot. Javob «muvaffaqiyatli», lekin hech narsa yuborilmaydi.
  if (clean(body.company)) return NextResponse.json({ ok: true });

  const phone = clean(body.phone);
  if (phone.replace(/\D/g, '').length < 9) return NextResponse.json({ ok: false, error: 'phone' }, { status: 400 });

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  if (limited(ip)) return NextResponse.json({ ok: false, error: 'rate' }, { status: 429 });

  const text = [
    'Saytdan demo so‘rovi',
    `Ism: ${clean(body.name) || '—'}`,
    `Telefon: ${phone}`,
    `Xodimlar: ${clean(body.size) || '—'}`,
    `Til: ${clean(body.locale) || '—'}`,
  ].join('\n');

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => null);

  if (!res?.ok) return NextResponse.json({ ok: false, error: 'send' }, { status: 502 });
  return NextResponse.json({ ok: true });
}
