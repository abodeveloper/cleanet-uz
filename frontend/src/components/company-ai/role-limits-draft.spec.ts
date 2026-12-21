import { describe, expect, it } from 'vitest';
import type { AiRoleLimit } from '@/modules/company-ai';
import { roleLimitRows, roleLimitsDraft, roleLimitsPayload, setRowLimit } from './role-limits-draft';

const row = (role: string, limit: number): AiRoleLimit => ({
  role,
  limit,
  effective: limit,
  defaultLimit: 5,
});

describe('AI chegarasi — «Tsex xodimi» bitta qator', () => {
  it('bir xil — bitta qator, yozilgan raqam ikkala rolga', () => {
    const roles = [row('driver', 5), row('washer', 5), row('packager', 5)];
    const rows = roleLimitRows(roles);
    expect(rows.map((r) => r.key)).toEqual(['driver', 'workshop']);
    const form = setRowLimit(roleLimitsDraft(roles), rows[1], '12');
    expect(roleLimitsPayload(roles, form, 0)).toEqual({ driver: 5, washer: 12, packager: 12 });
  });

  it('har xil saqlangan — haydovchi o‘zgarsa ham tsexdagilar o‘z qiymatida', () => {
    const roles = [row('driver', 5), row('washer', 5), row('packager', 10)];
    const rows = roleLimitRows(roles);
    expect(rows.map((r) => r.key)).toEqual(['driver', 'washer', 'packager']);
    const form = setRowLimit(roleLimitsDraft(roles), rows[0], '3');
    expect(roleLimitsPayload(roles, form, 0)).toEqual({ driver: 3, washer: 5, packager: 10 });
  });
});
