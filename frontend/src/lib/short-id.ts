/** Buyum qisqa ID formati: 1055-1 */
export function isValidShortId(value: string): boolean {
  return /^\d+-\d+$/.test(value.trim());
}
