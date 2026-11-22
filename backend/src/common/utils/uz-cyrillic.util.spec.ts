import {
  cyrillicDeep,
  newLatinDeep,
  toCyrillic,
  toNewLatin,
} from './uz-cyrillic.util';

describe('lotin → kirill', () => {
  it.each([
    ['Buyurtmangiz tayyor', 'Буюртмангиз тайёр'],
    ['Hozir yuvilmoqda', 'Ҳозир ювилмоқда'],
    ['To‘lash muddati', 'Тўлаш муддати'],
    ['Qo‘ng‘iroqda kelishiladi', 'Қўнғироқда келишилади'],
    ['Sexda yuvilmoqda', 'Сехда ювилмоқда'],
    ['Ertaga', 'Эртага'],
    ['Shanba', 'Шанба'],
    ['Ma’lumot', 'Маълумот'],
    ['Yetkazib berilmoqda', 'Етказиб берилмоқда'],
    ['Choyxona', 'Чойхона'],
    ['260 000 so‘m', '260 000 сўм'],
  ])('%s', (latin, cyr) => {
    expect(toCyrillic(latin)).toBe(cyr);
  });

  it('chet so‘z, havola va @nom tegilmaydi', () => {
    expect(toCyrillic('Click orqali to‘lov')).toBe('Click орқали тўлов');
    expect(toCyrillic('https://t.me/demo_bot')).toBe('https://t.me/demo_bot');
    expect(toCyrillic('@demo.gilam')).toBe('@demo.gilam');
  });

  it('javobda bazadagi nomlar va kodlar o‘girilmaydi', () => {
    const out = cyrillicDeep({
      statusTitle: 'Tayyor',
      status: 'packaged',
      company: { name: 'Toza Gilam', phone: '+998901234567' },
      items: [
        { name: 'Gilam yuvish', measure: '3 × 4 = 12 m²', rate: '15 000 so‘m' },
      ],
      createdAt: '2026-10-14T08:00:00.000Z',
    });
    expect(out.statusTitle).toBe('Тайёр');
    expect(out.status).toBe('packaged');
    expect(out.company.name).toBe('Toza Gilam');
    expect(out.items[0].name).toBe('Gilam yuvish');
    expect(out.items[0].rate).toBe('15 000 сўм');
    expect(out.createdAt).toBe('2026-10-14T08:00:00.000Z');
  });
});

describe('yangi o‘zbek alifbosi', () => {
  it.each([
    ['To‘lash muddati', 'Tölaş muddati'],
    ['Qo‘ng‘iroqda kelishiladi', 'Qönğiroqda kelişiladi'],
    ['Choyxona', 'Çoyxona'],
    ['Is’hoq', 'Is’hoq'],
  ])('%s', (latin, fresh) => {
    expect(toNewLatin(latin)).toBe(fresh);
  });

  it('chet so‘z va nomlar tegilmaydi', () => {
    expect(toNewLatin('Click orqali to‘lov')).toBe('Click orqali tölov');
    const out = newLatinDeep({ statusTitle: 'Shoshilinch', name: 'Shahzoda' });
    expect(out.statusTitle).toBe('Şoşilinç');
    expect(out.name).toBe('Shahzoda');
  });
});
