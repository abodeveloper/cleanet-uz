import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { canAccessRoute, getNavItems } from '@/lib/role-access';
import {
  rewashEffectiveNote,
  rewashHasLimit,
  rewashNextMonthStart,
} from '@/modules/payroll';

/**
 * «Qayta yuvish» (`/rewash`) — rag'bat bilan bir xil joyda (Moliya),
 * qoida va oy natijasi BITTA sahifada. Ilgari qoida «Sozlamalar → Ish haqi
 * tariflari» ichida, tariflar orasida turardi va «kimdan qancha ushlandi»
 * degan savolga hamma xodim bo'yicha javob yo'q edi.
 */
const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

describe('«Qayta yuvish» sahifasi', () => {
  it('Ish haqi menyusida, «Rag‘batlar» dan keyin; rahbar va kassirga', () => {
    for (const role of ['company_admin', 'cashier'] as const) {
      const finance = getNavItems(role).find(
        (g) => 'children' in g && g.labelKey === 'nav.payrollGroup',
      ) as { children: { to: string }[] } | undefined;
      const hrefs = finance?.children.map((c) => c.to) ?? [];
      expect(hrefs).toContain('/rewash');
      expect(hrefs.indexOf('/rewash')).toBe(hrefs.indexOf('/incentives') + 1);
      expect(canAccessRoute(role, '/rewash')).toBe(true);
    }
    expect(canAccessRoute('washer', '/rewash')).toBe(false);
  });

  it('qoida sozlamalardan ko‘chgan — tariflar ekranida u ham, havolasi ham YO‘Q', () => {
    // Avval tariflar ostida «Qayta yuvish jarimasi →» havolasi turardi.
    // Foydalanuvchi uni ortiqcha deb olib tashlatdi: qoida «Ish haqi →
    // Qayta yuvish» menyusida bor, tariflar ekrani faqat TARIF haqida.
    const web = read('../components/payroll/PayrollRatesTab.tsx');
    const mobile = read('../../../mobile/app/settings/payroll-rates.tsx');
    for (const src of [web, mobile]) {
      expect(src).not.toContain('rewashPenaltyMode');
      expect(src).not.toContain('payrollSettings.rewashMoved');
      expect(src).not.toContain('/rewash');
    }
  });

  it('qoida oynasi versiyalangan qoidani saqlaydi va «qachondan»ni oldindan aytadi', () => {
    const dialog = read('../components/payroll/RewashRuleDialog.tsx');
    // Eski yo'l (`PUT /payroll/settings`) qoidani yozmaydi — manba versiyalar.
    expect(dialog).toContain('useSaveRewashRule(');
    expect(dialog).not.toContain('useUpdatePayrollSettings');
    expect(dialog).toContain('rewashEffectiveNote(state.current, input, new Date(), state.locked)');
    const payload = dialog.slice(dialog.indexOf('const input = {'), dialog.indexOf('const note ='));
    expect(payload).not.toMatch(/driver|operator|payout/);
  });

  it('«Natijalar» va «Qoida» — alohida bo‘limlar', () => {
    const page = read('./RewashPage.tsx');
    expect(page).toContain("useUrlTabs<Tab>('tab', TABS, 'results')");
    expect(page).toContain('<RewashResultsTab');
    expect(page).toContain('<RewashRuleTab');
    const rule = read('./rewash/RewashRuleTab.tsx');
    expect(rule).toContain('useCancelPendingRewashRule(');
    expect(rule).toContain('rewashRuleDiff(');
  });

  it('kuchga kirish: yoqilgan qoida o‘zgarsa — keyingi oy, o‘chirish/yoqish — darhol', () => {
    const now = new Date('2026-10-15T07:00:00Z');
    const r = {
      enabled: true,
      mode: 'free_quota' as const,
      amount: 30_000,
      freeQuota: 3,
      internalWasherPercent: 100,
      clientWasherPercent: 60,
    };
    // Og'irroq (summa oshdi) — keyingi oydan.
    expect(rewashEffectiveNote(r, { ...r, amount: 50_000 }, now)).toEqual({
      immediate: false,
      from: new Date('2026-10-31T19:00:00.000Z'),
      reason: 'scheduled',
    });
    // Xodim foydasiga — darhol.
    expect(rewashEffectiveNote(r, { ...r, amount: 20_000 }, now).reason).toBe('favourable');
    expect(rewashEffectiveNote(r, { ...r, freeQuota: 5 }, now).reason).toBe('favourable');
    expect(rewashEffectiveNote(r, { ...r, amount: 20_000, freeQuota: 2 }, now).reason).toBe('scheduled');
    // Hali qaytish bo'lmagan (yangi korxona sozlayapti) — darhol.
    expect(rewashEffectiveNote(r, { ...r, amount: 50_000 }, now, false).reason).toBe('fresh');
    expect(rewashEffectiveNote(r, { ...r, enabled: false }, now).reason).toBe('off');
    expect(rewashEffectiveNote({ ...r, enabled: false }, r, now).reason).toBe('enable');
    // Dekabr → yanvar.
    expect(rewashNextMonthStart(new Date('2026-12-20T10:00:00Z')).toISOString()).toBe(
      '2026-12-31T19:00:00.000Z',
    );
  });

  it('mobil ekran bor va faqat o‘qiydi', () => {
    const path = join(__dirname, '../../../mobile/app/rewash.tsx');
    expect(existsSync(path)).toBe(true);
    const src = readFileSync(path, 'utf8');
    expect(src).toContain('useRewashOverview(');
    expect(src).not.toContain('useUpdatePayrollSettings');
  });

  it('limit ustuni faqat sanoqqa bog‘liq rejimlarda', () => {
    expect(rewashHasLimit('per_return')).toBe(false);
    expect(rewashHasLimit('free_quota')).toBe(true);
    expect(rewashHasLimit('flat_if_any')).toBe(true);
  });
});
