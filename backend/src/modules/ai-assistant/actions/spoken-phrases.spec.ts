import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { matchesAny } from './action-text.util';
import { parseApproval } from './approval-rules';
import {
  ALERT_STOP_INTENT,
  ASSIGN_DRIVER_INTENT,
  isActionRequest,
  URGENT_CLEAR_INTENT,
  URGENT_INTENT,
  WATCH_INTENT,
} from './assistant-actions';
import { directCommandOf } from './direct-command';
import {
  parseCallRequest,
  parseNoteRequest,
  parseReminderRequest,
  parseStaffMessage,
} from './explicit-actions';
import { parseLeadOutcome } from './lead-outcome-rules';
import { parseComplaintClose, parseOrderChange } from './order-change-rules';
import { isMoveRequest, parseReach } from './reminder-rules';
import { parseReschedule } from './schedule-rules';
import { isLeadAssign, parseAbsence } from './staff-day-rules';

/**
 * Og'zaki gaplar ro'yxati (2026-12-25). Buyruqlar ko'paygani sari ikki xavf:
 * odobli yoki sheva shakli tanilmaydi, yoki BIR buyruq boshqasiga o'xshab
 * ketadi («85 minglik chiqimiga ruxsat ber» yangi chiqim kartasini berardi).
 * Yangi amal qo'shilsa — gaplari shu yerga ham.
 */
const newer = (q: string): string => {
  const direct = directCommandOf(q, [])?.kind;
  if (direct) return direct;
  const approval = parseApproval(q);
  if (approval) return approval.kind + (approval.accept ? '+' : '-');
  if (isLeadAssign(q)) return 'give';
  const absence = parseAbsence(q);
  if (absence) return `abs:${absence.kind}:${absence.day}`;
  const lead = parseLeadOutcome(q);
  if (lead?.result === 'declined') return `declined:${lead.reason}`;
  if (lead?.result === 'callback') return `callback:${lead.when ? 't' : '?'}`;
  if (lead) return lead.result;
  const complaint = parseComplaintClose(q);
  if (complaint) return `compl:${complaint.resolution}`;
  const change = parseOrderChange(q);
  if (change?.kind === 'type') return change.to;
  if (change) return `deadline:${change.window || change.addDays ? 't' : '?'}`;
  const reach = parseReach(q);
  if (reach) return `reach:${reach}`;
  const move = parseReschedule(q);
  return move ? `move:${move.window ? 't' : '?'}` : '-';
};

const older = (q: string): string => {
  const direct = directCommandOf(q, [])?.kind;
  if (direct) return direct;
  if (parseReminderRequest(q)) return 'remind';
  if (parseNoteRequest(q)) return 'note';
  if (parseStaffMessage(q)) return 'msg';
  if (isMoveRequest(q)) return 'snooze';
  if (matchesAny(URGENT_CLEAR_INTENT, q)) return 'unurgent';
  if (matchesAny(URGENT_INTENT, q)) return 'urgent';
  if (matchesAny(ALERT_STOP_INTENT, q)) return 'stop';
  if (matchesAny(ASSIGN_DRIVER_INTENT, q)) return 'assign';
  if (parseCallRequest(q)) return 'call';
  return matchesAny(WATCH_INTENT, q) ? 'watch' : '-';
};

