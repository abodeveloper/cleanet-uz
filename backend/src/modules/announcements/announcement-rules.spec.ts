import { readFileSync } from 'fs';
import { join } from 'path';
import {
  announcementPhase,
  audienceFits,
  botButtons,
  botCaption,
  botSendTime,
  isBotQuietHour,
  untilText,
} from './announcement-rules';

/** Toshkent vaqti → UTC Date. */
const tk = (iso: string) => new Date(`${iso}+05:00`);

describe('e’lonlar qoidalari', () => {
  it('holat — qoralama belgisi va sanalardan', () => {
    const now = tk('2026-11-27T12:00:00');
    const base = { status: 'published' as const, startsAt: tk('2026-11-27T10:00:00'), endsAt: null };
    expect(announcementPhase({ ...base, status: 'draft' }, now)).toBe('draft');
    expect(announcementPhase(base, now)).toBe('active');
    expect(announcementPhase({ ...base, startsAt: tk('2026-11-28T10:00:00') }, now)).toBe('scheduled');
    expect(announcementPhase({ ...base, endsAt: tk('2026-11-27T11:00:00') }, now)).toBe('ended');
  });

  it('kechasi (21:00–09:00) botga yuborilmaydi — ertalab 09:00 ga suriladi', () => {
    expect(isBotQuietHour(tk('2026-11-27T20:59:00'))).toBe(false);
    expect(isBotQuietHour(tk('2026-11-27T21:00:00'))).toBe(true);
    expect(isBotQuietHour(tk('2026-11-28T08:59:00'))).toBe(true);
    expect(botSendTime(tk('2026-11-27T22:30:00'))).toEqual(tk('2026-11-28T09:00:00'));
    expect(botSendTime(tk('2026-11-28T03:00:00'))).toEqual(tk('2026-11-28T09:00:00'));
    expect(botSendTime(tk('2026-11-27T10:15:00'))).toEqual(tk('2026-11-27T10:15:00'));
  });

  it('auditoriya: buyurtma berganlar / hali bermaganlar', () => {
    expect(audienceFits('all', false)).toBe(true);
    expect(audienceFits('customers', false)).toBe(false);
    expect(audienceFits('customers', true)).toBe(true);
    expect(audienceFits('prospects', true)).toBe(false);
  });

  it('bot xabari: sarlavha, matn, muddat; HTML qochiriladi; ≤ 1024', () => {
    const text = botCaption(
      { title: 'Chegirma <20%>', body: 'Matn', endsAt: tk('2026-11-30T23:59:00') },
      'uz',
    );
    expect(text).toContain('<b>Chegirma &lt;20%&gt;</b>');
    expect(text).toContain('30-noyabrgacha');
    expect(untilText(tk('2026-11-30T23:59:00'), 'ru')).toBe('до 30 ноября');
    expect(botCaption({ title: 'a', body: 'b'.repeat(2000), endsAt: null }, 'uz').length).toBeLessThanOrEqual(1024);
  });

  it('tugmalar: Kabinet havolasi bilan; voz kechish doim; havolasiz — botdagi oqim', () => {
    const a = { id: 'A1', button: 'order' as const, serviceId: 'S1' };
    const rows = botButtons(a, 'https://app.cleanet.uz/tg/co', 'uz');
    expect(rows[0].map((b) => b.web_app?.url)).toEqual([
      'https://app.cleanet.uz/tg/co/news/A1',
      'https://app.cleanet.uz/tg/co/new?service=S1&ann=A1',
    ]);
    expect(rows[1][0].callback_data).toBe('an:off:A1');
    expect(botButtons(a, null, 'uz')[0][0].callback_data).toBe('ai:order');
    expect(botButtons({ ...a, button: 'none' }, 'https://x/tg/co', 'uz')).toHaveLength(1);
  });

  it('e’lonlar moduli SMS servisiga tegmaydi — SMS kanali alohida (`announcement-sms`)', () => {
    for (const f of ['announcements.service.ts', 'announcement-broadcast.service.ts', 'announcements.module.ts']) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      expect(src).not.toMatch(/Sms|sms\//);
    }
  });
});
