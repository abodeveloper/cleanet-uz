/** Model ba'zan ``` bilan o'raydi — Rendererga tushmasin (oqimda ham). */
export function stripOpenUiFences(text: string): string {
  let t = text.trim();
  t = t.replace(/^```(?:\w+)?\s*\n?/, '');
  t = t.replace(/\n?```\s*$/, '');
  return t.trim();
}
