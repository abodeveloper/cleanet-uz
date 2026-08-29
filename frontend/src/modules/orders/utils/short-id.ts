/**
 * Buyum shortId (masalan `23-1`) — oddiy `-` brauzerda qator uzilishi
 * nuqtasi. Nobreak hyphen (`U+2011`) bilan almashtiramiz — «1» pastga tushmaydi.
 */
export function formatShortId(id: string): string {
  return id.replace(/-/g, '\u2011');
}
