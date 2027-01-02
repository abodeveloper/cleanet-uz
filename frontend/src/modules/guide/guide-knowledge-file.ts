import { translateIn } from '@/i18n/translate';
import { guidePlainText, guideStepText } from './guide-text';
import { STAFF_GUIDES, type StaffGuide } from './staff-guides';

const t = (key: string, params?: Record<string, string>) => translateIn('uz-Latn', key, params);

/**
 * Har holat BITTA qatorda: backend savolga mos QATORLARNI tanlaydi
 * (`focusContent`), alohida qatordagi qadamlar yarim yo'lda uzilib qolardi.
 */
function guideLines({ root, scenarios }: StaffGuide): string[] {
  return scenarios.map((s) => {
    const base = `${root}.scenarios.${s.id}`;
    const steps = s.steps.map((step, i) => `${i + 1}) ${guidePlainText(guideStepText(t, base, step))}`);
    return [`- ${t(`${base}.title`)}:`, ...steps].join(' ');
  });
}

/**
 * AI yordamchi bilimi uchun lavozim yo'riqnomalari — ekrandagi matnning
 * O'ZIDAN. Qo'lda ikkinchi nusxa yozilsa, biri albatta eskirardi.
 */
export function renderGuideKnowledgeFile(): string {
  const guides = Object.entries(STAFF_GUIDES).map(
    ([name, guide]) =>
      `  ${name}: ${JSON.stringify(guideLines(guide as StaffGuide), null, 4).replace(/\]$/, '  ]')}.join('\\n'),`,
  );
  return [
    '// AVTOMATIK FAYL — qo‘lda tahrirlanmaydi. Yaratish: cd frontend && npm run gen:guide',
    '// Manba: frontend/src/modules/guide/staff-guides.ts va uning matnlari.',
    'export const STAFF_GUIDE_TEXT = {',
    ...guides,
    '};',
    '',
  ].join('\n');
}
