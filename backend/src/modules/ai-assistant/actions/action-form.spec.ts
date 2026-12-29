import {
  abilityAnswer,
  abilityOf,
  ACTION_KIND_RULES,
  ACTION_KINDS,
  commandOf,
  politeCommand,
  prepareActionSpec,
  type ActionKind,
} from './action-form';
import {
  ASSISTANT_ACTION_TYPES,
  actionsForRole,
  isActionRequest,
  isMoneyAction,
} from './assistant-actions';
import { askText, directCommandOf } from './direct-command';
import {
  parseCallRequest,
  parseNoteRequest,
  parseReminderRequest,
  parseStaffMessage,
} from './explicit-actions';
import { parseCustomerMessage } from './customer-message-rules';
import { parseCancelRequest } from './order-action-rules';
import { parseReportRequest } from './report-rules';
import { parseReschedule } from './schedule-rules';
import { parseOrderChange } from './order-change-rules';
import { plainUzbek } from '../../../common/utils/uz-dialect.util';
import { UserRole } from '../../../common/enums';

const ALL = ASSISTANT_ACTION_TYPES;
const make = (said: string, args: Record<string, unknown>, shown = '') =>
  commandOf(args, ALL, { said, shown });
const command = (said: string, args: Record<string, unknown>, shown = '') => {
  const r = make(said, args, shown);
  if ('reason' in r) throw new Error(r.reason);
  return r.command;
};

/** Har tur uchun bitta to'liq shakl — qolip qoidalarga tushishi shart. */
const FULL: Record<ActionKind, Record<string, string>> = {
  urgent: { order: '12' },
  urgent_off: { order: '12' },
  assign_worker: { order: '12', person: 'Javohir' },
  release_worker: { order: '12' },
  move_order: { order: '12', when: 'ertaga soat 15' },
  deadline: { order: '12', when: 'ertaga soat 15' },
  make_express: { order: '12' },
  make_standard: { order: '12' },
  order_note: { order: '12', text: 'uyda it bor' },
  cancel_order: { order: '12', text: 'fikridan qaytdi' },
  new_order: { text: 'Aziz, 90 123 45 67, 2 ta gilam' },
  remind_me: { when: 'ertaga soat 9 da', text: 'soliqni tolash' },
  move_reminder: { when: 'ertaga soat 10', text: 'soliq' },
  report: { when: 'har kuni soat 19 da', text: 'bugungi tushum' },
  remind_staff: {
    person: 'Umid',
    when: 'ertaga soat 9 da',
    text: 'hisobot topshirsin',
  },
  message_staff: { person: 'Umid', text: 'ertaga ertaroq kelsin' },
  message_group: { person: 'haydovchilar', text: 'ertaga 8 da kelishsin' },
  message_customer: { order: '12', text: 'ertaga boramiz' },
  tell_office: { person: 'rahbar', text: 'mashina buzildi' },
  watch_order: { order: '12', text: 'tayyor bolsa' },
  watch_metric: { text: 'tushum 5 mln dan oshsa' },
  plan_call: { person: 'Malika Rahimova', when: 'ertaga soat 11 da' },
  complaint_open: { order: '12', text: 'dogi ketmabdi' },
  complaint_close: { order: '12', text: 'qayta yuvib berdik' },
  absent: { person: 'Umid', text: 'kasal' },
};