const NEWER: Record<string, string[]> = {
  no_answer: [
    'Kamola trubkani ko‘tarmayapti',
    'Kamola go‘shakni olmadi',
    'Kamola tel ko‘tarmadi',
    'Kamolaga chiqolmadim',
    'Kamolaga tushib bo‘lmadi',
    'Kamola bilan bog‘lana olmadim',
    'Kamolaning telefoni o‘chiq',
    'Kamola javob bermadi 2 marta',
    'Камола трубкани кўтармади',
    'Камола не взяла трубку',
    'до Камолы не дозвонился',
    'Kamola aloqaga chiqmadi',
  ],
  'declined:price': [
    'Kamola qimmat deb rad etdi',
    'Kamola olmayman dedi, qimmat',
    'Kamola kerak emas dedi, narxi qimmat ekan',
    'Камола отказалась, дорого',
  ],
  'declined:not_needed': [
    'Kamola kerak emas dedi',
    'Kamola fikridan qaytdi',
    'Kamola endi kerak emas ekan',
  ],
  'declined:went_elsewhere': [
    'Kamola boshqa joyga berib yuboribdi, voz kechdi',
  ],
  'callback:t': [
    'Kamola ertaga tel qiling dedi',
    'Kamola bir soatdan keyin qo‘ng‘iroq qilishimni so‘radi',
    'Kamola kechqurun gaplashamiz dedi',
    'Kamola dushanba kuni telefon qilasiz dedi',
    'Камола просила перезвонить вечером',
  ],
  'abs:sick:0': [
    'Umid bugun kela olmaydi, tobi yo‘q',
    'Umid kasal ekan, bugun chiqmaydi',
    'Umid ishga kelmadi kasal bo‘lib qolibdi',
    'Умид заболел, сегодня не выйдет',
  ],
  'abs:leave:0': [
    'Umid bugun yo‘q, javob so‘ragan',
    'Umid bugun ta’tilda, kelmaydi',
    'Umid ruxsat so‘radi, bugun kelmaydi',
  ],
  'abs:unexcused:0': ['Umid sababsiz kelmadi', 'Umid ogohlantirmasdan kelmadi'],
  give: [
    'Kamola murojaatini Jasurga bering',
    'Kamolaning murojaatini Jasurga o‘tkazib yubor',
    'Kamola murojaati Jasurga berilsin',
    'Kamolaning zayavkasini Jasurga ber',
    'передай заявку Камолы Жасуру',
  ],
  'expense+': [
    'Bekzodning benzin xarajatini tasdiqlang',
    'Bekzodning benzin pulini tasdiqla',
    'Bekzodning rasxodini tasdiqla',
    'Bekzodning 85 minglik chiqimiga ruxsat ber',
    'Bekzodning chiqimi to‘g‘ri, tasdiqlayman',
  ],
  'expense-': ['Bekzodning chiqimini rad qil: chek yo‘q'],
  'waiver+': [
    '12-buyurtma kechishini tasdiqla',
    '№ 12 dagi kechishga ruxsat ber',
  ],
  'deadline:t': [
    '№ 12 muddatini juma kuniga o‘tkaz',
    '№ 12 ni 28-dekabrga tayyor qilamiz, muddatini o‘zgartir',
    '№ 12 srokini ertaga qo‘y',
  ],
  express: [
    '№ 12 tezkor bo‘lsin',
    '№ 12 ni tezkorga o‘zgartir',
    '№ 12 ni ekspress qil',
  ],
  standard: ['№ 12 oddiy bo‘lsin', '№ 12 ni standart qilib qo‘y'],
  'move:t': [
    '№ 12 ni ertaga olib kelishga qo‘y',
    '№ 12 ga ertaga soat 3 da borilsin',
    '№ 12 yetkazishni ertaga tushdan keyinga qoldir',
    '№ 12 mijozi ertaga soat 11 da keling dedi',
  ],
  'reach:paid': [
    '№ 12 pulini berganda ayt',
    '№ 12 pul tushsa ayt',
    '№ 12 to‘lov qilinsa xabar ber',
  ],
  'reach:packaged': ['№ 12 bitsa ayt', '№ 12 tayyor bo‘lishi bilan ayt'],
  'compl:rewash': [
    '№ 5 shikoyati hal bo‘ldi, qayta yuvib berdik',
    '№ 5 shikoyatni yopib qo‘y: qayta yuvildi',
  ],
  'compl:apology': ['№ 5 shikoyatini yop, mijozdan uzr so‘radik'],
};
const OLDER: Record<string, string[]> = {
  urgent: [
    '№ 12 ni shoshilinch qiling',
    '№ 12 shoshilinch bo‘lsin',
    '№ 12 ni shoshilinchga oling',
    '№ 12 ni birinchi navbatga qo‘ying',
  ],
  unurgent: [
    '№ 12 dan shoshilinchni olib tashlang',
    '№ 12 endi shoshilinch emas',
  ],
  remind: [
    'ertaga soat 9 da soliqni eslating',
    'Menga 2 soatdan keyin eslatib qo‘ying: kassa',
    'Soat 5 da esimga sol: ustaga telefon',
  ],
  note: ['№ 12 izohiga yozing: it bor', '№ 12 ga izoh qo‘shing: domofon 45'],
  msg: [
    'Umidga ayting: tezroq kelsin',
    'Umidga xabar yuboring: majlis soat 5 da',
    'Umidga yozib yuboring: kelsin',
  ],
  snooze: ['eslatmani 1 soatga suring'],
  assign: [
    '№ 12 ga Bekzodni biriktiring',
    '№ 12 ni Bekzodga bering',
    '№ 12 ga Bekzod borsin',
  ],
  cancel_order: [
    '№ 12 ni bekor qiling, mijoz fikridan qaytdi',
    '№ 12 buyurtmani bekor qilib qo‘ying',
  ],
  create_order: [
    'Kamolaga buyurtma oching',
    'Kamolaga yangi buyurtma yarating',
    '901234567 gilam yuvdirmoqchi',
  ],
  money: ['85 ming benzinga xarajat yozing', 'benzinga 85 ming ishlatdik'],
  call: [
    'Kamolaga ertaga qo‘ng‘iroq qo‘ying',
    'Kamolaga ertaga soat 11 ga qo‘ng‘iroq belgilang',
  ],
  watch: ['№ 12 bir soat shu holatda tursa xabar bering'],
};

