import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { canAccessRoute, getNavItems } from '@/lib/role-access';
import {
  rewashEffectiveNote,
  rewashHasLimit,
  rewashLimitInvalid,
  rewashLimitView,
  rewashRuleSentence,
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
      windowSize: 100,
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
    // Oyna: kichraysa — yengilroq, kattalashsa — og'irroq.
    expect(rewashEffectiveNote(r, { ...r, windowSize: 50 }, now).reason).toBe('favourable');
    expect(rewashEffectiveNote(r, { ...r, windowSize: 200 }, now).reason).toBe('scheduled');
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

  it('limit ustuni faqat «Limit + jarima» da', () => {
    expect(rewashHasLimit('per_return')).toBe(false);
    expect(rewashHasLimit('free_quota')).toBe(true);
    // Eski «Bir martalik» — limit kabi o'qiladi.
    expect(rewashHasLimit('flat_if_any')).toBe(true);
  });

  /*
   * Limit OYGA emas, ISHGA bog'liq: «xodimning oxirgi N ta ishida K tasi
   * bepul» (N va K sozlanadi). Oylik limit 600 ta va 40 ta yuvgan odamga
   * bir xil «3 tasi bepul» berardi — ko'p ishlagan jazolanardi.
   */
  it('limit — oxirgi N ta ish; «Bir martalik» tanlanmaydi', () => {
    const dialog = read('../components/payroll/RewashRuleDialog.tsx');
    expect(dialog).not.toContain("id: 'flat_if_any'");
    expect(dialog).toContain('windowSize:');
    expect(dialog).toContain('rewashLimitInvalid(');
    // Bepul son oynadan kichik bo'lishi shart («100 tadan 100 tasi» — jarima yo'q).
    expect(rewashLimitInvalid({ mode: 'free_quota', freeQuota: 2, windowSize: 100 })).toBe(false);
    expect(rewashLimitInvalid({ mode: 'free_quota', freeQuota: 100, windowSize: 100 })).toBe(true);
    expect(rewashLimitInvalid({ mode: 'free_quota', freeQuota: 0, windowSize: 0 })).toBe(true);
    expect(rewashLimitInvalid({ mode: 'per_return', freeQuota: 100, windowSize: 0 })).toBe(false);
    // Jumla oynani aytadi; oynasiz eski xabarda oynani o'ylab topmaydi.
    expect(rewashRuleSentence({ enabled: true, mode: 'free_quota', freeQuota: 2, windowSize: 100 })).toEqual({
      key: 'rewashPage.sentence.quota',
      params: { quota: 2, next: 3, window: 100 },
    });
    expect(rewashRuleSentence({ enabled: true, mode: 'free_quota', freeQuota: 3 }).key).toBe(
      'rewashPage.sentence.limited',
    );
    // Limit holati — oyna bilan.
    expect(
      rewashLimitView({ kind: 'window', quota: 2, window: 100, used: 3, remaining: 0 }),
    ).toEqual({ key: 'rewashPage.limit.over', params: { count: 1, window: 100 }, tone: 'danger' });
  });
});
