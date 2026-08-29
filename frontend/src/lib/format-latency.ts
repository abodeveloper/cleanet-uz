/** AI va API javob vaqtini o‘qilishi oson qilib formatlaydi. */
export function formatLatencyMs(ms: number | null | undefined): string | null {
  if (ms == null || ms < 0) return null;

  const rounded = Math.round(ms);
  if (rounded < 1000) return `${rounded} ms`;

  const seconds = rounded / 1000;
  if (seconds < 10) {
    const text = seconds.toFixed(1).replace(/\.0$/, '');
    return `${text} s`;
  }

  return `${Math.round(seconds)} s`;
}
