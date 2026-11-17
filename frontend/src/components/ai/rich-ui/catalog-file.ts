import { richUiAllowed, richUiSignatures } from './catalog';

/** Backenddagi generated fayl matni — guard ham shu bilan solishtiradi. */
export function renderCatalogFile(): string {
  return `/* eslint-disable */
// AVTO-GENERATSIYA — qo'lda tahrirlamang: \`cd frontend && npm run gen:rich-ui\`.
// Manba: frontend/src/components/ai/rich-ui/catalog.ts (@openuidev/react-ui).

export const RICH_UI_ALLOWED: readonly string[] = ${JSON.stringify(richUiAllowed(), null, 2)};

export const RICH_UI_SIGNATURES = ${JSON.stringify(richUiSignatures())};
`;
}
