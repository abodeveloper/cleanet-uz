import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: limit ichidagi darhol kechishda tur majburiy emas.
 *
 * Frontend `orderWaiveNeedsManualType` ≤ autoLimit da turni yashiradi.
 * Backend `applyImmediateWaiver` ham shu qoidaga ergashishi shart —
 * aks holda haydovchi «Yetkazishni tasdiqlash»da 400 oladi
 * («Kechish turi tanlanishi shart»), garchi UI tur so‘ramasa ham.
 */
describe('limit ichidagi kechish — tur majburiy emas', () => {
  const src = readFileSync(
    join(__dirname, 'waiver-requests.service.ts'),
    'utf8',
  );

  const applyStart = src.indexOf('private async applyImmediateWaiver(');
  const apply = src.slice(
    applyStart,
    src.indexOf('private resolveWaiverComment(', applyStart),
  );

  it('applyImmediateWaiver mavjud', () => {
    expect(applyStart).toBeGreaterThan(-1);
  });

  it('maydon xodimida tur faqat limitdan ortiqda talab qilinadi', () => {
    expect(apply).toContain('needsManualType');
    expect(apply).toContain('waiveAmount > threshold + 0.01');
    expect(apply).toContain('requireTypeComment: true');
    // Eski xato: har qanday >0 maydon kechishida tur so‘rash
    expect(apply).not.toMatch(
      /FIELD_STAFF_ROLES\.has[\s\S]*?waiveAmount > 0\.01\s*\?\s*\{\s*requireTypeComment:\s*true/,
    );
  });

  it('limit ichida threshold turi avtomatik qo‘yiladi', () => {
    expect(apply).toContain('WaiverType.THRESHOLD');
    expect(apply).toContain('waiveAmount <= threshold + 0.01');
  });
});
