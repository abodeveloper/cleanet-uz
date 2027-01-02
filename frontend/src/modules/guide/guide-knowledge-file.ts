import { translateIn } from '@/i18n/translate';
import { DRIVER_GUIDE } from './driver-guide';
import { guidePlainText, guideStepText } from './guide-text';

/**
 * AI yordamchi bilimi uchun haydovchi yo'riqnomasi — ekrandagi matnning
 * O'ZIDAN. Qo'lda ikkinchi nusxa yozilsa, biri albatta eskirardi.
 *
 * Har holat BITTA qatorda: backend savolga mos QATORLARNI tanlaydi
 * (`focusContent`), alohida qatordagi qadamlar yarim yo'lda uzilib qolardi.
 */
export function renderGuideKnowledgeFile(): string {
  const t = (key: string, params?: Record<string, string>) => translateIn('uz-Latn', key, params);
  const body = DRIVER_GUIDE.map((s) => {
    const base = `driverGuide.scenarios.${s.id}`;
    const steps = s.steps.map((step, i) => `${i + 1}) ${guidePlainText(guideStepText(t, base, step))}`);
    return [`- ${t(`${base}.title`)}:`, ...steps].join(' ');
  }).join('\n');
  return [
    '// AVTOMATIK FAYL — qo‘lda tahrirlanmaydi. Yaratish: cd frontend && npm run gen:guide',
    '// Manba: frontend/src/modules/guide/driver-guide.ts va `driverGuide.*` matnlari.',
    `export const DRIVER_GUIDE_TEXT = ${JSON.stringify(body.split('\n'), null, 2).replace(/\]$/, '')}].join('\\n');`,
    '',
  ].join('\n');
}
