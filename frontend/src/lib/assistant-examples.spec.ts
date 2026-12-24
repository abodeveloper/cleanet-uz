import { describe, expect, it } from 'vitest';
import type { UserRole } from '@/stores/auth-store';
import { getAssistantExampleGroups, getAssistantStarters } from './assistant-examples';

const ROLES: (UserRole | undefined)[] = [
  undefined,
  'super_admin',
  'company_admin',
  'manager',
  'operator',
  'cashier',
  'driver',
  'washer',
  'packager',
  'on_site_washer',
];

describe('getAssistantStarters', () => {
  it.each(ROLES)('%s: namunalar shu rolga ruxsat etilganlardan, ish turi takrorlanmaydi', (role) => {
    const allowed = getAssistantExampleGroups(role).flatMap((g) => g.examples.map((e) => e.id));
    const starters = getAssistantStarters(role);
    expect(allowed).toEqual(expect.arrayContaining(starters.map((s) => s.example)));
    expect(new Set(starters.map((s) => s.kind)).size).toBe(starters.length);
    expect(starters.length).toBeLessThanOrEqual(4);
  });
});
