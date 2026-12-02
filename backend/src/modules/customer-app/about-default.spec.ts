import { withBotLocale } from '../telegram-bot/telegram-locale';
import { defaultAboutText } from './about-default';

describe('«Biz haqimizda» standart matni — faqat ma’lumotdan', () => {
  it('xizmat turlari va sexda yuvish', () => {
    expect(
      withBotLocale('uz', () =>
        defaultAboutText({
          kinds: ['curtain', 'carpet', 'quilt'],
          workshop: true,
          onSite: false,
        }),
      ),
    ).toBe(
      'Gilam, ko‘rpa va parda yuvamiz. Buyumlaringizni uyingizdan olib ketamiz va yuvilgach qaytarib olib kelamiz.',
    );
  });

  it('faqat joyida — olib ketish va’da qilinmaydi', () => {
    const text = withBotLocale('ru', () =>
      defaultAboutText({ kinds: ['sofa'], workshop: false, onSite: true }),
    );
    expect(text).toBe(
      'Чистим мягкую мебель. Приезжаем и чистим на месте, у вас дома.',
    );
  });

  it('turi aniq xizmat yo‘q — matn yo‘q (o‘ylab topilmaydi)', () => {
    expect(
      defaultAboutText({ kinds: ['other'], workshop: true, onSite: true }),
    ).toBeNull();
    expect(
      defaultAboutText({ kinds: [], workshop: false, onSite: false }),
    ).toBeNull();
  });
});
