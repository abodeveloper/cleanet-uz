import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_PEOPLE_MAX, peopleLines } from './render-notification';

// Tarjima o'rnida — kalit va parametrlar ko'rinsin.
const t = ((key: string, params?: Record<string, unknown>) =>
  key === 'roles.washer'
    ? 'Yuvuvchi'
    : key === 'roles.driver'
      ? 'Haydovchi'
      : params
        ? `${key}:${JSON.stringify(params)}`
        : key) as never;

describe('bildirishnomadagi odamlar — RO\'YXAT, vergul emas', () => {
  it('har kishi o\'z qatorida, lavozimi bilan', () => {
    expect(
      peopleLines(
        [
          { name: 'Azizbek Usmonov', role: 'washer' },
          { name: 'Sardor Nematov', role: 'driver' },
          { name: 'Rolsiz', role: null },
        ],
        t,
      ),
    ).toEqual(['• Yuvuvchi Azizbek Usmonov', '• Haydovchi Sardor Nematov', '• Rolsiz']);
  });

  it('ko\'p bo\'lsa qolgani «yana N kishi»', () => {
    const many = Array.from({ length: NOTIFICATION_PEOPLE_MAX + 4 }, (_, i) => ({
      name: `X${i}`,
      role: 'washer',
    }));
    const lines = peopleLines(many, t)!;
    expect(lines).toHaveLength(NOTIFICATION_PEOPLE_MAX + 1);
    expect(lines.at(-1)).toBe('notif.fmt.andMore:{"count":4}');
  });

  it('eski yozuv (ro\'yxatsiz) — null, saqlangan matn ishlatiladi', () => {
    expect(peopleLines(undefined, t)).toBeNull();
    expect(peopleLines([], t)).toBeNull();
  });

  it('server ro\'yxatni lavozim bilan yuboradi', () => {
    const notifier = readFileSync(
      resolve(__dirname, '..', '..', '..', '..', '..', 'backend', 'src', 'modules', 'attendance', 'attendance-notifier.service.ts'),
      'utf8',
    );
    expect(notifier).toContain('people: fresh.map((p) => ({ name: p.fullName, role: p.role ?? null }))');
    expect(notifier).not.toMatch(/body: names,/);
  });
});
