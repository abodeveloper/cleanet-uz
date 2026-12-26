import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  judgeLeadConversion,
  judgeLeadResponse,
  judgeLossReason,
  judgeMissedCallbacks,
  minutesText,
} from './lead-health-rules';
import { summarizeLeadResults } from '../tools/assistant-lead-results';
import { FINDING_DRILLDOWN } from './business-health-rules';

describe('murojaat topilmalari (lead)', () => {
  it('konversiya: kichik namunada jim, 10+ punkt pasaysa topilma', () => {
    expect(
      judgeLeadConversion({
        closed: 10,
        converted: 1,
        prevClosed: 40,
        prevConverted: 20,
      }),
    ).toBeNull();
    expect(
      judgeLeadConversion({
        closed: 40,
        converted: 18,
        prevClosed: 40,
        prevConverted: 20,
      }),
    ).toBeNull();
    const f = judgeLeadConversion({
      closed: 40,
      converted: 12,
      prevClosed: 40,
      prevConverted: 22,
    })!;
    expect(f.id).toBe('lead_conversion');
    expect(f.severity).toBe('critical');
    expect(f.title).toBe(
      'Murojaatlarning buyurtmaga aylanishi 25 punkt pasaygan',
    );
    expect(f.facts[0]).toContain(
      '40 ta murojaatdan 12 tasi buyurtma bo‘ldi (30%)',
    );
    expect(f.href).toBe('/customer-results');
  });

  it('javob tezligi: 1 soatdan ko‘p yoki sekinlashgan; kam namunada jim', () => {
    expect(
      judgeLeadResponse({
        samples: 5,
        medianMin: 300,
        prevSamples: 10,
        prevMedianMin: 5,
      }),
    ).toBeNull();
    expect(
      judgeLeadResponse({
        samples: 10,
        medianMin: 25,
        prevSamples: 10,
        prevMedianMin: 20,
      }),
    ).toBeNull();
    const slower = judgeLeadResponse({
      samples: 10,
      medianMin: 32,
      prevSamples: 10,
      prevMedianMin: 12,
    })!;
    expect(slower.title).toBe(
      'Murojaatlarga birinchi javob o‘rtacha 32 daqiqa',
    );
    expect(slower.facts[1]).toBe('Undan oldingi 14 kunda — 12 daqiqa');
    const slow = judgeLeadResponse({
      samples: 10,
      medianMin: 200,
      prevSamples: 0,
      prevMedianMin: null,
    })!;
    expect(slow.severity).toBe('critical');
    expect(slow.facts).toHaveLength(1);
  });

  it('o‘tkazib yuborilgan qayta qo‘ng‘iroq: bitta odam — ismi sarlavhada', () => {
    expect(
      judgeMissedCallbacks({ total: 1, byPerson: [{ name: 'Ali', count: 1 }] }),
    ).toBeNull();
    const one = judgeMissedCallbacks({
      total: 3,
      byPerson: [{ name: 'Jasur', count: 3 }],
    })!;
    expect(one.title).toBe(
      'Jasurda 3 ta qayta qo‘ng‘iroq kelishilgan vaqtda qilinmagan',
    );
    expect(one.facts).toHaveLength(1);
    const many = judgeMissedCallbacks({
      total: 4,
      byPerson: [
        { name: 'Jasur', count: 3 },
        { name: 'Dilnoza', count: 1 },
      ],
    })!;
    expect(many.facts[1]).toBe('Kimda: Jasur — 3 ta, Dilnoza — 1 ta');
  });

  it('yo‘qotish sababi: 5+ ta va 2 baravar', () => {
    expect(judgeLossReason(null)).toBeNull();
    expect(
      judgeLossReason({
        reason: 'price',
        label: 'Narx qimmat',
        count: 6,
        prevCount: 4,
        lost: 9,
      }),
    ).toBeNull();
    const f = judgeLossReason({
      reason: 'price',
      label: 'Narx qimmat',
      count: 6,
      prevCount: 2,
      lost: 9,
    })!;
    expect(f.title).toBe('«Narx qimmat» sababli voz kechish ko‘paygan: 6 ta');
    expect(f.facts[0]).toBe(
      'Oxirgi 30 kunda voz kechgan 9 ta mijozdan 6 tasi — «Narx qimmat»',
    );
  });

  it('vaqt — sutkadan oshsa kun bilan', () => {
    expect(minutesText(14)).toBe('14 daqiqa');
    expect(minutesText(80)).toBe('1 soat 20 daqiqa');
    expect(minutesText(4291)).toBe('3 kun');
    expect(minutesText(4200)).toBe('2 kun 22 soat');
  });

  it('har lead topilmasi «Natijalar» vositasiga chuqurlashadi', () => {
    for (const id of [
      'lead_conversion',
      'lead_response',
      'missed_callbacks',
      'loss_reason',
    ]) {
      expect(FINDING_DRILLDOWN[id]).toEqual(['lead_results']);
    }
  });

  it('«javobsiz murojaatlar» — «Javob kutmoqda» bilan bir qoida', () => {
    const src = readFileSync(
      resolve(__dirname, 'business-health.service.ts'),
      'utf8',
    );
    const body = src.slice(src.indexOf('private async customerQueues'));
    expect(body.slice(0, 1500)).toContain('inboxWaitingSql(');
  });

  it('vosita matni: raqamlar va «ma’lumot kam»', () => {
    const text = summarizeLeadResults(
      {
        summary: {
          requests: 8,
          contacted: 6,
          converted: 3,
          lost: 1,
          newCustomers: 4,
          medianFirstContactMin: null,
        },
        previous: {
          requests: 0,
          contacted: 0,
          converted: 0,
          lost: 0,
          newCustomers: 0,
          medianFirstContactMin: null,
        },
        newPeople: { total: 7, converted: 3 },
        returningPeople: { total: 1, converted: 0 },
        sources: [
          {
            source: 'instagram',
            total: 5,
            contacted: 4,
            converted: 2,
            lost: 0,
            notOrder: 0,
            open: 1,
            medianFirstContactMin: 5,
            revenue: 250000,
          },
          {
            source: 'outreach',
            total: 2,
            contacted: 0,
            converted: 0,
            lost: 0,
            notOrder: 0,
            open: 2,
            medianFirstContactMin: null,
            revenue: 0,
          },
        ],
        declineReasons: [{ reason: 'price', name: 'Narx qimmat', count: 1 }],
        speed: [
          { bucket: 'fast', total: 1, converted: 1 },
          { bucket: 'mid', total: 0, converted: 0 },
          { bucket: 'slow', total: 3, converted: 1 },
        ],
        operators: [],
        lapsed: { total: 0, items: [] },
        ratings: { count: 0, average: null, distribution: [], low: [] },
      } as never,
      'shu oy',
    );
    expect(text).toContain(
      'Murojaat keldi: 8 ta; gaplashildi: 6; buyurtma bo‘ldi: 3 (38%)',
    );
    expect(text).toContain('Birinchi javob (o‘rtacha): ma’lumot kam');
    expect(text).toContain(
      'Instagram: 5 murojaat, 2 buyurtma (40%), buyurtmalar summasi 250 000 so‘m',
    );
    expect(text).not.toContain('Reja:');
    expect(text).toContain('Narx qimmat — 1');
    expect(text).toContain('xulosa qilinmasin');
  });
});
