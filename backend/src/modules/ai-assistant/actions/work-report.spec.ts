import { UserRole } from '../../../common/enums';
import { workReportAnswer } from './work-report';

describe('xodim ishini aytadi — qaysi tugma', () => {
  it.each([
    [UserRole.DRIVER, "yo'lga chiqdim", /Yo‘lga chiqishni tasdiqlash/],
    [
      UserRole.DRIVER,
      '№ 8 ni tsexga topshirdim',
      /№ 8 buyurtmada «Tsexga topshirish»/,
    ],
    [UserRole.DRIVER, 'yetib keldim.', /Yetib keldim/],
    [UserRole.DRIVER, '№ 10 ni yetkazdim', /\*\*Hozir\*\*/],
    [UserRole.WASHER, "№ 6 ni yuvib bo'ldim", /\*\*Yuvish\*\*/],
    [UserRole.PACKAGER, '№ 2 ni qadoqladim', /\*\*Qadoqlash\*\*/],
    [UserRole.ON_SITE_WASHER, 'ishni tugatdim', /\*\*Mening vazifalarim\*\*/],
  ])('%s: «%s»', (role, said, re) => {
    const r = workReportAnswer(said, role, 'uz-latn');
    expect(r?.text).toMatch(re);
    expect(r?.text).toMatch(/hech narsa yozilmadi/);
    expect(r?.links).toHaveLength(1);
  });
  it('ruscha va kirill', () => {
    expect(
      workReportAnswer("yo'lga chiqdim", UserRole.DRIVER, 'ru')?.text,
    ).toMatch(/Откройте/);
    expect(
      workReportAnswer("yo'lga chiqdim", UserRole.DRIVER, 'uz-cyrl')?.text,
    ).toMatch(/белгилай/);
  });
  it.each([
    [UserRole.DRIVER, 'benzinga 150 ming berdim'],
    [UserRole.DRIVER, 'nechta buyurtma yetkazdim?'],
    [UserRole.DRIVER, '№ 10 ni topshirdim pulini oldim'],
    [UserRole.OPERATOR, "yo'lga chiqdim"],
    [UserRole.WASHER, 'bugun nechta yuvdim'],
  ])('%s: «%s» — bu yo‘l emas', (role, said) => {
    expect(workReportAnswer(said, role, 'uz-latn')).toBeNull();
  });
});
