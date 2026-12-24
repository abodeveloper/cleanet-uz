import { CUSTOMER_COPY } from './telegram-customer-copy';
import { withBotLocale } from './telegram-locale';
import { mediaChatText, mediaKindOf } from './telegram-media';
import type { TgMessage } from './telegram.types';

const msg = (extra: Partial<TgMessage>): TgMessage => ({
  message_id: 1,
  chat: { id: 1, type: 'private' },
  ...extra,
});

describe('mijoz botiga matnsiz media (audit 2026-11-30)', () => {
  it('ovozli xabar, rasm, video, fayl taniladi; stiker va matn — yo‘q', () => {
    expect(mediaKindOf(msg({ voice: {} }))).toBe('voice');
    expect(mediaKindOf(msg({ audio: {} }))).toBe('voice');
    expect(mediaKindOf(msg({ photo: [{}] }))).toBe('photo');
    expect(mediaKindOf(msg({ video_note: {} }))).toBe('video');
    expect(mediaKindOf(msg({ document: {} }))).toBe('document');
    expect(mediaKindOf(msg({ text: 'salom' }))).toBeNull();
    expect(mediaKindOf(msg({ photo: [] }))).toBeNull();
  });

  it('yozishma qatori: nima kelgani; izoh qo‘shiladi, «ko‘rinmaydi» deyilmaydi', () => {
    expect(mediaChatText('voice')).toMatch(/ovozli xabar yubordi$/);
    expect(mediaChatText('voice')).not.toMatch(/bo'lmaydi|ko'rinmaydi/);
    expect(mediaChatText('photo', ' shu gilam qancha? ')).toMatch(
      /rasm yubordi.*Izoh: shu gilam qancha\?$/,
    );
  });

  it('mijozga: matn bilan yozishni so‘raydi, ikki tilda', () => {
    const uz = withBotLocale('uz', () => CUSTOMER_COPY.mediaForwarded('voice'));
    const ru = withBotLocale('ru', () => CUSTOMER_COPY.mediaForwarded('photo'));
    expect(uz).toMatch(/Ovozli xabaringiz keldi/);
    expect(uz).toMatch(/matn bilan/);
    expect(uz).not.toMatch(/tushuna olmadim/i);
    expect(ru).toMatch(/Фото получено/);
    expect(ru).toMatch(/текстом/);
  });
});