describe('model bo‘laklari → qolip buyruq', () => {
  it.each(ACTION_KINDS)('%s — qoidalar qolipni taniydi', (kind) => {
    const form = FULL[kind];
    const text = command(Object.values(form).join('\n'), { kind, ...form });
    expect(directCommandOf(text) !== null || isActionRequest(text)).toBe(true);
  });

  it('bo‘laklar o‘z joyiga tushadi', () => {
    const of = (kind: ActionKind) =>
      command(Object.values(FULL[kind]).join('\n'), { kind, ...FULL[kind] });
    expect(parseReminderRequest(of('remind_me'))).toMatchObject({
      time: '09:00',
      note: 'soliqni tolash',
    });
    expect(parseReminderRequest(of('remind_staff'))?.person).toMatchObject({
      name: 'Umid',
      strict: true,
    });
    expect(parseReportRequest(of('report'))).toMatchObject({ time: '19:00' });
    expect(parseStaffMessage(of('message_staff'))).toMatchObject({
      name: 'Umid',
      text: 'ertaga ertaroq keling',
    });
    expect(parseCustomerMessage(of('message_customer'))).toMatchObject({
      orderRef: '12',
      explicit: true,
    });
    expect(parseNoteRequest(of('order_note'))).toEqual({
      orderRef: '12',
      note: 'uyda it bor',
    });
    expect(parseCallRequest(of('plan_call'))).toMatchObject({ time: '11:00' });
    expect(parseReschedule(of('move_order'))?.window).toBeTruthy();
    expect(parseOrderChange(of('deadline'))).toMatchObject({
      kind: 'deadline',
    });
    expect(directCommandOf(of('cancel_order'))?.kind).toBe('cancel_order');
    expect(directCommandOf(of('new_order'))?.kind).toBe('create_order');
  });

  it('sabab va ism kesilmaydi', () => {
    expect(
      parseCancelRequest(
        command('15 kerak emas ekan', {
          kind: 'cancel_order',
          order: '15',
          text: 'kerak emas ekan',
        }),
      ),
    ).toMatchObject({ orderRef: '15', reason: 'kerak emas ekan' });
    expect(
      parseCancelRequest('№ 15 ni bekor qil, kerak emas ekan').reason,
    ).toBe('kerak emas ekan');
    const assign = (person: string) =>
      command(`15 ga ${person} borsin`, {
        kind: 'assign_worker',
        order: '15',
        person,
      });
    expect(assign('Javohirga')).toContain(' Javohirni ');
    expect(assign('Olga')).toContain(' Olgani ');
  });

  it('kunga uzaytirish', () => {
    expect(
      parseOrderChange(
        command('№ 4 ning muddatini uzaytir ikki kunga', {
          kind: 'deadline',
          order: '4',
          when: 'ikki kunga',
        }),
      ),
    ).toMatchObject({ kind: 'deadline', addDays: 2 });
  });
});

describe('model o‘zidan qo‘sha olmaydi', () => {
  it.each([
    // Summa, manzil, ism, kun, raqam — hech biri aytilmagan.
    [
      'Aziz 90 123 45 67 gilami bor',
      { kind: 'new_order', text: 'Aziz, 90 123 45 67, Chilonzor 5' },
    ],
    [
      'Aziz 90 123 45 67 gilami bor',
      { kind: 'new_order', text: 'Aziz, 90 123 45 76' },
    ],
    [
      '12 ga haydovchi qo‘y',
      { kind: 'assign_worker', order: '12', person: 'Bekzod' },
    ],
    ['12 ni surib qo‘y', { kind: 'move_order', order: '12', when: 'ertaga' }],
    ['shoshilinch qil', { kind: 'urgent', order: '12' }],
  ])('%s', (said, args) => {
    expect(make(said, args)).toHaveProperty(
      'reason',
      expect.stringContaining('Xodim aytmagan'),
    );
  });

  it('pul turi modelga berilmaydi (egasining qoidasi)', () => {
    for (const k of ACTION_KINDS) {
      expect(isMoneyAction(ACTION_KIND_RULES[k].type)).toBe(false);
    }
  });

  it.each([
    ['Umidga ayt ertaga kelmasin', 'ertaga kel'],
    ['Umidga ayt № 6 ni yuvish kerak emas', '№ 6 ni yuvish kerak'],
    ['Umidga ayt bugun emas ertaga kelsin', 'bugun ertaga kelsin'],
  ])('inkori tushgan matn yuborilmaydi: %s', (said, text) => {
    expect(
      make(said, { kind: 'message_staff', person: 'Umid', text }),
    ).toHaveProperty('reason');
  });

  it('vaqt oldingi JAVOBDAN olinmaydi, raqam va ism — olinadi', () => {
    const shown = 'Eng yaqini — Javohir Rahmonov. № 15, qarzi 300 ming';
    expect(
      make(
        'shuni ko‘chir',
        { kind: 'move_order', order: '15', when: 'ertaga' },
        `${shown}, ertaga`,
      ),
    ).toHaveProperty('reason');
    expect(
      command(
        'eng yaqinini shunga qo‘y',
        { kind: 'assign_worker', order: '15', person: 'Javohir Rahmonov' },
        shown,
      ),
    ).toBe('№ 15 ga Javohir Rahmonovni biriktir');
  });

  it('so‘z bilan aytilgan soat raqamga o‘girilgan bo‘lsa — bir xil', () => {
    expect(
      command('15 ni ertaga soat uchga qo‘y', {
        kind: 'move_order',
        order: 15,
        when: 'ertaga soat 15',
      }),
    ).toBe('№ 15 vaqtini ertaga soat 15 ga ko‘chir');
  });

  it('telefon boshqacha ajratilsa ham o‘sha raqam', () => {
    expect(
      command('Aziz 901234567 gilami bor ekan', {
        kind: 'new_order',
        text: 'Aziz, 90 123 45 67, gilam',
      }),
    ).toContain('90 123 45 67');
  });

  it('faqat mijoz qo‘shish — buyurtma emas', () => {
    const form = { kind: 'new_order', text: 'Aziz, 90 123 45 67' };
    expect(make("Yangi mijoz qo'sh: Aziz, 90 123 45 67", form)).toEqual({
      reason: expect.stringContaining('Mijozlar'),
    });
    expect(
      command("Yangi mijoz qo'sh: Aziz, 90 123 45 67, gilam yuvdiradi", form),
    ).toMatch(/^Yangi buyurtma och/);
  });

  it('yetishmagan narsa nomi bilan aytiladi, huquqsiz tur — rad', () => {
    expect(make('haydovchi biriktir', { kind: 'assign_worker' })).toEqual({
      reason: expect.stringMatching(/qaysi buyurtma.*kim/),
    });
    expect(
      commandOf({ kind: 'urgent', order: '5' }, ['remind_me'], {
        said: '5',
        shown: '',
      }),
    ).toEqual({ reason: expect.stringContaining('huquqi') });
  });

  it('vositada faqat shu lavozimga ochiq turlar', () => {
    const kinds = (role: UserRole) =>
      prepareActionSpec(actionsForRole(role))!.parameters.properties.kind
        .enum as string[];
    expect(kinds(UserRole.COMPANY_ADMIN)).toContain('assign_worker');
    expect(kinds(UserRole.WASHER)).not.toContain('assign_worker');
    expect(kinds(UserRole.WASHER)).toContain('remind_me');
    expect(prepareActionSpec([])).toBeNull();
    for (const k of ACTION_KINDS) {
      expect(ALL).toContain(ACTION_KIND_RULES[k].type);
    }
  });
});

