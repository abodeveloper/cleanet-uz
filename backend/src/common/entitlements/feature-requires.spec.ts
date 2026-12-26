import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FEATURE_INCLUDES,
  FEATURE_REQUIRES,
  unmetRequirements,
} from './features';
import {
  brokenByOverride,
  featureSource,
  sanitizePlanFeatures,
  withOverride,
  type PlanAccess,
} from './plan-features';

describe('FEATURE_REQUIRES', () => {
  it('kerakli funksiyasiz funksiya topiladi; `any` da bittasi yetadi', () => {
    expect(unmetRequirements(['customer_bot_ai'])).toEqual(['customer_bot_ai']);
    expect(unmetRequirements(['kabinet', 'customer_sms'])).toEqual([]);
    expect(unmetRequirements(['bot_ordering', 'kabinet'])).toEqual(['kabinet']);
  });

  // Ekran (tahrir oynasi) shu qoidaning nusxasi bilan ishlaydi — ajralib qolsa,
  // oyna saqlashga ruxsat beradi-yu server rad etadi.
  it('frontend nusxasi server bilan bir xil', () => {
    const src = readFileSync(
      join(__dirname, '../../../../frontend/src/modules/entitlements/index.ts'),
      'utf8',
    );
    const block = /FEATURE_REQUIRES[^=]*= \{([\s\S]*?)\n\};/.exec(src)?.[1];
    expect(block).toBeDefined();
    const front: Record<string, unknown> = {};
    for (const m of block!.matchAll(/(\w+): \{ (all|any): \[([^\]]*)\] \}/g)) {
      front[m[1]] = {
        [m[2]]: m[3].split(',').map((x) => x.trim().slice(1, -1)),
      };
    }
    expect(front).toEqual(JSON.parse(JSON.stringify(FEATURE_REQUIRES)));
  });
});

describe('FEATURE_INCLUDES — Kabinet bot bilan birga', () => {
  const access = (
    features: string[],
    overrides: PlanAccess['overrides'] = {},
  ): PlanAccess => ({
    code: 'p',
    features: sanitizePlanFeatures(features),
    overrides,
  });

  it('eski saqlangan tarifda bot bor — Kabinet ham ochiq', () => {
    expect(sanitizePlanFeatures(['customer_bot'])).toEqual([
      'customer_bot',
      'kabinet',
    ]);
    expect(sanitizePlanFeatures(['customer_sms'])).toEqual(['customer_sms']);
  });

  it('bot korxonaga alohida berilsa — Kabinet ham; ataylab olib qo‘yilsa — yo‘q', () => {
    expect(
      featureSource(access([], { customer_bot: 'grant' }), 'kabinet'),
    ).toBe('grant');
    expect(featureSource(access([]), 'kabinet')).toBe('none');
    expect(
      featureSource(access(['customer_bot'], { kabinet: 'revoke' }), 'kabinet'),
    ).toBe('revoke');
  });

  it('frontend nusxasi server bilan bir xil', () => {
    const src = readFileSync(
      join(__dirname, '../../../../frontend/src/modules/entitlements/index.ts'),
      'utf8',
    );
    const block = /FEATURE_INCLUDES[^=]*= \{([\s\S]*?)\n\};/.exec(src)![1];
    const front = Object.fromEntries(
      [...block.matchAll(/(\w+): \[([^\]]*)\]/g)].map((m) => [
        m[1],
        m[2].split(',').map((x) => x.trim().slice(1, -1)),
      ]),
    );
    expect(front).toEqual(FEATURE_INCLUDES);
  });
});

describe('brokenByOverride', () => {
  const plan: PlanAccess = {
    code: 'p',
    features: ['customer_bot', 'kabinet', 'customer_sms'],
    overrides: {},
  };
  const check = (
    a: PlanAccess,
    f: Parameters<typeof withOverride>[1],
    m: Parameters<typeof withOverride>[2],
  ) => brokenByOverride(a, withOverride(a, f, m));

  it('kerakli funksiyasiz qo‘shimcha berilmaydi', () => {
    expect(check(plan, 'instagram_ai', 'grant')).toEqual(['instagram_ai']);
    expect(check(plan, 'customer_bot_ai', 'grant')).toEqual([]);
  });

  it('bog‘liqi ishlab turgan funksiya olib qo‘yilmaydi; `any` da boshqasi yetadi', () => {
    const withAi = {
      ...plan,
      overrides: { customer_bot_ai: 'grant' as const },
    };
    expect(check(withAi, 'customer_bot', 'revoke')).toEqual([
      'customer_bot_ai',
    ]);
    // Kabinet SMS orqali ham ochiladi — bot olinsa ham ishlaydi.
    expect(check(plan, 'customer_bot', 'revoke')).toEqual([]);
    const noBot = { ...plan, overrides: { customer_bot: 'revoke' as const } };
    expect(check(noBot, 'customer_sms', 'revoke')).toEqual(['kabinet']);
  });

  it('«tarifdagidek» ham tekshiriladi; eski buzilish tuzatishni to‘smaydi', () => {
    const p2: PlanAccess = {
      code: 'p2',
      features: ['customer_bot', 'customer_bot_ai'],
      overrides: { customer_bot: 'revoke', customer_bot_ai: 'revoke' },
    };
    expect(check(p2, 'customer_bot_ai', 'default')).toEqual([
      'customer_bot_ai',
    ]);
    // Avvaldan buzuq: AI qo'shimcha, bot olingan — botni qaytarish mumkin,
    // boshqa aloqasiz o'zgarish ham to'silmaydi.
    const broken: PlanAccess = {
      ...plan,
      overrides: { customer_bot_ai: 'grant', customer_bot: 'revoke' },
    };
    expect(check(broken, 'customer_bot', 'default')).toEqual([]);
    expect(check(broken, 'promo_sms', 'grant')).toEqual([]);
  });
});
