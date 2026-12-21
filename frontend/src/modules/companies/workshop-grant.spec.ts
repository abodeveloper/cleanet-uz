import { describe, expect, it } from 'vitest';
import {
  applyWorkshopGrantMode,
  workshopGrantMode,
  workshopGrantUserIds,
  type ActionRoleFormGrant,
} from './action-permissions';

const g = (role: ActionRoleFormGrant['role'], enabled: boolean, userIds: string[] = []): ActionRoleFormGrant => ({
  role,
  enabled,
  scope: userIds.length ? 'selected' : 'all',
  userIds,
});

describe('«Tsex xodimi» — kimlar (ish bo‘yicha grant)', () => {
  it('saqlangan grant tanlovga aylanadi', () => {
    expect(workshopGrantMode([g('washer', false), g('packager', false)])).toBe('off');
    expect(workshopGrantMode([g('washer', false), g('packager', true)])).toBe('pack');
    expect(workshopGrantMode([g('washer', true), g('packager', false)])).toBe('wash');
    expect(workshopGrantMode([g('washer', true), g('packager', true)])).toBe('all');
    expect(workshopGrantMode([g('washer', true, ['a']), g('packager', false)])).toBe('selected');
    expect(workshopGrantMode([g('washer', true, ['a']), g('packager', true, ['a'])])).toBe('selected');
  });

  it('eski kartalar har xil saqlagan bo‘lsa — «har xil», yashirilmaydi', () => {
    expect(workshopGrantMode([g('washer', true, ['a']), g('packager', true)])).toBe('mixed');
    expect(workshopGrantMode([g('washer', true, ['a']), g('packager', true, ['b'])])).toBe('mixed');
  });

  it('tanlov qaytib yoziladi, boshqa rollarga tegmaydi', () => {
    const grants = [g('manager', true), g('washer', false), g('packager', true)];
    const wash = applyWorkshopGrantMode(grants, 'wash');
    expect(wash.map((x) => [x.role, x.enabled])).toEqual([
      ['manager', true],
      ['washer', true],
      ['packager', false],
    ]);
    const sel = applyWorkshopGrantMode(grants, 'selected', ['a', 'b']);
    expect(sel.filter((x) => x.role !== 'manager').every((x) => x.enabled && x.scope === 'selected')).toBe(true);
    expect(workshopGrantUserIds(sel)).toEqual(['a', 'b']);
    expect(workshopGrantMode(applyWorkshopGrantMode(grants, 'off'))).toBe('off');
  });

  it('o‘zgartirilmagan grant aylanib kelganda ham bir xil', () => {
    for (const mode of ['wash', 'pack', 'all'] as const) {
      expect(workshopGrantMode(applyWorkshopGrantMode([g('washer', false), g('packager', false)], mode))).toBe(mode);
    }
  });
});
