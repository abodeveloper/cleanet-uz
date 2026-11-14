/**
 * Provayder oqimini (`text/event-stream`) o'qiydi: har hodisaning `data:`
 * qismini qaytaradi. Gemini (`alt=sse`) va DeepInfra (OpenAI uslubi) bitta
 * o'quvchini ulashadi. Bo'lak hodisa o'rtasida uzilishi mumkin — to'liq
 * kelmagan qism keyingi bo'lakka qoladi.
 */
export async function* sseData(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = done ? '' : (blocks.pop() ?? '');
    for (const block of blocks) {
      const data = dataOf(block);
      if (data) yield data;
    }
    if (done) return;
  }
}

/** Hodisa blokidagi `data:` qatorlari (bir nechta bo'lsa — qator bilan). */
export function dataOf(block: string): string {
  return block
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''))
    .join('\n')
    .trim();
}
