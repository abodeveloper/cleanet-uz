import { describe, expect, it } from 'vitest';
import { ChunkLoadError, entryScriptOf, loadChunk, shouldReload } from './load-chunk';

const OLD = '/assets/index-old.js';
const NEW = '/assets/index-new.js';

describe('yuklanmagan bo‘lak', () => {
  it('yangi versiya chiqqan bo‘lsa bir marta qayta yuklanadi', () => {
    expect(shouldReload(OLD, NEW, [])).toBe(true);
    expect(shouldReload(OLD, NEW, [OLD])).toBe(false);
  });

  it('versiya o‘sha — internet xatosi, qayta yuklash yordam bermaydi', () => {
    expect(shouldReload(OLD, OLD, [])).toBe(false);
    expect(shouldReload(OLD, null, [])).toBe(false);
    expect(shouldReload(null, NEW, [])).toBe(false);
  });

  it('ikki versiya navbatma-navbat kelsa ham aylanib qolmaydi', () => {
    expect(shouldReload(NEW, OLD, [OLD])).toBe(true);
    expect(shouldReload(OLD, NEW, [OLD, NEW])).toBe(false);
  });

  it('kirish fayli atributlar tartibidan qat’i nazar topiladi', () => {
    expect(entryScriptOf(`<script>1</script><script type="module" crossorigin src="${NEW}"></script>`)).toBe(NEW);
    expect(entryScriptOf('<p>Xato</p>')).toBeNull();
  });

  it('tekshirib bo‘lmasa (internet yo‘q) — ChunkLoadError', async () => {
    await expect(loadChunk(() => Promise.reject(new Error('x')))).rejects.toBeInstanceOf(ChunkLoadError);
  });
});
