import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FEATURE_REQUIRES, unmetRequirements } from './features';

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
