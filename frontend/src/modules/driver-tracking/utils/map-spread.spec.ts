import { describe, expect, it } from 'vitest';
import { spreadOffsets } from './map-spread';

const at = (id: string, x: number, y: number) => ({ id, x, y });
const final = (p: { id: string; x: number; y: number }, o: Map<string, { dx: number; dy: number }>) => ({
  x: p.x + o.get(p.id)!.dx,
  y: p.y + o.get(p.id)!.dy,
});

describe('ustma-ust belgilarni yoyish', () => {
  it('uzoqdagilar joyida qoladi', () => {
    const o = spreadOffsets([at('a', 0, 0), at('b', 100, 0)]);
    expect(o.get('a')).toEqual({ dx: 0, dy: 0 });
    expect(o.get('b')).toEqual({ dx: 0, dy: 0 });
  });

  it('bitta joydagi uchtasi ajraladi — orasi kamida belgi o‘lchami', () => {
    const pts = [at('a', 50, 50), at('b', 51, 50), at('c', 50, 52)];
    const o = spreadOffsets(pts, 34);
    const f = pts.map((p) => final(p, o));
    for (let i = 0; i < f.length; i++) {
      for (let j = i + 1; j < f.length; j++) {
        expect(Math.hypot(f[i].x - f[j].x, f[i].y - f[j].y)).toBeGreaterThanOrEqual(33);
      }
    }
  });

  it('tartib barqaror — kirish tartibi o‘zgarsa ham natija bir xil', () => {
    const a = spreadOffsets([at('x', 0, 0), at('y', 2, 0)]);
    const b = spreadOffsets([at('y', 2, 0), at('x', 0, 0)]);
    expect(a.get('x')).toEqual(b.get('x'));
  });
});
