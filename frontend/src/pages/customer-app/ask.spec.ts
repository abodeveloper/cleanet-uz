import { describe, expect, it } from 'vitest';
import { withQuestion } from './ai-chat';
import { estimateToForm } from './ai-draft';

describe('Kabinet AI → buyurtma formasi', () => {
  it('bir xil o‘lcham × soni — har gilam o‘z qatori', () => {
    expect(estimateToForm({ serviceId: 's', widthM: 2, lengthM: 3, count: 2 })).toEqual({
      sizes: { s: [{ w: '2', l: '3' }, { w: '2', l: '3' }] },
      counts: { s: '2' },
    });
  });

  it('har xil o‘lchamli bo‘laklar va kasr — vergul bilan', () => {
    const f = estimateToForm({
      serviceId: 's',
      widthM: null,
      lengthM: null,
      count: 0,
      parts: [
        { widthM: 2.5, lengthM: 3, count: 1 },
        { widthM: 1, lengthM: 2, count: 2 },
      ],
    });
    expect(f.sizes.s.map((r) => `${r.w}x${r.l}`)).toEqual(['2,5x3', '1x2', '1x2']);
    expect(f.counts.s).toBe('3');
  });

  it('o‘lchamsiz (dona) — faqat soni; hisob yo‘q — bo‘sh', () => {
    expect(estimateToForm({ serviceId: 'k', widthM: null, lengthM: null, count: 3 })).toEqual({
      sizes: {},
      counts: { k: '3' },
    });
    expect(estimateToForm(null)).toEqual({ sizes: {}, counts: {} });
  });
});

describe('Kabinet AI: javobi kutilayotgan savol', () => {
  const mine = { id: 'me-1', from: 'me' as const, text: 'Qarzim bormi?', at: '2026-12-08T10:00:00.000Z' };

  it('server hali saqlamagan — oxiriga qo‘shiladi', () => {
    expect(withQuestion([], mine)).toEqual([mine]);
  });

  it('tarix qayta yuklangan, savol ichida — takrorlanmaydi', () => {
    const saved = [{ ...mine, id: 'db', at: '2026-12-08T10:00:01.000Z' }];
    expect(withQuestion(saved, mine)).toEqual(saved);
  });

  it('kecha berilgan xuddi shu savol — yangisi baribir ko‘rinadi', () => {
    const old = { ...mine, id: 'db', at: '2026-12-07T10:00:00.000Z' };
    expect(withQuestion([old], mine)).toEqual([old, mine]);
  });
});
