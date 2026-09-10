import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ASSIGNABLE_ROLES_BY_ACTION,
  DEFAULT_ACTION_ROLES,
  type CompanyActionCode,
} from './action-permissions';

/**
 * Drift-guard: bu fayl — backend katalogining OYNASI, mustaqil ro'yxat emas.
 *
 * Ikkisi ajralib qolsa foydalanuvchiga yolg'on tugma ko'rinadi: frontend
 * «kassir tasdiqlaydi» deb tugmani chizadi, backend esa 403 qaytaradi
 * (aynan shu xato «Chiqimni tasdiqlash» da bo'lgan edi). Shuning uchun
 * katalogdagi har bir amal, uning `assignableRoles` va `defaultRoles`
 * ro'yxati shu yerda ham bir xil bo'lishi shart.
 */

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../../..');

interface BackendAction {
  code: string;
  defaultRoles: string[];
  assignableRoles: string[];
}

function readBackendCatalog(): BackendAction[] {
  const source = readFileSync(
    resolve(repoRoot, 'backend/src/common/permissions/action-permissions.ts'),
    'utf8',
  );

  // COMPANY_ACTIONS: nom → kod (`INTAKE_CONFIRM: 'intake_confirm'`).
  const actionsBlock = source.match(
    /export const COMPANY_ACTIONS = \{([\s\S]*?)\n\} as const;/,
  );
  if (!actionsBlock) throw new Error('COMPANY_ACTIONS topilmadi');
  const codeByName = new Map<string, string>();
  for (const [, name, code] of actionsBlock[1].matchAll(
    /^\s{2}([A-Z_]+): '([a-z_]+)',/gm,
  )) {
    codeByName.set(name, code);
  }
  expect(codeByName.size).toBeGreaterThan(0);

  const catalogBlock = source.match(
    /export const COMPANY_ACTION_CATALOG: Record<[\s\S]*?\n> = \{([\s\S]*?)\n\};/,
  );
  if (!catalogBlock) throw new Error('COMPANY_ACTION_CATALOG topilmadi');

  const roles = (raw: string): string[] =>
    [...raw.matchAll(/UserRole\.([A-Z_]+)/g)].map(([, name]) =>
      name.toLowerCase(),
    );

  const entries: BackendAction[] = [];
  for (const [, name, body] of catalogBlock[1].matchAll(
    /\[COMPANY_ACTIONS\.([A-Z_]+)\]: \{([\s\S]*?)\n {2}\},/g,
  )) {
    const code = codeByName.get(name);
    if (!code) throw new Error(`COMPANY_ACTIONS da ${name} yo'q`);
    const defaults = body.match(/defaultRoles: \[([\s\S]*?)\]/);
    const assignable = body.match(/assignableRoles: \[([\s\S]*?)\]/);
    entries.push({
      code,
      defaultRoles: roles(defaults?.[1] ?? ''),
      assignableRoles: roles(assignable?.[1] ?? ''),
    });
  }
  return entries;
}

describe('amal huquqlari: frontend nusxasi backend katalogiga mos', () => {
  const backend = readBackendCatalog();

  it('katalogdagi barcha amallar frontendda ham bor (kam ham, ortiq ham emas)', () => {
    expect([...backend.map((a) => a.code)].sort()).toEqual(
      Object.keys(ASSIGNABLE_ROLES_BY_ACTION).sort(),
    );
    expect(Object.keys(DEFAULT_ACTION_ROLES).sort()).toEqual(
      Object.keys(ASSIGNABLE_ROLES_BY_ACTION).sort(),
    );
  });

  it.each(backend)(
    '$code — tanlanadigan va default rollar bir xil',
    ({ code, assignableRoles, defaultRoles }) => {
      const action = code as CompanyActionCode;
      expect([...(ASSIGNABLE_ROLES_BY_ACTION[action] ?? [])].sort()).toEqual(
        [...assignableRoles].sort(),
      );
      // Rahbar frontendda saqlanmaydi — u har doim ruxsatli.
      expect([...(DEFAULT_ACTION_ROLES[action] ?? [])].sort()).toEqual(
        defaultRoles.filter((r) => r !== 'company_admin').sort(),
      );
    },
  );

  it('Sozlamalar saqlashda barcha amallar yuboriladi', () => {
    /*
     * Payloadda kalit yo'q bo'lsa backend butun JSONB ni almashtiradi va
     * DB'dagi grant o'chib ketadi (order_item_remove shu yo'l bilan
     * sozlanmasdan qolgan edi).
     */
    const api = readFileSync(
      resolve(repoRoot, 'frontend/src/modules/auth/api/auth.api.ts'),
      'utf8',
    );
    const schema = readFileSync(
      resolve(repoRoot, 'frontend/src/modules/auth/schemas/auth.schema.ts'),
      'utf8',
    );
    const settings = readFileSync(
      resolve(repoRoot, 'frontend/src/pages/SettingsPage.tsx'),
      'utf8',
    );
    for (const code of backend.map((a) => a.code)) {
      expect(api).toContain(`${code}:`);
      expect(settings).toContain(`"${code}"`);
    }
    expect(schema).toContain('itemRemovePermissions');
    expect(settings).toContain('itemRemovePermissions');
  });
});
