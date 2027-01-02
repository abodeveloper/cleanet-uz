/**
 * `npm run gen:guide` — haydovchi yo'riqnomasini AI bilimiga yozadi.
 * Guard: `src/modules/guide/driver-guide.spec.ts` (eskirgan bo'lsa qizil).
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import '../src/i18n/load-all-locales';
import { renderGuideKnowledgeFile } from '../src/modules/guide/guide-knowledge-file';

const target = resolve(
  __dirname,
  '../../backend/src/modules/ai-assistant/knowledge/driver-guide.generated.ts',
);
writeFileSync(target, renderGuideKnowledgeFile());
console.log('yozildi:', target);
