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
    for (const k of CUSTOMER_STAGE_SCENES) expect(art).toMatch(new RegExp(`case [\x27"]${k}[\x27"]:`));
  });

  it('ko‘rpa va parda buyurtmasiga gilam chizilmaydi', async () => {
    const { stageItemOf } = await import('../../pages/customer-app/stage-scene');
    const base = { status: 'pending', fulfillmentMode: 'workshop' };
    expect(stageItemOf({ ...base, itemKind: 'quilt' })).toBe('quilt');
    expect(stageItemOf({ ...base, itemKind: 'curtain' })).toBe('curtain');
    expect(stageItemOf({ ...base, itemKind: 'other' })).toBe('carpet');
    expect(stageItemOf({ ...base })).toBe('carpet');
    const art = read('./CustomerStageArt.tsx');
    expect(art).toContain('function Folded(');
    expect(art).toContain('function CurtainHanger(');
    const page = read('../../pages/customer-app/art.tsx');
    expect(page).toContain('item={item}');
  });

  it('multfilm bezaklari qaytmaydi — yulduzcha va tezlik chiziqlari yo‘q', () => {
    const art = read('./CustomerStageArt.tsx');
    expect(art).not.toMatch(/sparkle|twinkle|speed-?line/i);
  });
});
