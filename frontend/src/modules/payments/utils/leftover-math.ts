/** Kechish/qarz bo'linishi — UI va hooklar uchun yagona hisob. */
export function amountsMatch(a: number, b: number) {
  return Math.abs(a - b) <= 0.01;
}

export function splitLeftover(leftover: number, waiveAmountRaw: string) {
  const waiveCap = leftover;
  const waive = Math.min(Number(waiveAmountRaw) || 0, waiveCap);
  const debt = Math.max(0, leftover - waive);
  const exceeds = (Number(waiveAmountRaw) || 0) > waiveCap + 0.01;
  return { waiveCap, waive, debt, exceeds };
}
