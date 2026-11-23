import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CUSTOMER_STAGE_SCENES } from './customer-stage-scene';

const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

describe('Kabinet bosqich rasmlari', () => {
  it('kalitlar ro‘yxati backend bilan bir xil', () => {
    const backend = read('../../../../backend/src/modules/customer-app/customer-app-view.ts');
    const block = backend.slice(backend.indexOf('export const CUSTOMER_STAGE_SCENES'));
    const keys = [...block.slice(0, block.indexOf('] as const')).matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]);
    expect(keys).toEqual([...CUSTOMER_STAGE_SCENES]);
  });

  it('har kalit uchun sahna chiziladi', () => {
    const art = read('./CustomerStageArt.tsx');
    for (const k of CUSTOMER_STAGE_SCENES) expect(art).toContain(`case '${k}':`);
  });

  it('multfilm bezaklari qaytmaydi — yulduzcha va tezlik chiziqlari yo‘q', () => {
    const art = read('./CustomerStageArt.tsx');
    expect(art).not.toMatch(/sparkle|twinkle|speed-?line/i);
  });
});
