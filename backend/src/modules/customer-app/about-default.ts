import type { ServiceItemKind } from '../../common/settings/service-catalog';
import { L } from '../telegram-bot/telegram-locale';

/**
 * «Biz haqimizda» standart matni — rahbar o'z matnini yozmagan bo'lsa
 * (egasi, 2026-12-02: «default description ham kerak»). FAQAT ma'lumotdan:
 * yoqilgan xizmatlarning turi va bajarish usuli (sexda / joyida). Muddat,
 * narx, yuvish usuli va'da qilinmaydi — korxona buni aytmagan (cleanet-copy).
 * Rad etilgan: bot tavsifini (`telegramBotDescription`) qo'yish — u BotFather
 * oynasi uchun yozilgan.
 */
export function defaultAboutText(input: {
  kinds: ServiceItemKind[];
  workshop: boolean;
  onSite: boolean;
}): string | null {
  const order: ServiceItemKind[] = [
    'carpet',
    'quilt',
    'pillow',
    'blanket',
    'mattress',
    'curtain',
    'sofa',
    'car_seat',
    'toy',
  ];
  const kinds = order.filter((k) => input.kinds.includes(k));
  if (!kinds.length) return null;
  const word: Record<string, () => string> = {
    carpet: () => L('gilam', 'ковры', 'carpets'),
    quilt: () => L('ko‘rpa', 'одеяла', 'quilts'),
    pillow: () => L('yostiq', 'подушки', 'pillows'),
    blanket: () => L('adyol', 'пледы', 'blankets'),
    mattress: () => L('matras', 'матрасы', 'mattresses'),
    car_seat: () => L('avto chexol', 'автомобильные чехлы', 'car seat covers'),
    toy: () => L('yumshoq o‘yinchoq', 'мягкие игрушки', 'soft toys'),
    curtain: () => L('parda', 'шторы', 'curtains'),
    sofa: () => L('yumshoq mebel', 'мягкую мебель', 'upholstered furniture'),
  };
  const words = kinds.map((k) => word[k]());
  const and = L(' va ', ' и ', ' and ');
  const list =
    words.length > 1
      ? `${words.slice(0, -1).join(', ')}${and}${words.at(-1)}`
      : words[0];
  const first = L(
    `${cap(list)} yuvamiz.`,
    `Чистим ${list}.`,
    `We clean ${list}.`,
  );
  const lines = [first];
  if (input.workshop) {
    lines.push(
      L(
        'Buyumlaringizni uyingizdan olib ketamiz va yuvilgach qaytarib olib kelamiz.',
        'Забираем вещи из дома и привозим обратно после чистки.',
        'We pick up from your home and bring everything back after cleaning.',
      ),
    );
  }
  if (input.onSite) {
    lines.push(
      input.workshop
        ? L(
            'Kerak bo‘lsa, uyingizga kelib joyida ham yuvamiz.',
            'При необходимости чистим и на месте, у вас дома.',
            'We can also clean on site, at your home.',
          )
        : L(
            'Uyingizga kelib, joyida yuvamiz.',
            'Приезжаем и чистим на месте, у вас дома.',
            'We come and clean on site, at your home.',
          ),
    );
  }
  return lines.join(' ');
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
