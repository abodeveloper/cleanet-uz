import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Drift-guard: QABUL FORMASI joyida yuvishda tur/shoshilinch/muddat
 * so'ramasin.
 *
 * Uchalasi ham SEXNING tushunchalari: tur va va'da — buyum olib ketilganda
 * kelishiladigan muddat, shoshilinch — navbatdagi o'rin. Joyida yuvishda
 * buyum hech qayerga ketmaydi va navbat ham yo'q: yuvuvchi belgilangan
 * vaqtda manzilga boradi.
 *
 * Ilgari uchala blok ham ikkala rejimda ko'rinardi va operator «Tashrif
 * vaqti» bilan «Va'da muddati» degan ikkita sanani yonma-yon ko'rardi:
 * ikkinchisini to'ldirsa `promise_manual` yoqilib, keyin tashrif
 * ko'chirilganda muddat eski sanada qotib qolardi.
 */
describe('qabul formasi — joyida yuvishda tur, shoshilinch va muddat yo‘q', () => {
  const SRC = join(__dirname, '../..');
  const page = readFileSync(join(SRC, 'pages/CreateOrderPage.tsx'), 'utf8');
  const api = readFileSync(
    join(SRC, 'modules/follow-ups/api/follow-ups.api.ts'),
    'utf8',
  );

  it('bajarish turi — formadagi BIRINCHI tanlov', () => {
    // Rejim keyin so'ralsa, undan oldingi savollar (tur, muddat) allaqachon
    // ekranda turgan bo'ladi va joyida yuvishni tanlagan operator ularni
    // «bekor qilingan» deb tushunmaydi.
    const modeAt = page.indexOf('aria-label={t("createOrder.fields.fulfillmentMode")}');
    const typeAt = page.indexOf('aria-label={t("createOrder.fields.orderType")}');
    expect(modeAt).toBeGreaterThan(-1);
    expect(typeAt).toBeGreaterThan(-1);
    expect(modeAt).toBeLessThan(typeAt);
  });

  it('tur, shoshilinch va va’da bloklari `isOnSite` bilan yopilgan', () => {
    // Olib kelish usuli hamda tur+va'da — sahifada; shoshilinch va qaytarish
    // usuli — yig'ilgan sozlamalarda. Har biri `isOnSite ? null : (...)` ichida.
    const blocks = (src: string) => src.split('isOnSite ? null : (').slice(1);
    // Uchinchisi — qisqa tasdiqdagi «Qachon tayyor bo'ladi» qatori.
    const [pickup, type, quick, ...rest] = blocks(page);
    expect(rest).toEqual([]);
    expect(pickup).toContain('createOrder.fields.pickupMode');
    expect(type).toContain('name="promisedAt"');
    expect(quick).toContain('{readyBlock}');
    expect(page.split('name="promisedAt"')).toHaveLength(2);
    // Bo'lim faqat shu ikki joyda chiziladi: to'liq formada va shu qatorda.
    expect(page.split('{readyBlock}')).toHaveLength(3);
    expect(page).not.toContain('isUrgent');
    const extra = readFileSync(join(SRC, 'components/orders/form/OrderExtraSettings.tsx'), 'utf8');
    expect(blocks(extra)).toHaveLength(2);
    expect(blocks(extra)[0]).toContain('name="isUrgent"');
    expect(extra.indexOf('name="isUrgent"')).toBe(extra.lastIndexOf('name="isUrgent"'));
  });

  it('joyida yuvishda tashrif vaqti muddat ekani yozilgan', () => {
    expect(page).toContain('createOrder.fields.onSiteScheduledAtHint');
  });

  it('so‘rovda tur, shoshilinch va qo‘lda va’da faqat sex oqimida', () => {
    expect(api).toMatch(
      /if \(data\.fulfillmentMode !== 'on_site'\) \{[\s\S]*?payload\.orderType[\s\S]*?payload\.promisedAt[\s\S]*?payload\.isUrgent[\s\S]*?\n {6}\}/,
    );
  });

  it('muddat badge’i chaqirilganda rejim uzatiladi', () => {
    // `fulfillmentMode` uzatilmasa badge joyida yuvishni sex buyurtmasi deb
    // o'qiydi va «Topshirish muddati o'tgan» chiqaradi — ekranda aynan shu
    // ko'rinib qolgan edi.
    const detail = readFileSync(join(SRC, 'pages/OrderDetailPage.tsx'), 'utf8');
    const cell = readFileSync(
      join(SRC, 'components/orders/OrderDeadlineCell.tsx'),
      'utf8',
    );
    const list = readFileSync(join(SRC, 'pages/OrdersPage.tsx'), 'utf8');
    expect(list).toContain('<OrderDeadlineCell order={order} />');
    for (const src of [detail, cell]) {
      const badge = src.slice(src.indexOf('<DeadlineBadge'));
      expect(badge).toContain('fulfillmentMode={order.fulfillmentMode}');
      expect(badge).toContain('pickedUpAt={order.pickedUpAt}');
    }
  });

  it('diqqat chiplarida joyida yuvishda tur/shoshilinch yo‘q', () => {
    const list = readFileSync(join(SRC, 'pages/OrdersPage.tsx'), 'utf8');
    expect(list).toMatch(/isOnSiteView\s*\?\s*\[\]/);
  });

  it('ro‘yxatda joyida yuvish qatorida «Standart» yozilmaydi', () => {
    // Tur ustuni `else` shoxida «Standart» badge chizardi — jadval mavjud
    // bo'lmagan kelishuvni ko'rsatib turardi.
    const list = readFileSync(join(SRC, 'pages/OrdersPage.tsx'), 'utf8');
    const cell = list.slice(
      list.indexOf('{showTypeColumn ? ('),
      list.indexOf('orderType.standard'),
    );
    expect(cell).toContain('order.fulfillmentMode === "on_site"');
  });

  it('rejim tanlanganda takroriy ustunlar chiqmaydi', () => {
    const list = readFileSync(join(SRC, 'pages/OrdersPage.tsx'), 'utf8');
    // «Tur» joyida yuvish ko'rinishida, «Bajarish turi» esa rejim
    // tanlangach (rol scope'i yoki tab) umuman chizilmaydi.
    expect(list).toContain('const showTypeColumn = !isOnSiteView;');
    expect(list).toContain(
      'const showModeColumn = !effectiveFulfillmentMode;',
    );
    expect(list).toContain('{showModeColumn ? (');
  });

  it('joyida yuvish kartasida shoshilinch ko‘rsatilmaydi', () => {
    const card = readFileSync(join(SRC, 'pages/tasks/OnSiteTaskCard.tsx'), 'utf8');
    expect(card).not.toContain('task.isUrgent');
    expect(card).not.toContain('task.orderType');
  });
});
