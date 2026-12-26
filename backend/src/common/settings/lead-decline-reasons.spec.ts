import {
  activeDeclineReasons,
  declineReasonName,
  mergeLeadDeclineReasons,
  readLeadDeclineReasons,
} from './lead-decline-reasons';

const codes = (r: ReturnType<typeof readLeadDeclineReasons>) =>
  activeDeclineReasons(r).map((a) => a.code);

describe('voz kechish sabablari', () => {
  it('sozlanmagan korxonada bugungi olti sabab', () => {
    expect(codes(readLeadDeclineReasons(null))).toEqual([
      'price',
      'schedule',
      'not_needed',
      'went_elsewhere',
      'out_of_area',
      'other',
    ]);
  });

  it('yashirilgani chiqmaydi, «Boshqa» yashirilmaydi va oxirida turadi', () => {
    const r = mergeLeadDeclineReasons(
      {},
      {
        hidden: ['price', 'other', 'yoq'],
        own: [{ name: '  Kimyoviy   vositadan qo‘rqdi ' }],
      },
      () => 'own_00000001',
    );
    expect(r.hidden).toEqual(['price']);
    expect(codes(r)).toEqual([
      'schedule',
      'not_needed',
      'went_elsewhere',
      'out_of_area',
      'own_00000001',
      'other',
    ]);
    expect(declineReasonName('own_00000001', r)).toBe(
      'Kimyoviy vositadan qo‘rqdi',
    );
    // Yashirilgan sababning nomi eski murojaatda turaveradi.
    expect(declineReasonName('price', r)).toBe('Narx qimmat');
  });

  it('olib tashlangan sababning nomi saqlanadi, qayta qo‘shilsa kodi o‘sha', () => {
    const one = mergeLeadDeclineReasons(
      {},
      { own: [{ name: 'Hidi yoqmadi' }] },
      () => 'own_0000000a',
    );
    const gone = mergeLeadDeclineReasons(one, { own: [] });
    expect(codes(gone)).not.toContain('own_0000000a');
    expect(declineReasonName('own_0000000a', gone)).toBe('Hidi yoqmadi');
    const back = mergeLeadDeclineReasons(gone, {
      own: [{ name: 'hidi yoqmadi' }],
    });
    expect(back.own).toEqual([
      {
        code: 'own_0000000a',
        name: 'hidi yoqmadi',
        hidden: false,
        removed: false,
      },
    ]);
  });

  it('nomini o‘zgartirish kodni o‘zgartirmaydi', () => {
    const one = mergeLeadDeclineReasons(
      {},
      { own: [{ name: 'Hidi yoqmadi' }] },
    );
    const code = one.own[0].code;
    const next = mergeLeadDeclineReasons(one, {
      own: [{ code, name: 'Hid qoldi', hidden: true }],
    });
    expect(next.own).toEqual([
      { code, name: 'Hid qoldi', hidden: true, removed: false },
    ]);
  });

  it('ikki marta saqlansa (kodsiz) yangi sabab ochilmaydi', () => {
    const one = mergeLeadDeclineReasons(
      {},
      { own: [{ name: 'Hidi yoqmadi' }] },
    );
    expect(
      mergeLeadDeclineReasons(one, { own: [{ name: 'Hidi yoqmadi' }] }).own,
    ).toEqual(one.own);
    // Nomi almashtirilgan sababning eski nomi bilan yangisi — alohida sabab.
    const code = one.own[0].code;
    const two = mergeLeadDeclineReasons(one, {
      own: [{ code, name: 'Rangi ketdi' }, { name: 'Hidi yoqmadi' }],
    }).own;
    expect(two).toHaveLength(2);
    expect(two[0]).toMatchObject({ code, name: 'Rangi ketdi' });
    expect(two[1].code).not.toBe(code);
  });

  it('takror va bo‘sh nom rad etiladi', () => {
    const add = (...names: string[]) =>
      mergeLeadDeclineReasons({}, { own: names.map((name) => ({ name })) });
    expect(() => add('narx QIMMAT')).toThrow(/allaqachon bor/);
    expect(() => add("Vaqt to'g'ri kelmadi")).toThrow(/allaqachon bor/);
    expect(() => add('Hidi yoqmadi', 'hidi yoqmadi')).toThrow(/allaqachon bor/);
    expect(() => add('  ')).toThrow(/nomini yozing/);
    expect(() =>
      add(...Array.from({ length: 16 }, (_, i) => `Sabab ${i}`)),
    ).toThrow(/oshmasin/);
  });

  it('buzuq yozuv yiqitmaydi', () => {
    expect(
      readLeadDeclineReasons({ hidden: 'x', own: [1, { name: 'a' }] }),
    ).toEqual({
      hidden: [],
      own: [],
    });
  });
});
