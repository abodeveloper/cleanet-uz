import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPLAINT_RESOLUTIONS, RATING_REASONS } from './index';

const BACKEND = join(__dirname, '../../../../backend/src');
const listOf = (file: string, name: string) => {
  const src = readFileSync(join(BACKEND, file), 'utf8');
  const m = src.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`));
  return (m?.[1] ?? '').match(/'([a-z_]+)'/g)?.map((x) => x.slice(1, -1)) ?? [];
};

describe('sifat shikoyati — ro‘yxatlar backend bilan bir xil', () => {
  it('sabablar (botdagi tugmalar bilan bitta ro‘yxat)', () => {
    expect([...RATING_REASONS]).toEqual(listOf('common/settings/customer-bot.ts', 'RATING_REASONS'));
  });
  it('yechimlar', () => {
    expect([...COMPLAINT_RESOLUTIONS]).toEqual(
      listOf('entities/quality-complaint.entity.ts', 'COMPLAINT_RESOLUTIONS'),
    );
  });
});
