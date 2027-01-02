/**
 * `npm run gen:guide` — lavozim yo'riqnomalarini AI bilimiga yozadi.
 * Guard: `src/modules/guide/staff-guides.spec.ts` (eskirgan bo'lsa qizil).
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import '../src/i18n/load-all-locales';
import { renderGuideKnowledgeFile } from '../src/modules/guide/guide-knowledge-file';

const target = resolve(
  __dirname,
  '../../backend/src/modules/ai-assistant/knowledge/staff-guide.generated.ts',
);
writeFileSync(target, renderGuideKnowledgeFile());
console.log('yozildi:', target);
