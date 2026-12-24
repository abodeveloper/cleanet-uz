import { customerSizes, detectReplyLang } from './customer-bot-ai-rules';
import {
  CUSTOMER_VOICE_DAILY_CHAT,
  CUSTOMER_VOICE_DAILY_COMPANY,
  CustomerVoiceQuota,
  browserAudioMime,
  heardText,
  spokenSizesToDigits,
} from './customer-voice-rules';

describe('mijoz ovozi → matn', () => {
  it.each([
    ["uchga to'rt gilam qancha", '3 ga 4 gilam qancha'],
    ["uch metrga to'rt metr", '3 ga 4 metr'],
    ['uch ga to‘rt yarim.', '3 ga 4,5.'],
    ['ikki yarimga uch', '2,5 ga 3'],
    ['ikkita gilam, bittasi katta', '2 ta gilam, bittasi katta'],
    ["o'n ikki metr palos", '12 metr palos'],
    ['учга тўрт', '3 ga 4'],
    ['besh kilo ko‘rpa', '5 kilo ko‘rpa'],
  ])('«%s» → «%s»', (said, want) => {
    expect(spokenSizesToDigits(said)).toBe(want);
  });

  it.each([
    'bir gilam bor edi',
    'ertaga kelasizlarmi?',
    'uyga olib kelasizmi',
    'birga yuvasizlarmi',
    'Сколько стоит ковёр 3 на 4?',
    'gilam 3x4, narxi qancha?',
    'besh, olti kun bo‘ldi',
  ])('«%s» tegilmaydi', (said) => {
    expect(spokenSizesToDigits(said)).toBe(said);
  });

  it('o‘lcham mavjud tekshiruvga yetib boradi', () => {
    expect(customerSizes(heardText("Uchga to'rt gilam nechi pul")!)).toEqual([
      '3x4',
    ]);
  });

  it('til saqlanadi, shovqin — null', () => {
    expect(detectReplyLang(heardText('Сколько стоит ковёр?')!)).toBe('ru');
    expect(heardText('  ')).toBeNull();
    expect(heardText('...')).toBeNull();
  });

  it('brauzer yozuvi turi: ovoz — ha, boshqa fayl — yo‘q', () => {
    expect(browserAudioMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(browserAudioMime('video/webm')).toBe('audio/webm');
    expect(browserAudioMime('audio/x-m4a')).toBe('audio/mp4');
    expect(browserAudioMime('text/html')).toBeNull();
    expect(browserAudioMime(undefined)).toBeNull();
  });

  it('kunlik chegara: chat va korxona, bir kundan keyin ochiladi', () => {
    const q = new CustomerVoiceQuota();
    for (let i = 0; i < CUSTOMER_VOICE_DAILY_CHAT; i++) {
      expect(q.take('c', 'a', 1000)).toBe(true);
    }
    expect(q.take('c', 'a', 1000)).toBe(false);
    expect(q.take('c', 'b', 1000)).toBe(true);
    expect(q.take('c', 'a', 1000 + 25 * 3_600_000)).toBe(true);
    const many = new CustomerVoiceQuota();
    for (let i = 0; i < CUSTOMER_VOICE_DAILY_COMPANY; i++) {
      many.take('c', `chat${i}`, 1000);
    }
    expect(many.take('c', 'yangi', 1000)).toBe(false);
    expect(many.take('boshqa', 'yangi', 1000)).toBe(true);
  });
});
