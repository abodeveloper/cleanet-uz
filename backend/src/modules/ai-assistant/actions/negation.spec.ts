import { isNegatedCommand, noActionAnswer } from './negation';
import { parseOfficeReport } from './office-report-rules';

describe('inkor — teskari karta chiqmaydi', () => {
  it.each([
    '№ 12 ni shoshilinch qilma',
    '№ 3 ni ertaga ko‘chirma',
    '№ 3 ни эртага кўчирманг',
    'har kuni hisobot yuborma',
    'Sardor yangi zakaz bermoqchi emas',
    '№ 12 ni bekor qilma mijoz fikridan qaytdi',
    '№ 16 ga Bekzodni biriktirma',
    'не переноси заказ 3',
    'hozircha buyurtma ochma',
  ])('%s', (said) => {
    expect(isNegatedCommand(said)).toBe(true);
    expect(noActionAnswer(said)).toContain('Tushundim');
  });

  it.each([
    '№ 12 ni shoshilinch qil',
    '№ 3 ni ertaga ko‘chir',
    '№ 12 ni bekor qil, mijoz telefonni ko‘tarmayapti',
    'Umidga ayt № 2 ni shoshilinch qilmasin',
    '№ 6 izohiga yoz: bekor qilmang',
    'soat 5 da eslat № 3 ni bekor qilmaslik',
    'menga eslatma qo‘y',
    'yozma hisobot yubor',
    'yangi buyurtma och Kamola 2 ta gilam',
    '№ 12 bekor qilinmaganmi?',
    '№ 12 shoshilinch emas, olib tashla',
  ])('buyruq o‘zgarmaydi: %s', (said) =>
    expect(isNegatedCommand(said)).toBe(false),
  );

  it('o‘tgan kunga ko‘chirish', () => {
    expect(noActionAnswer('№ 3 ni kecha soat 10 ga ko‘chir')).toContain(
      'O‘tib ketgan kunga',
    );
    expect(
      noActionAnswer('kecha gaplashdik, № 3 ni ertaga soat 10 ga ko‘chir'),
    ).toBeNull();
    expect(noActionAnswer('№ 3 ni kechqurunga ko‘chir')).toBeNull();
  });

  it('muammo yo‘qligi idoraga xabar emas', () => {
    expect(parseOfficeReport('mashinam buzilmadi')).toBeNull();
    expect(parseOfficeReport('gilam yirtilmagan')).toBeNull();
    expect(parseOfficeReport('mashinam buzildi')?.topic).toBeDefined();
  });
});
