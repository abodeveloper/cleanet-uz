import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  resolveAdvanceActions,
  type AdvanceActionsInput,
} from './advance-actions';

const base: AdvanceActionsInput = {
  onlineClick: true,
  window: true,
  hasAdvance: false,
  pendingAdvance: false,
  pendingOnlineAdvance: false,
  remaining: 300_000,
  pricingIncomplete: false,
};

describe('avans amallari — onlayn Click', () => {
  it('hech narsa yo‘q — «Naqd | Click» tanlovi', () => {
    expect(resolveAdvanceActions(base)).toEqual({ open: 'full', first: true, edit: false });
  });

  it('havola ochiq — faqat naqd qo‘shiladi', () => {
    const r = resolveAdvanceActions({ ...base, pendingOnlineAdvance: true });
    expect(r.open).toBe('cashOnly');
    expect(r.first).toBe(false);
  });

  it('naqd olingan (kassir kutmoqda) — qolgani Click bilan; naqd tahriri ham bor', () => {
    const r = resolveAdvanceActions({
      ...base,
      hasAdvance: true,
      pendingAdvance: true,
      remaining: 150_000,
    });
    expect(r).toEqual({ open: 'clickOnly', first: false, edit: true });
  });

  it('naqd tasdiqlangan, qoldiq bor — yana ikkala usul', () => {
    const r = resolveAdvanceActions({ ...base, hasAdvance: true, remaining: 50_000 });
    expect(r.open).toBe('full');
  });

  it('qoldiq qolmagan — qo‘shish yo‘q', () => {
    const r = resolveAdvanceActions({ ...base, hasAdvance: true, remaining: 0 });
    expect(r.open).toBeNull();
  });

  it('narx noma‘lum — qoldiq 0 bo‘lsa ham qo‘shsa bo‘ladi', () => {
    const r = resolveAdvanceActions({
      ...base,
      hasAdvance: true,
      remaining: 0,
      pricingIncomplete: true,
    });
    expect(r.open).toBe('full');
  });

  it('havola + kutilayotgan naqd — faqat tahrir (server ikkinchisini rad etadi)', () => {
    const r = resolveAdvanceActions({
      ...base,
      hasAdvance: true,
      pendingAdvance: true,
      pendingOnlineAdvance: true,
    });
    expect(r).toEqual({ open: null, first: false, edit: true });
  });
});

describe('avans amallari — onlayn Click o‘chiq (o‘zgarmagan)', () => {
  const off = { ...base, onlineClick: false };
  it('bitta forma, bir marta', () => {
    expect(resolveAdvanceActions(off).open).toBe('full');
    expect(resolveAdvanceActions({ ...off, hasAdvance: true }).open).toBeNull();
  });
});

describe('to‘rtala ekran shu qoidani ishlatadi', () => {
  const root = join(__dirname, '..', '..', '..', '..', '..');
  const files = [
    'frontend/src/pages/tasks/DriverTaskCard.tsx',
    'frontend/src/pages/tasks/IntakeCards.tsx',
    'mobile/src/features/tasks/DriverTaskCard.tsx',
    'mobile/app/intake.tsx',
  ];
  it.each(files)('%s', (file) => {
    const src = readFileSync(join(root, file), 'utf8');
    expect(src).toContain('resolveAdvanceActions(');
    // Qo'lda yozilgan eski shart qaytmasin.
    expect(src).not.toMatch(/canAddCashAdvance\s*=/);
  });
});