describe('«… olasanmi?»', () => {
  it.each([
    ['№ 15 ni shoshilinch qila olasanmi?', '№ 15 ni shoshilinch qil'],
    [
      '50 ming taksiga chiqim yozib bera olasizmi',
      '50 ming taksiga chiqim yozib ber',
    ],
    ['Umidga ayta olasanmi, ertaga kelsin', 'Umidga ayt, ertaga kelsin'],
    ['№ 15 ни шошилинч қила оласанми?', '№ 15 ни шошилинч қил'],
    ['Buni bilib olasanmi?', 'Buni bilib olasanmi?'],
    ['Qarzdorlar kim?', 'Qarzdorlar kim?'],
  ])('%s', (said, want) => expect(politeCommand(said).text).toBe(want));

  it.each([
    ['Chiqim yoza olasanmi?', 'record_expense'],
    ['CHiqim yozolasanmi ?', 'record_expense'],
    ['Buyurtma ocha olasanmi?', 'create_order_draft'],
    ['Xodimlarga vazifa bera olasanmi?', 'message_staff'],
    ['Eslatma qo‘ya olasanmi?', 'remind_me'],
    ['Ты можешь записать расход?', 'record_expense'],
    ['№ 15 ni bekor qila olasanmi?', null],
    ['Buyurtmalarni ko‘rsata olasanmi?', null],
    ['Bugungi chiqimlarni ayta olasanmi?', null],
    ['Xodimlar haqida ayta olasanmi?', null],
    ['Buyurtmani topa olasanmi?', null],
    ['Bugun nechta buyurtma bor?', null],
    ['Buyurtmani kim ochgan?', null],
  ])('%s → %s', (said, type) => expect(abilityOf(said)).toBe(type));

  it('javob rost: ochiq, pul o‘chiq, huquq yo‘q', () => {
    expect(abilityAnswer('record_expense', 'yes', 'uz')).toMatch(
      /^Ha.*85 ming/,
    );
    expect(abilityAnswer('record_expense', 'money_off', 'uz')).toMatch(
      /AI yordamchi/,
    );
    expect(abilityAnswer('cancel_order', 'no', 'ru')).toMatch(/нет права/);
  });
});

