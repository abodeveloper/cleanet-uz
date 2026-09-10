import { UserRole } from '../enums';
import { COMPANY_ACTIONS } from '../permissions/action-permissions';
import {
  resolveRulebook,
  sectionsForRole,
  type RuleTemplateSection,
  type StoredRuleSection,
} from './rulebook';

const TEMPLATE: RuleTemplateSection[] = [
  { key: 'general', title: 'Umumiy', body: 'Umumiy matn' },
  {
    key: 'washing',
    title: 'Yuvish',
    body: 'Yuvish matni',
    roles: [UserRole.WASHER],
  },
  {
    key: 'intake',
    title: 'Qabul',
    body: 'Qabul matni',
    action: COMPANY_ACTIONS.INTAKE_CONFIRM,
  },
];

function row(over: Partial<StoredRuleSection>): StoredRuleSection {
  return {
    key: 'general',
    title: null,
    body: null,
    roles: null,
    sortOrder: null,
    isHidden: false,
    origin: 'template',
    ...over,
  };
}

const actionRoles = () => [UserRole.PACKAGER, UserRole.COMPANY_ADMIN];

describe('resolveRulebook', () => {
  it('tegilmagan korxonada shablonning o‘zi qaytadi', () => {
    const sections = resolveRulebook(TEMPLATE, []);
    expect(sections.map((s) => s.key)).toEqual([
      'general',
      'washing',
      'intake',
    ]);
    expect(sections.every((s) => !s.customized)).toBe(true);
  });

  it('override faqat o‘z bo‘limini almashtiradi', () => {
    const sections = resolveRulebook(TEMPLATE, [
      row({ key: 'washing', body: 'Korxona matni' }),
    ]);
    const washing = sections.find((s) => s.key === 'washing');
    expect(washing?.body).toBe('Korxona matni');
    // Sarlavha berilmagan — shablonniki qoladi.
    expect(washing?.title).toBe('Yuvish');
    expect(washing?.customized).toBe(true);
    // Qolgan bo'limlar tegilmagan.
    expect(sections.find((s) => s.key === 'general')?.customized).toBe(false);
  });

  it('yashirilgan bo‘lim ro‘yxatdan chiqadi, matni esa saqlanadi', () => {
    const stored = [row({ key: 'general', isHidden: true, body: 'Eski matn' })];
    expect(resolveRulebook(TEMPLATE, stored).map((s) => s.key)).toEqual([
      'washing',
      'intake',
    ]);
    // Yashirish o'chirish emas: `isHidden` olib tashlansa matn joyida.
    const back = resolveRulebook(TEMPLATE, [{ ...stored[0], isHidden: false }]);
    expect(back.find((s) => s.key === 'general')?.body).toBe('Eski matn');
  });

  it('sozlanadigan amal auditoriyasi sozlamadan hisoblanadi', () => {
    const sections = resolveRulebook(TEMPLATE, [], actionRoles);
    expect(sections.find((s) => s.key === 'intake')?.roles).toEqual([
      UserRole.PACKAGER,
      UserRole.COMPANY_ADMIN,
    ]);
  });

  it('override rollari shablon auditoriyasini ALMASHTIRADI', () => {
    // Korxona bo'limni boshqa xodimga yo'naltirgan bo'lishi mumkin —
    // shablon roli unga qo'shilib qolsa, qoida keraksiz odamga ko'rinardi.
    const sections = resolveRulebook(
      TEMPLATE,
      [row({ key: 'intake', roles: [UserRole.DRIVER] })],
      actionRoles,
    );
    expect(sections.find((s) => s.key === 'intake')?.roles).toEqual([
      UserRole.DRIVER,
    ]);
  });

  it('faqat TARTIB o‘zgargan bo‘lim shablonni kuzatib qoladi', () => {
    // Bo'limni yuqoriga surish uning MATNINI muzlatib qo'ymasligi kerak:
    // aks holda shablon yaxshilanganda bu korxonada eski matn qolardi.
    const sections = resolveRulebook(TEMPLATE, [
      row({ key: 'washing', sortOrder: 1 }),
    ]);
    const washing = sections.find((s) => s.key === 'washing');
    expect(washing?.body).toBe('Yuvish matni');
    expect(washing?.customized).toBe(false);
    expect(sections.map((s) => s.key)).toEqual([
      'general',
      'washing',
      'intake',
    ]);
  });

  it('korxonaning o‘z bo‘limi tartib bo‘yicha qo‘shiladi', () => {
    const sections = resolveRulebook(TEMPLATE, [
      row({
        key: 'custom_abc',
        title: 'Bizning qoida',
        body: 'Matn',
        sortOrder: 5,
        origin: 'custom',
      }),
    ]);
    expect(sections.map((s) => s.key)).toEqual([
      'general',
      'custom_abc',
      'washing',
      'intake',
    ]);
  });

  it('shablondan olib tashlangan bo‘lim matni yo‘qolmaydi', () => {
    // Kalit shablonda yo'q, lekin bazada `template` origin bilan yotibdi.
    const sections = resolveRulebook(TEMPLATE, [
      row({ key: 'old_key', title: 'Eski', body: 'Eski matn', sortOrder: 99 }),
    ]);
    expect(sections.at(-1)?.key).toBe('old_key');
  });

  it('noto‘g‘ri va super_admin rollari tashlanadi', () => {
    const sections = resolveRulebook(TEMPLATE, [
      row({ key: 'general', roles: ['super_admin', 'yolgon', 'driver'] }),
    ]);
    expect(sections.find((s) => s.key === 'general')?.roles).toEqual([
      UserRole.DRIVER,
    ]);
  });

  it('sarlavhasi yoki matni bo‘sh bo‘lim ro‘yxatga tushmaydi', () => {
    const sections = resolveRulebook(TEMPLATE, [
      row({
        key: 'custom_x',
        title: 'Faqat sarlavha',
        body: '',
        origin: 'custom',
      }),
    ]);
    expect(sections.map((s) => s.key)).not.toContain('custom_x');
  });
});

describe('sectionsForRole', () => {
  it('rolsiz bo‘lim hammaga, rolli bo‘lim faqat o‘ziga ko‘rinadi', () => {
    const sections = resolveRulebook(TEMPLATE, [], actionRoles);
    const forDriver = sectionsForRole(sections, UserRole.DRIVER).map(
      (s) => s.key,
    );
    expect(forDriver).toEqual(['general']);

    const forWasher = sectionsForRole(sections, UserRole.WASHER).map(
      (s) => s.key,
    );
    expect(forWasher).toEqual(['general', 'washing']);

    // Qabul huquqi sozlamada qadoqlovchida — qoida ham unga ko'rinadi.
    const forPackager = sectionsForRole(sections, UserRole.PACKAGER).map(
      (s) => s.key,
    );
    expect(forPackager).toEqual(['general', 'intake']);
  });
});
