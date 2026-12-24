import { toLatin } from '../driver-tracking/geo-place-rules';
import type { GiftRewardType } from './gift-rules';

/**
 * Shaxsiy promokod matni: ism + chegirma («DILNOZA20», «DILNOZA20MING»).
 * Mijoz kodni telefonda aytadi va o'zi yozadi — tasodifiy harflar
 * («X7K2QP») rad etilgan. Kodni topib olish xavfsiz: u faqat o'z egasiga
 * ishlaydi (`giftCodeRejection`). Son doim chegirmaning O'ZI: boshqa raqam
 * boshqa chegirmani va'da qilardi (`codePercentMismatch` bilan bir sabab).
 */
export function giftCodeName(fullName: string | null): {
  first: string;
  initial: string;
} {
  const words = toLatin(fullName ?? '')
    .normalize('NFD')
    .replace(/[^A-Za-z\s]/g, '')
    .toUpperCase()
    .split(/\s+/)
    .filter((w) => w.length > 1);
  const first = (words[0] ?? '').slice(0, 12);
  // Ismi noma'lum yoki yozib bo'lmaydigan ism.
  if (first.length < 3) return { first: 'SOVGA', initial: '' };
  return { first, initial: (words[1] ?? '').slice(0, 1) };
}

export function giftCodeValue(type: GiftRewardType, value: number): string {
  if (type === 'percent') return String(value);
  return value % 1000 === 0 ? `${value / 1000}MING` : String(value);
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Navbati bilan: DILNOZA20, DILNOZAK20 (familiya harfi), DILNOZAA20 … DILNOZAZZ20. */
export function giftCodeCandidates(
  fullName: string | null,
  type: GiftRewardType,
  value: number,
): string[] {
  const { first, initial } = giftCodeName(fullName);
  const tail = giftCodeValue(type, value);
  const middles = [
    '',
    ...(initial ? [initial] : []),
    ...LETTERS,
    ...LETTERS.flatMap((a) => LETTERS.map((b) => a + b)),
  ];
  return [...new Set(middles.map((m) => `${first}${m}${tail}`))];
}
