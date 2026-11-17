/**
 * `npm run gen:rich-ui` — AI vizual blok katalogini backendga yozadi.
 * Guard: `src/components/ai/rich-ui/rich-ui-sync.spec.ts` (eskirgan bo'lsa qizil).
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderCatalogFile } from '../src/components/ai/rich-ui/catalog-file';

const target = resolve(
  __dirname,
  '../../backend/src/modules/ai-assistant/tools/assistant-rich-ui-catalog.generated.ts',
);
writeFileSync(target, renderCatalogFile());
console.log('yozildi:', target);
