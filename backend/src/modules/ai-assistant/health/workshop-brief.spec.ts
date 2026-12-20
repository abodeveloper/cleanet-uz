import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { SystemTextService } from '../llm/system-text.service';
import type { LineAnalysis } from '../../operations/workshop-analysis';
import { acceptWorkshopBrief, namesGrounded } from './workshop-brief-rules';
import { WorkshopBriefService } from './workshop-brief.service';

const analysis: LineAnalysis = {
  status: 'queue',
  days: 30,
  workHoursOnly: true,
  main: {
    kindName: 'Parda',
    count: 24,
    totalMinutes: 540,
    dryingMinutes: 90,
    dryingUnknown: false,
    steps: [
      {
        job: { type: 'work', workName: 'Dazmol' },
        waitMinutes: 300,
        workMinutes: 30,
      },
    ],
  },
  queue: { job: { type: 'work', workName: 'Dazmol' }, waitMinutes: 300 },
  others: [],
  absence: {
    worker: 'Zulfiya Karimova',
    awayMinutes: 360,
    otherMinutes: 150,
  },
  advice: {
    type: 'grant',
    only: 'Zulfiya Karimova',
    worker: 'Nodira Soliyeva',
  },
};
const STAFF = ['Zulfiya Karimova', 'Nodira Soliyeva', 'Bekzod Aliyev'];
const FACTS =
  'Parda 24 ta, 9 soat, dazmol 5 soat. Zulfiya Karimova, Nodira Soliyeva';
const GOOD =
  'Pardalar asosan dazmolda kutyapti: 9 soatdan 5 soati shu navbatda o‘tadi. Nodiraga ham ruxsat berish yordam berishi mumkin.';

describe('AI matni tekshiruvi', () => {
  it('ma’lumotdagi son va ism o‘tadi', () => {
    expect(acceptWorkshopBrief(GOOD, FACTS, STAFF)).toBe(true);
    expect(namesGrounded('Зульфия Каримова и Нодира', FACTS, STAFF)).toBe(true);
  });

  it('kichik son ham da’vo: 4 soat ma’lumotda yo‘q', () => {
    expect(
      acceptWorkshopBrief(GOOD.replace('5 soati', '4 soati'), FACTS, STAFF),
    ).toBe(false);
  });

  it('boshqa xodim ismi — rad, kirillda ham', () => {
    expect(
      acceptWorkshopBrief(GOOD.replace('Nodiraga', 'Bekzodga'), FACTS, STAFF),
    ).toBe(false);
    expect(namesGrounded('Бекзодга рухсат беринг', FACTS, STAFF)).toBe(false);
  });

  it('ro‘yxat, markdown va uzun matn — rad', () => {
    expect(acceptWorkshopBrief(`**${GOOD}**`, FACTS, STAFF)).toBe(false);
    expect(acceptWorkshopBrief(`${GOOD}\n${GOOD}`, FACTS, STAFF)).toBe(false);
    expect(acceptWorkshopBrief(GOOD.repeat(9), FACTS, STAFF)).toBe(false);
  });
});

describe('WorkshopBriefService', () => {
  const user = (role: UserRole) =>
    ({ userId: 'u', companyId: 'c', role }) as AuthUser;
  const admin = user(UserRole.COMPANY_ADMIN);

  function build(answer: string | Error, over: Record<string, unknown> = {}) {
    const llm = {
      generateText: jest.fn(() =>
        answer instanceof Error
          ? Promise.reject(answer)
          : Promise.resolve({ text: answer, model: 'm', usage: {} }),
      ),
    };
    const usage = {
      budgetExhausted: jest.fn().mockResolvedValue(false),
      recordSystem: jest.fn().mockResolvedValue(undefined),
      notifyOwnKeyFailure: jest.fn(),
      ...over,
    };
    const companyAi = {
      resolveLlmConfig: jest.fn().mockResolvedValue({ keySource: 'platform' }),
      ...over,
    };
    const operations = {
      getWorkshopAnalysis: jest.fn().mockResolvedValue([
        { id: 'l1', name: 'Nozik', analysis },
        { id: 'l2', name: 'Rotor', analysis: { status: 'thin' } },
      ]),
    };
    const db = {
      getRepository: () => ({
        find: () => Promise.resolve(STAFF.map((fullName) => ({ fullName }))),
      }),
    };
    const service = new WorkshopBriefService(
      db as never,
      operations as never,
      new SystemTextService(companyAi as never, llm as never, usage as never),
    );
    return { service, llm, usage };
  }

  it('bir kunda bo‘lim va tilga bitta chaqiruv, sarfi korxonaga', async () => {
    const { service, llm, usage } = build(GOOD);
    const [a, b] = await Promise.all([
      service.brief(admin, 'l1', 'uz-latn'),
      service.brief(admin, 'l1', 'uz-latn'),
    ]);
    expect(a.text).toBe(GOOD);
    expect(b.text).toBe(GOOD);
    expect(llm.generateText).toHaveBeenCalledTimes(1);
    expect(usage.recordSystem).toHaveBeenCalledTimes(1);
    await service.brief(admin, 'l1', 'ru');
    expect(llm.generateText).toHaveBeenCalledTimes(2);
  });

  it('asossiz javob, xato, AI o‘chiq yoki hisob tugagan — qoida matni qoladi', async () => {
    const wrong = build(GOOD.replace('5 soati', '4 soati'));
    expect(await wrong.service.brief(admin, 'l1', 'uz-latn')).toEqual({
      analysis,
      text: null,
    });
    // Rad etilgan matn har ochishda qayta so'ralmaydi.
    await wrong.service.brief(admin, 'l1', 'uz-latn');
    expect(wrong.llm.generateText).toHaveBeenCalledTimes(1);

    const broken = build(new Error('503'));
    expect((await broken.service.brief(admin, 'l1', 'ru')).text).toBeNull();

    for (const over of [
      { resolveLlmConfig: jest.fn().mockRejectedValue(new Error('off')) },
      { budgetExhausted: jest.fn().mockResolvedValue(true) },
    ]) {
      const off = build(GOOD, over);
      expect((await off.service.brief(admin, 'l1', 'uz-latn')).text).toBeNull();
      expect(off.llm.generateText).not.toHaveBeenCalled();
    }
  });

  it('muammo yoki bo‘lim topilmasa model chaqirilmaydi', async () => {
    const { service, llm } = build(GOOD);
    for (const id of ['l2', 'yo‘q']) {
      expect(await service.brief(admin, id, 'uz-latn')).toEqual({
        analysis: { status: 'thin' },
        text: null,
      });
    }
    expect(llm.generateText).not.toHaveBeenCalled();
  });

  it('operatorga davomat va ruxsat tavsiyasi berilmaydi — chatda ham', async () => {
    const { service } = build(GOOD);
    const operator = user(UserRole.OPERATOR);
    expect((await service.brief(operator, 'l1', 'uz-latn')).analysis).toEqual({
      ...analysis,
      absence: null,
      advice: null,
    });
    expect(await service.facts(operator)).not.toContain('Zulfiya');
    expect(await service.facts(admin)).toContain('Nodira Soliyeva ga ham');
  });
});
