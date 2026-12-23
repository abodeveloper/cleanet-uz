import { workGrant } from '../../common/utils/service-addons.util';
import { serviceGroupKey } from '../../common/settings/service-catalog';
import { workshopAbout } from './workshop-about';

const LINES = [
  { id: 'rotor', name: 'Rotor' },
  { id: 'nozik', name: 'Nozik' },
];
const iron = {
  id: 'a1',
  name: 'Dazmol',
  leg: 'after_wash',
  price: 0,
  pay: 1500,
};
const service = (
  name: string,
  washLineId: string | null,
  over: object = {},
) => {
  const row = {
    id: name,
    name,
    itemName: name,
    washLineId,
    addons: [],
    ...over,
  };
  return {
    service: row,
    kindKey: serviceGroupKey(row),
    hasWork: false,
    hasDrying: Boolean((over as { dryingMinutes?: number }).dryingMinutes),
  };
};
const worker = (id: string, jobs: object, works: string[] = []) => ({
  id,
  fullName: `Xodim ${id}`,
  phone: '+998900000000',
  avatarUrl: null,
  role: 'washer',
  workshopJobs: jobs,
  workshopWorks: works,
});
const staff = [
  worker('ali', { wash: ['rotor'] }),
  worker('vali', { pack: ['nozik'] }, [
    workGrant(serviceGroupKey({ name: 'Parda' }), 'Dazmol'),
  ]),
  worker('soli', { pack: ['rotor'] }),
];
const data = {
  companyId: 'c',
  now: new Date(),
  lines: LINES,
  allStaff: staff,
  items: [],
  pace: {
    usual: (kind: string, job: string) =>
      kind === 'gilam' && job === 'wash' ? 45 : null,
  },
  team: {
    covers: (w: (typeof staff)[number], side: 'wash' | 'pack', line: string) =>
      Boolean(
        (w.workshopJobs as Record<string, string[]>)[side]?.includes(line),
      ),
  },
  catalog: [
    service('Gilam', 'rotor', { typeName: 'Jun', dryingMinutes: 240 }),
    service('Gilam', 'rotor', { typeName: 'Oddiy', dryingMinutes: 180 }),
    service('Parda', 'nozik', { addons: [iron] }),
    service('Divan', 'rotor', { fulfillmentScope: 'on_site' }),
  ],
} as never;
const company = {
  placeAreas: {
    drying: [
      { id: 'd1', name: 'Rotor quritish', mode: 'required', layout: {} },
    ],
  },
  washLines: [{ id: 'rotor', places: { intake: 'none', drying: ['d1'] } }],
} as never;
const about = (user: string, line: string) =>
  workshopAbout(data, company, user, line);

describe('«Bo‘lim haqida»', () => {
  it('faqat shu bo‘limning tsexda yuviladigan buyumlari, turlari bilan', () => {
    const rotor = about('ali', 'rotor')!;
    expect(rotor.kinds.map((k) => [k.name, k.types])).toEqual([
      ['Gilam', ['Jun', 'Oddiy']],
    ]);
  });

  it('yo‘lda faqat o‘z ishi belgilangan, vaqti farq qilsa oraliq', () => {
    const [gilam] = about('ali', 'rotor')!.kinds;
    expect(gilam.path.map((s) => [s.job, s.mine, s.minutes])).toEqual([
      ['wash', true, { from: 45, to: 45 }],
      ['dry', false, { from: 180, to: 240 }],
      ['pack', false, null],
    ]);
  });

  it('qo‘shimcha ish ruxsat berilgan odamniki, mijoz so‘rasa qilinadi', () => {
    const nozik = about('vali', 'nozik')!;
    expect(nozik.me).toEqual({ jobs: ['pack'], works: ['Dazmol'] });
    expect(nozik.kinds[0].path).toEqual([
      expect.objectContaining({ job: 'wash', mine: false }),
      expect.objectContaining({
        job: 'work',
        workName: 'Dazmol',
        when: 'asked',
        mine: true,
      }),
      expect.objectContaining({ job: 'pack', mine: true }),
    ]);
  });

  it('joylar bo‘lim sozlamasidan, hamkasb telefonisiz va haqsiz', () => {
    const rotor = about('ali', 'rotor')!;
    expect(rotor.places.intake).toEqual([]);
    expect(rotor.places.drying).toEqual([
      { name: 'Rotor quritish', optional: false },
    ]);
    expect(rotor.people).toEqual([
      {
        id: 'soli',
        name: 'Xodim soli',
        avatarUrl: null,
        jobs: ['pack'],
        works: [],
      },
    ]);
    expect(JSON.stringify([rotor, about('vali', 'nozik')])).not.toMatch(
      /phone|998|"pay"|price|1500/,
    );
  });

  it('begona bo‘lim yoki tsex xodimi emas — javob yo‘q', () => {
    expect(about('ali', 'boshqa')).toBeNull();
    expect(about('ali', 'all')).toBeNull();
    expect(about('menejer', 'rotor')).toBeNull();
  });
});
