import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Ikki amal ketma-ket ketadi: tartibi buzilsa buyum yarim holatda qoladi. */
const calls: string[] = [];
const work = vi.fn(async () => void calls.push('work'));
const pack = vi.fn(async () => void calls.push('pack'));
const navigate = vi.fn();
let scanOk = true;

vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('@/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@/modules/item-works', () => ({ useChangeItemWork: () => ({ mutateAsync: work, isPending: false }) }));
vi.mock('@/modules/orders', () => ({ useStartPackaging: () => ({ mutateAsync: pack, isPending: false }) }));
vi.mock('@/components/item-labels/useLabelGate', () => ({
  useLabelGate: () => ({
    gate: null,
    guard: async (_: unknown, go: () => void) => {
      calls.push('scan');
      if (scanOk) go();
    },
  }),
}));

import { useNextJob } from './useNextJob';

const item = { orderId: 'o1', itemId: 'i1' };
const IRON = { kind: 'work', workId: 'w1', name: 'Dazmol', mine: true } as const;
const PACK = { kind: 'pack', workId: null, name: null, mine: true } as const;
const finish = (ok = true) => async () => {
  calls.push('finish');
  return ok;
};
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('«Tugatib, keyingi ishni boshlash»', () => {
  beforeEach(() => {
    calls.length = 0;
    scanOk = true;
    vi.clearAllMocks();
  });

  it('avval shu ish tugaydi, keyin keyingisi boshlanadi va «Qo‘limda» ochiladi', async () => {
    useNextJob('/hand').run(item, IRON, finish());
    await settle();
    expect(calls).toEqual(['finish', 'work']);
    expect(work).toHaveBeenCalledWith({ itemId: 'i1', workId: 'w1', step: 'start' });
    expect(navigate).toHaveBeenCalledWith('/hand');
  });

  it('tugatish rad etilsa keyingi ish boshlanmaydi', async () => {
    useNextJob('/hand').run(item, IRON, finish(false));
    await settle();
    expect(calls).toEqual(['finish']);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keyingisi rad etilsa birinchisi tugagan bo‘lib qoladi, sahifa almashmaydi', async () => {
    work.mockRejectedValueOnce(new Error('davomat'));
    useNextJob('/hand').run(item, IRON, finish());
    await settle();
    expect(calls).toEqual(['finish']);
    expect(work).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('qadoqlashda yorliq AVVAL skanerlanadi', async () => {
    useNextJob('/hand').run(item, PACK, finish());
    await settle();
    expect(calls).toEqual(['scan', 'finish', 'pack']);
  });

  it('skaner yopilsa hech narsa tugatilmaydi', async () => {
    scanOk = false;
    useNextJob('/hand').run(item, PACK, finish());
    await settle();
    expect(calls).toEqual(['scan']);
  });
});