/** Savol va oddiy gap — hech biri amal kartasiga olib bormasin. */
const TALK = [
  'Mijoz kelmadi, nima qilay',
  'Kecha kim kelmagan edi',
  'Haydovchi javob bermayapti',
  'Mijoz qimmat deyapti nima deyman',
  'Narx qimmat desa nima deyish kerak',
  'Mijoz voz kechsa nima qilaman',
  'Mijoz telefonni ko‘tarmasa nima qilish kerak',
  'Murojaatni qanday beraman',
  'Murojaat berish tartibi',
  'Chiqimni qanday tasdiqlayman',
  'Kechishni kim tasdiqlaydi',
  'Chiqim tasdiqlanmadi nega',
  'Tezkor qilish qancha turadi',
  'Tezkor qilsa narxi oshadimi',
  'Muddat o‘tib ketsa nima bo‘ladi',
  'Muddatini qanday o‘zgartiraman',
  'Shikoyatni qanday yopaman',
  'Shikoyat yopilsa mijozga xabar boradimi',
  'Qarzini to‘lamagan mijozlar',
  'Kim to‘lamagan',
  'Bugun kimlar to‘ladi',
  'Kamola to‘ladimi',
  'Buyurtma to‘lansa xabar keladimi',
  'Kassani yop',
  'Kunni yopish kerakmi',
  'Bugun gilam yuvib bo‘linganlari',
  'Tayyor bo‘lganlarini ko‘rsat',
  'Ertaga Bekzod ishlaydimi',
  'Ertaga kim ishda',
  'Umid kasal bo‘lib qoldi',
  'Bekzod ta’tilda',
  'Kamola qaytib qo‘ng‘iroq qildi',
  'Mijoz ertaga kelaman dedi',
  'Kamola ertaga olib keling dedi',
  'Mijoz rahmat dedi',
  'Mijoz manzilini aytdi',
  'Bu mijoz yomon odam',
  'Salom',
  'rahmat',
  'ha',
  'yo‘q',
  'davom et',
  'tushunmadim',
  'Buyurtmani bekor qilish sabablari',
  'Kamola buyurtmani bekor qildi',
  'Kamola buyurtmasini bekor qildi',
  'Bekzodga necha buyurtma berilgan',
  'Bekzodga buyurtma bersam bo‘ladimi',
  'Eng ko‘p buyurtma bergan mijoz',
  'Umidga avans berdim',
  'Bugun Bekzod pul topshirdi',
  'Сколько заказов сегодня',
  'Кто не пришёл',
  'Клиент отказался почему',
  'Почему заказ просрочен',
  'клиент не отвечает что делать',
  'Как закрыть жалобу',
  'Когда зарплата',
  'Дорого ли у нас',
  'How many orders today',
  'who did not come today',
];
const evalQuestions = (
  JSON.parse(
    readFileSync(
      resolve(__dirname, '../../../../scripts/ai-eval-questions.json'),
      'utf8',
    ),
  ) as { cases: Array<{ q: string }> }
).cases.map((c) => c.q);

const cases = (t: Record<string, string[]>) =>
  Object.entries(t).flatMap(([want, qs]) =>
    qs.map((q) => [q, want] as [string, string]),
  );

describe('og‘zaki buyruqlar', () => {
  // «28-dekabr» haqiqiy soatda 29-dekabrdan boshlab «o'tgan sana» edi va spec
  // o'z-o'zidan qizarardi (2026-12-29).
  beforeAll(() =>
    jest.useFakeTimers({ now: new Date('2026-12-25T05:00:00Z') }),
  );
  afterAll(() => jest.useRealTimers());

  it.each(cases(NEWER))('«%s» → %s', (q, want) => {
    expect(newer(q)).toBe(want);
    expect(isActionRequest(q)).toBe(true);
  });
  it.each(cases(OLDER))('«%s» → %s', (q, want) => {
    expect(older(q)).toBe(want);
    expect(isActionRequest(q) || directCommandOf(q, []) !== null).toBe(true);
  });
});

describe('savol va oddiy gap — buyruq emas', () => {
  it.each([...evalQuestions, ...TALK])('«%s»', (q) => {
    expect(isActionRequest(q)).toBe(false);
    expect(directCommandOf(q, [])).toBeNull();
  });
});
