export { OPENUI_LAB_SYSTEM_PROMPT } from './openui-lab-prompt.generated';

/** Model ba'zan ``` bilan o'raydi — ekranga tushmasin (oqimda ham). */
export function stripOpenUiFences(text: string): string {
  let t = text.trim();
  t = t.replace(/^```(?:\w+)?\s*\n?/, '');
  t = t.replace(/\n?```\s*$/, '');
  return t.trim();
}
