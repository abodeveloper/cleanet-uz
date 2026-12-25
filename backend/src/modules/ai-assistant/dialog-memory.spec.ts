import { MODEL_TURNS, personLines, rememberedTurns } from './dialog-memory';

const turn = (role: 'user' | 'assistant', text: string) => ({ role, text });
const cut = (t: { text: string }, max: number) => t.text.slice(0, max);

describe('suhbat xotirasi', () => {
  it('eski javob qisqa, xodimning eski gapi uzunroq, oxirgilari batafsil', () => {
    const long = 'x'.repeat(3000);
    const out = rememberedTurns(
      Array.from({ length: 40 }, (_, i) =>
        turn(i % 2 ? 'assistant' : 'user', long),
      ),
      cut,
    );
    expect(out).toHaveLength(MODEL_TURNS);
    expect([out[0].length, out[1].length]).toEqual([400, 220]);
    expect(out.slice(-6).every((t) => t.length === 1000)).toBe(true);
    // Butun suhbat promptni bir necha barobar shishirmasin.
    expect(out.join('').length).toBeLessThan(12_000);
  });

  it('ismi noma’lum bo‘lsa — yozilmaydi', () => {
    expect(
      personLines({ name: '', role: 'operator', company: '', memories: [] }),
    ).toBe('');
    expect(
      personLines({
        name: 'Abbos',
        role: 'rahbar',
        company: 'Chisto',
        memories: [],
      }),
    ).toMatch(/Abbos[^]*Chisto/);
  });
});
