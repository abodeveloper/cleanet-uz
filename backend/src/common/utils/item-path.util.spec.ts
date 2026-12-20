import { OrderLifecycleStatus as S } from '../enums';
import { itemPathOf, nextJobOf } from './item-path.util';
import type { ItemWork, WorkRow } from './item-works.util';

const now = Date.parse('2026-12-20T12:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000);
const work = (id: string, name: string, leg: ItemWork['leg']): ItemWork => ({
  id,
  name,
  leg,
  pay: 0,
});
const shake = work('s', 'Chang qoqish', 'before_wash');
const iron = work('i', 'Dazmol', 'after_wash');
const steam = work('b', 'Bug‘lash', 'after_wash');
const row = (w: ItemWork, doneAt: Date | null): WorkRow => ({
  addonId: w.id,
  name: w.name,
  leg: w.leg,
  doneAt,
});

const path = (
  item: object,
  required: ItemWork[] = [],
  rows: WorkRow[] = [],
  dryingMinutes: number | null = 180,
) =>
  itemPathOf(
    { itemStatus: S.WASHED, washedAt: ago(60), ...item },
    required,
    rows,
    dryingMinutes,
    now,
  )
    .map((s) => `${s.name ?? s.kind}:${s.state}`)
    .join(' ');

describe('buyumning yo‘li', () => {
  it('gilam: yuvish, quritish, qadoqlash', () => {
    expect(path({ itemStatus: S.QUEUED })).toBe('wash:now dry:next pack:next');
    expect(path({ itemStatus: S.WASHING }, [], [], null)).toBe(
      'wash:now pack:next',
    );
    expect(path({ dryReadyAt: ago(-60) })).toBe('wash:done dry:now pack:next');
    expect(path({ dryReadyAt: ago(10) })).toBe('wash:done dry:done pack:now');
    expect(path({ itemStatus: S.PACKAGING, dryReadyAt: ago(10) })).toBe(
      'wash:done dry:done pack:now',
    );
  });

  it('tugagan ishlar qilingan tartibda turadi, baza qatorlari tartibida emas', () => {
    expect(
      path(
        { itemStatus: S.PACKAGING, dryReadyAt: ago(50) },
        [iron, steam],
        [row(steam, ago(5)), row(iron, ago(20))],
      ),
    ).toBe('wash:done dry:done Dazmol:done Bug‘lash:done pack:now');
  });

  it('parda: hozirgi ish bittada turadi, quriyotganda dazmol hali oldinda', () => {
    const all = [shake, iron, steam];
    expect(path({ itemStatus: S.QUEUED }, all)).toBe(
      'Chang qoqish:now wash:next dry:next Dazmol:next Bug‘lash:next pack:next',
    );
    const shaken = row(shake, ago(90));
    expect(path({ itemStatus: S.WASHING }, all, [shaken])).toBe(
      'Chang qoqish:done wash:now dry:next Dazmol:next Bug‘lash:next pack:next',
    );
    expect(path({ dryReadyAt: ago(-60) }, all, [shaken])).toBe(
      'Chang qoqish:done wash:done dry:now Dazmol:next Bug‘lash:next pack:next',
    );
    // Erta boshlangan dazmol: qurigani shu bilan tasdiqlangan.
    expect(path({ dryReadyAt: ago(-60) }, [iron], [row(iron, null)])).toBe(
      'wash:done dry:done Dazmol:now pack:next',
    );
    expect(path({}, all, [shaken, row(iron, ago(5))])).toBe(
      'Chang qoqish:done wash:done Dazmol:done Bug‘lash:now pack:next',
    );
  });

  it('quruq chiqqan buyumda quritish bosqichi yo‘q', () => {
    expect(path({ dryReadyAt: ago(60) }, [iron])).toBe(
      'wash:done Dazmol:now pack:next',
    );
    // Vaqti yo'q, lekin joyga qo'yilgan — odam olguncha quriyapti.
    expect(path({ dryingLocation: 'A1' })).toBe('wash:done dry:now pack:next');
  });

  it('o‘tib ketgan bosqichda faqat qilingan ish; katalogdan o‘chgani ham turadi', () => {
    // Yuvish boshlangach katalogga qo'shilgan ish qilingandek chiqmaydi.
    expect(path({ itemStatus: S.WASHING }, [shake])).toBe(
      'wash:now dry:next pack:next',
    );
    expect(path({}, [], [row(iron, null)])).toBe(
      'wash:done Dazmol:now pack:next',
    );
    expect(
      path({ itemStatus: S.PACKAGING }, [steam], [row(iron, ago(5))]),
    ).toBe('wash:done Dazmol:done pack:now');
  });

  it('sex ishida bo‘lmagan buyumda yo‘l yo‘q', () => {
    expect(path({ itemStatus: S.PENDING_INTAKE })).toBe('');
    expect(path({ itemStatus: S.PACKAGED })).toBe('');
  });
});

describe('keyingi ish', () => {
  const next = (...args: Parameters<typeof nextJobOf>) => {
    const job = nextJobOf(...args);
    return job && (job.work?.name ?? job.kind);
  };

  it('yuvishdan keyin: dazmol, bo‘lmasa qadoqlash', () => {
    expect(next('after_wash', [shake, iron, steam], [], null)).toBe('Dazmol');
    expect(next('after_wash', [], [], null)).toBe('pack');
  });

  it('dazmoldan keyin: yana ish bo‘lsa u, bo‘lmasa qadoqlash', () => {
    const doing = [row(iron, null)];
    expect(next('after_wash', [iron, steam], doing, 'i')).toBe('Bug‘lash');
    expect(next('after_wash', [iron], doing, 'i')).toBe('pack');
  });

  it('yuvishdan oldingi oxirgi ishdan keyin taklif yo‘q: yuvish o‘z oynasi bilan boshlanadi', () => {
    expect(next('before_wash', [shake, iron], [row(shake, null)], 's')).toBe(
      null,
    );
  });
});
