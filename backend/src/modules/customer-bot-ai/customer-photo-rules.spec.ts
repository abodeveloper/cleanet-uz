import { customerSizes } from './customer-bot-ai-rules';
import {
  hasPhotoNote,
  imageMimeOf,
  photoChatText,
  photoNote,
  withoutPhotoNote,
} from './customer-photo-rules';

describe('mijoz rasmi → bir gapli tavsif', () => {
  it('uzun raqam (telefon, karta) tavsifga kirmaydi, bo‘sh javob — null', () => {
    expect(photoNote('Qizil gilam, 8600 1234 5678 9012 yozilgan.')).toBe(
      'Qizil gilam, … yozilgan',
    );
    expect(photoNote(' … ')).toBeNull();
    expect(photoNote('Rasmda bitta gilam')).toBe('bitta gilam');
  });
  it('tavsif mijozning so‘zi emas — o‘lcham tekshiruviga kirmaydi', () => {
    const text = photoChatText('3 ga 4 yozuvli gilam', 'shu qancha turadi?');
    expect(hasPhotoNote(text)).toBe(true);
    expect(withoutPhotoNote(text)).toBe('shu qancha turadi?');
    expect(customerSizes(withoutPhotoNote(text))).toEqual([]);
    // Savol bir qatorga yig'ilganda ham ajraladi.
    expect(withoutPhotoNote(text.replace(/\s+/g, ' '))).toBe(
      'shu qancha turadi?',
    );
  });
  it('izohsiz rasm — mijoz so‘zi bo‘sh', () => {
    expect(withoutPhotoNote(photoChatText('ko‘k palos'))).toBe('');
  });
  it('rasm turi fayl boshidan, boshqasi — null', () => {
    const b = (h: string) =>
      Buffer.concat([Buffer.from(h, 'hex'), Buffer.alloc(12)]);
    expect(imageMimeOf(b('ffd8ffe0'))).toBe('image/jpeg');
    expect(imageMimeOf(b('89504e47'))).toBe('image/png');
    expect(imageMimeOf(Buffer.from('<svg xmlns="http://x">'))).toBeNull();
  });
});
