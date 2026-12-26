import {
  businessDateKey,
  businessTime,
} from '../../../common/utils/business-time.util';
import { isActionRequest } from './assistant-actions';
import { resolveCallAt } from './action-when';
import {
  matchLeads,
  parseLeadOutcome,
  pickDeclineReason,
} from './lead-outcome-rules';

const NOW = new Date('2026-12-24T07:00:00Z'); // Toshkent 12:00
const parse = (q: string) => parseLeadOutcome(q, NOW);

describe('qo‘ng‘iroq natijasi', () => {
  it.each([
    'Kamola javob bermadi',
    'Камола жавоб бермади',
    'Sardor telefonni ko‘tarmadi',
    '901234567 javob bermayapti',
    'Камола не ответила',
  ])('«%s» — javob yo‘q', (q) => {
    expect(parse(q)).toEqual({ result: 'no_answer' });
    expect(isActionRequest(q)).toBe(true);
  });

  it.each([
    ['Kamola voz kechdi, qimmat ekan', 'price'],
    ['Kamola voz kechdi, boshqa joyga berdi', 'went_elsewhere'],
    ['Камола отказалась, дорого', 'price'],
    ['Kamola voz kechdi: kerak emas ekan', 'not_needed'],
    ['Kamola voz kechdi', null],
  ])('«%s» — voz kechdi, sababi %s', (q, reason) => {
    expect(parse(q)).toEqual({ result: 'declined', reason });
  });

  it.each([
    ['Kamola ertaga soat 11 da qayta qo‘ng‘iroq qil dedi', '2026-12-25 11:00'],
    ['Камола просила перезвонить завтра в 11:00', '2026-12-25 11:00'],
    ['Kamola 2 soatdan keyin telefon qiling dedi', '2026-12-24 14:00'],
  ])('«%s» — vaqti xodimning so‘zidan', (q, at) => {
    const r = parse(q);
    if (r?.result !== 'callback' || !r.when) throw new Error('vaqt yo‘q');
    const d = resolveCallAt(r.when, NOW)!;
    expect(`${businessDateKey(d)} ${businessTime(d)}`).toBe(at);
  });

  it('vaqti aytilmasa taxmin qilinmaydi', () => {
    expect(parse('Kamola keyinroq qo‘ng‘iroq qiling dedi')).toEqual({
      result: 'callback',
      when: null,
    });
  });

  it.each([
    'Kamolaga ertaga soat 11 ga qo‘ng‘iroq qo‘y',
    'Kamolaga ertaga qayta qo‘ng‘iroq rejalashtir',
    'Kim javob bermadi?',
    'Umidga xabar yoz: Kamola javob bermadi',
    'Bugun nechta mijoz bor',
  ])('«%s» — natija emas', (q) => expect(parse(q)).toBeNull());
});

describe('murojaatni topish', () => {
  const leads = [
    { id: '1', name: 'Kamola Nazarova', phone: '+998901234567' },
    { id: '2', name: 'Kamola Saidova', phone: '+998909998877' },
    { id: '3', name: 'Ali Valiyev', phone: '+998931112233' },
  ];
  const ids = (q: string) => matchLeads(q, leads).map((l) => l.id);

  it('ism, familiya, telefon va oxirgi 4 raqam', () => {
    expect(ids('Kamola javob bermadi')).toEqual(['1', '2']);
    expect(ids('Kamola Saidova javob bermadi')).toEqual(['2']);
    expect(ids('Kamola 4567 javob bermadi')).toEqual(['1']);
    expect(ids('90 123 45 67 javob bermadi')).toEqual(['1']);
    expect(ids('Камола Саидова жавоб бермади')).toEqual(['2']);
  });

  it('boshqa odamga o‘xshatib yubormaydi', () => {
    expect(ids('Alisher javob bermadi')).toEqual([]);
    expect(ids('mijoz javob bermadi')).toEqual([]);
    // Familiyasi boshqa — shu ismli begona odamga yozilmaydi.
    expect(ids('Kamola Rahimova javob bermadi')).toEqual([]);
    expect(ids('Камола Рахимова жавоб бермади')).toEqual([]);
    expect(ids('Kamola Oripovaga ertaga qayta qo‘ng‘iroq qil dedi')).toEqual([]);
    expect(ids('Ali Sherzod javob bermadi')).toEqual([]);
    expect(ids('90 555 55 55 javob bermadi')).toEqual([]);
  });
});

describe('voz kechish sababi — korxona ro‘yxatidan', () => {
  const active = [
    { code: 'price', name: 'Narx qimmat' },
    { code: 'own_0000000a', name: 'Kimyoviy vositadan qo‘rqdi' },
    { code: 'other', name: 'Boshqa' },
  ];
  it('o‘z sababi nomi aytilsa — o‘sha', () => {
    expect(
      pickDeclineReason(
        "Kamola voz kechdi, kimyoviy vositadan qo'rqdi",
        null,
        active,
      )?.code,
    ).toBe('own_0000000a');
  });
  it('tayyor sabab; o‘chirilgani tanlanmaydi', () => {
    expect(pickDeclineReason('qimmat ekan', 'price', active)?.code).toBe(
      'price',
    );
    expect(
      pickDeclineReason('vaqti to‘g‘ri kelmadi', 'schedule', active),
    ).toBeNull();
  });
});
