import { chatMediaOf, mediaHeaders, mediaOfExtra } from './telegram-media-view';
import type { TgMessage } from './telegram.types';

const msg = (m: Record<string, unknown>) => m as unknown as TgMessage;

describe('mijoz fayli — operator yozishmada ochadi', () => {
  it('rasmning eng tiniq o‘lchami olinadi', () => {
    expect(
      chatMediaOf(msg({ photo: [{ file_id: 's' }, { file_id: 'xl' }] })),
    ).toMatchObject({ kind: 'photo', fileId: 'xl' });
  });
  it('20 MB dan katta fayl belgilanadi, matnli xabarda media yo‘q', () => {
    expect(
      chatMediaOf(
        msg({ video: { file_id: 'v', file_size: 30 * 1024 * 1024 } }),
      ),
    ).toMatchObject({ tooBig: true });
    expect(chatMediaOf(msg({ text: 'salom' }))).toBeNull();
    expect(chatMediaOf(msg({ photo: [{}] }))).toBeNull();
  });
  it('saqlangan qatordan o‘qiladi, buzuq shakl — null', () => {
    const media = { kind: 'voice', fileId: 'f', mime: null, name: null };
    expect(mediaOfExtra({ media })).toEqual(media);
    expect(mediaOfExtra({ media: { kind: 'voice' } })).toBeNull();
    expect(mediaOfExtra(null)).toBeNull();
  });
  it.each(['text/html', 'image/svg+xml', 'application/javascript', null])(
    '%s fayl sayt nomidan ochilmaydi — faqat yuklab olinadi',
    (mime) => {
      const h = mediaHeaders({
        kind: 'document',
        fileId: 'f',
        mime,
        name: 'a\r\nX: 1.html',
      });
      expect(h.type).toBe('application/octet-stream');
      expect(h.disposition).toMatch(/^attachment/);
      expect(h.disposition).not.toMatch(/[\r\n]/);
    },
  );
  it('ovoz va video turi oq ro‘yxatdan', () => {
    const type = (kind: 'voice' | 'video', mime: string | null) =>
      mediaHeaders({ kind, fileId: 'f', mime, name: null }).type;
    expect(type('voice', 'audio/ogg; codecs=opus')).toBe('audio/ogg');
    expect(type('voice', 'text/html')).toBe('audio/ogg');
    expect(type('video', 'text/html')).toBe('video/mp4');
  });
});
