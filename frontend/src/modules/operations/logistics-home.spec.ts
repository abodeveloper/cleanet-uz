import { describe, expect, it } from 'vitest';
import type { LogisticsAttentionItem, LogisticsProblemHolder } from './api/operations.api';
import { logisticsSummary, operatorProblems } from './logistics-home';

const holder = (
  party: LogisticsProblemHolder['party'],
  yours: boolean,
): LogisticsProblemHolder => ({ party, minutes: 10, me: false, yours });

const item = (id: string, over: Partial<LogisticsAttentionItem>): LogisticsAttentionItem => ({
  kind: 'driver_overdue',
  severity: 'bad',
  orderId: id,
  ...over,
});

const board = (attention: LogisticsAttentionItem[]) => ({
  attention,
  drivers: [],
  unassigned: { pickup: [], delivery: [] },
  failedVisits: [],
});

describe('bosh sahifadagi logistika', () => {
  it('rahbar: o‘ziga chiqqani alohida, qolgani kimda turgani bilan', () => {
    expect(
      logisticsSummary(
        board([
          item('o1', { holder: holder('owner', true) }),
          item('o2', { holder: holder('office', false) }),
          item('o3', { holder: holder('driver', false) }),
          item('o4', { kind: 'stuck_handover', holder: holder('workshop', false) }),
          item('o5', { kind: 'pickup_imbalance', orderId: undefined, holder: null }),
        ]),
      ),
    ).toEqual({
      yours: 1,
      raised: true,
      kinds: [{ kind: 'driver_overdue', count: 1 }],
      office: 2,
      field: 2,
    });
  });

  it('ofisda turgan ish aytilgan odamga «chiqdi» emas, «kutyapti»', () => {
    const s = logisticsSummary(board([item('o1', { holder: holder('office', true) })]));
    expect(s).toMatchObject({ yours: 1, raised: false });
  });

  it('operator: o‘ziniki, keyin egasi yo‘g‘i, keyin hamkasbiniki; haydovchidagisi chiqmaydi', () => {
    const problems = operatorProblems(
      board([
        item('nuqtasiz', { kind: 'missing_coords', severity: 'warn', holder: holder('office', true), opener: 'me' }),
        item('hamkasb', { holder: holder('office', true), opener: 'other' }),
        item('haydovchi', { holder: holder('driver', false), opener: 'me' }),
        item('egasiz', { holder: holder('office', true), opener: null }),
        item('meniki', { holder: holder('owner', true), opener: 'me' }),
      ]),
    );
    expect(problems.map((p) => p.item?.orderId)).toEqual(['meniki', 'egasiz', 'hamkasb', 'nuqtasiz']);
  });
});