describe('qoidalarning o‘zi tuzatilgan joylar', () => {
  it('«menga aytib qo‘y» — mijozga xabar emas', () => {
    expect(
      parseCustomerMessage("№ 4 tayyor bo'lsa menga aytib qo'y"),
    ).toBeNull();
    expect(
      parseCustomerMessage('№ 4 mijoziga ayt, ertaga boramiz'),
    ).not.toBeNull();
  });
  it('«yozib qo‘y» — pul gapi oxirida chiqim, boshqa joyda emas', () => {
    const kind = (t: string) => directCommandOf(t)?.kind ?? null;
    expect(kind("85 ming benzin uchun chiqim yozib qo'y")).toBe('money');
    expect(kind("Kimyoviy vositaga 300 ming berdik, yozib qo'y")).toBe('money');
    expect(kind("№ 12 izohiga yozib qo'y: 200 000 to'landi")).toBeNull();
    expect(kind("Umidga yozib qo'y 85 ming benzinga olsin")).toBeNull();
    expect(kind("Kamolaga 100 ming qarzi bor deb yozib qo'y")).toBeNull();
  });
  it('vazifa va topshiriq — xodimga xabar', () => {
    expect(
      parseStaffMessage("Dilnozaga vazifa ber: qarzdorlarga qo'ng'iroq qilsin"),
    ).toMatchObject({
      name: 'Dilnoza',
      text: "qarzdorlarga qo'ng'iroq qiling",
    });
    expect(
      isActionRequest('Dilnozaga topshiriq ber, Kamolaga tel qilsin'),
    ).toBe(true);
    expect(isActionRequest('Umidga qanday vazifa berilgan?')).toBe(false);
    expect(isActionRequest('Umidga vazifa berma')).toBe(false);
  });
  it('«Malika» ning «-ka» si qo‘shimcha emas', () => {
    expect(
      parseCustomerMessage('Malika Rahimovaga buyurtmangiz tayyor deb yoz'),
    ).toMatchObject({
      who: 'Malika Rahimova',
      text: 'buyurtmangiz tayyor',
    });
    expect(
      parseCustomerMessage('Otabekka ertaga boramiz deb yoz'),
    ).toMatchObject({ who: 'Otabek' });
  });
  it('«uzaytir ikki kunga» — tartibi boshqacha', () => {
    expect(
      parseOrderChange('№ 4 ning muddatini uzaytir ikki kunga'),
    ).toMatchObject({ addDays: 2 });
  });
  it('izoh fe’lsiz, «esimga tushir» — eslatma', () => {
    expect(isActionRequest('№ 15 ga izoh: uyda it bor')).toBe(true);
    expect(
      parseReminderRequest(
        plainUzbek('Menga ertaga soat 9 da soliqni to‘lashni esimga tushir'),
      ),
    ).toMatchObject({ time: '09:00' });
  });
});

describe('server savolidan keyin: buyruqni qoida o‘qimagan bo‘lsa ham davom etadi', () => {
  const after = (
    said: string,
    ask: Parameters<typeof askText>[0],
    answer: string,
  ) =>
    directCommandOf(answer, [
      { role: 'user', text: said },
      { role: 'assistant', text: askText(ask, 'uz-latn') },
    ]);
  const SAID = 'Karim aka 90 123 45 67 shu odamnikiga borib kelish kerak ekan';

  it('misollarni qoidaning o‘zi tanimaydi', () => {
    expect(directCommandOf(SAID)).toBeNull();
    expect(directCommandOf('15 ni o‘chir')).toBeNull();
  });
  it('yangi buyurtma: tugma va tafsilot', () => {
    const ask = { id: 'create_details' as const, missing: ['items' as const] };
    for (const t of [
      'Bilmayman, shundayligicha och',
      '3 ta gilam, ertaga soat 14 da',
    ]) {
      expect(after(SAID, ask, t)).toMatchObject({
        kind: 'create_order',
        command: SAID,
        answers: [{ ask: 'create_details', text: t }],
      });
    }
    expect(
      after(SAID, { id: 'create_ready' }, 'vaqti ertaga 15:00'),
    ).toMatchObject({
      kind: 'create_order',
      command: SAID,
    });
  });
  it('ikkinchi savoldan keyin ham boshlang‘ich gap topiladi', () => {
    expect(
      directCommandOf('3 ta gilam', [
        { role: 'user', text: SAID },
        { role: 'assistant', text: askText({ id: 'create_name' }, 'uz-latn') },
        { role: 'user', text: 'Karim' },
        {
          role: 'assistant',
          text: askText(
            { id: 'create_details', missing: ['items'] },
            'uz-latn',
          ),
        },
      ]),
    ).toMatchObject({
      command: SAID,
      answers: [{ text: 'Karim' }, { text: '3 ta gilam' }],
    });
  });
  it('bekor qilish sababi', () => {
    expect(
      after('15 ni o‘chir', { id: 'cancel_reason' }, 'mijoz fikridan qaytdi'),
    ).toMatchObject({
      kind: 'cancel_order',
      context: { orderRef: '15' },
    });
  });
});
