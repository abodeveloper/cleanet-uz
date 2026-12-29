import type { LogisticsChain } from '../notifications/notification-recipients.service';
import {
  dueStage,
  escalationStages,
  type LogisticsProblemKind,
} from './logistics-escalation';

describe('muammo kimdan kimga chiqadi', () => {
  const big: LogisticsChain = {
    workshop: ['pack'],
    office: ['op1', 'op2', 'mgr'],
    owner: ['boss'],
    operators: ['op1', 'op2'],
    vehicles: ['boss', 'garage'],
  };
  /** Operator yo'q, menejer yo'q: rahbar ofis o'rnida. */
  const small: LogisticsChain = {
    workshop: ['boss'],
    office: ['boss'],
    owner: ['boss'],
    operators: ['op1', 'op2'],
    vehicles: ['boss', 'garage'],
  };
  const path = (kind: LogisticsProblemKind, chain: LogisticsChain) =>
    escalationStages(kind, 'drv', chain).map(
      (s) => `${s.party}+${s.after}: ${s.recipients.join(',')}`,
    );

  it('mashina buzildi: ofis kutmasdan biladi, 30 daqiqadan keyin rahbar', () => {
    expect(path('vehicle_broken', big)).toEqual(['office+0: op1,op2,mgr', 'owner+30: boss']);
    expect(path('vehicle_broken', small)).toEqual(['office+0: boss']);
  });

  it('xavfli mashina: ofis bosqichisiz, darrov javobgarga', () => {
    expect(path('vehicle_unsafe', big)).toEqual(['owner+0: boss,garage']);
  });

  it('katta korxona: haydovchi → 15 → ofis → 30 → rahbar', () => {
    expect(path('driver_overdue', big)).toEqual([
      'driver+0: drv',
      'office+15: op1,op2,mgr',
      'owner+30: boss',
    ]);
    expect(path('stuck_handover', big)).toEqual([
      'workshop+0: pack',
      'office+15: op1,op2,mgr',
      'owner+30: boss',
    ]);
    expect(path('unassigned_overdue', big)).toEqual([
      'office+0: op1,op2,mgr',
      'owner+30: boss',
    ]);
  });

  it('kichik korxona: haydovchi → 15 → rahbar, bir odamga ikki marta aytilmaydi', () => {
    expect(path('driver_overdue', small)).toEqual([
      'driver+0: drv',
      'office+15: boss',
    ]);
    expect(path('stuck_handover', small)).toEqual(['workshop+0: boss']);
    expect(path('visit_failed', small)).toEqual(['office+0: boss']);
  });

  it('xaritada nuqta yo‘qligi rahbargacha chiqmaydi', () => {
    expect(path('missing_coords', big)).toEqual(['office+0: op1,op2,mgr']);
  });

  describe('vaqti', () => {
    const noon = new Date('2026-12-28T07:00:00Z'); // Toshkent 12:00
    const night = new Date('2026-12-27T20:00:00Z'); // Toshkent 01:00
    const stages = escalationStages('driver_overdue', 'drv', big);

    it('har bosqich oldingisi ketganidan sanaladi, bir skanda bittasi', () => {
      expect(dueStage(stages, [null, null, null], noon)).toBe(0);
      expect(dueStage(stages, [14, null, null], noon)).toBeNull();
      expect(dueStage(stages, [15, null, null], noon)).toBe(1);
      expect(dueStage(stages, [600, null, null], noon)).toBe(1);
      expect(dueStage(stages, [45, 29, null], noon)).toBeNull();
      expect(dueStage(stages, [45, 30, null], noon)).toBe(2);
      expect(dueStage(stages, [90, 60, 30], noon)).toBeNull();
    });

    it('kechasi yuqoriga chiqmaydi, javobgarga esa darhol aytiladi', () => {
      expect(dueStage(stages, [300, null, null], night)).toBeNull();
      expect(dueStage(stages, [null, null, null], night)).toBe(0);
    });
  });
});
