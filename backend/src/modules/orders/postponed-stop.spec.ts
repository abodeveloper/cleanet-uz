import { leavesCurrentStop } from './postponed-stop';

describe('vaqt surilganda hozirgi manzil bo‘shaydimi', () => {
  const now = new Date('2026-12-27T09:00:00Z'); // Toshkent 14:00
  const at = (
    iso: string,
    kind: 'exact' | 'range' | 'until' | 'day' = 'exact',
  ) => ({
    at: new Date(iso),
    end: null,
    kind,
  });

  it('ertaga — bo‘shaydi', () => {
    expect(leavesCurrentStop(at('2026-12-28T09:00:00Z'), now)).toBe(true);
    expect(leavesCurrentStop(at('2026-12-27T19:00:00Z', 'day'), now)).toBe(
      true,
    );
  });
  it('bugun kechqurun — bo‘shaydi, bir soat ichida — yo‘q', () => {
    expect(leavesCurrentStop(at('2026-12-27T14:00:00Z'), now)).toBe(true);
    expect(leavesCurrentStop(at('2026-12-27T09:45:00Z'), now)).toBe(false);
  });
  it('«bugun, kun davomida» — haydovchi yo‘lida davom etadi', () => {
    expect(leavesCurrentStop(at('2026-12-26T19:00:00Z', 'day'), now)).toBe(
      false,
    );
  });
});
