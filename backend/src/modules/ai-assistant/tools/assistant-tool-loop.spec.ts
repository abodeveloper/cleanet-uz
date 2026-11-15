import type {
  LlmToolReply,
  LlmToolSession,
  LlmToolStepOptions,
  LlmToolTurn,
} from '../llm/llm-tools.types';
import { runToolLoop, ToolLoopAbortedError } from './assistant-tool-loop';
import type {
  AssistantToolCall,
  AssistantToolResult,
} from './assistant-tool.types';

type Script = Array<Partial<LlmToolTurn>>;

/** Oldindan yozilgan javoblar bilan soxta model; nima olganini eslab qoladi. */
function fakeSession(script: Script) {
  const seen: Array<{
    replies: LlmToolReply[] | null;
    opts: LlmToolStepOptions;
  }> = [];
  let i = 0;
  const session: LlmToolSession = {
    step: (replies, opts) => {
      seen.push({ replies, opts });
      const t = script[Math.min(i++, script.length - 1)];
      if (t.text && opts.onText) opts.onText(t.text);
      return Promise.resolve({
        text: t.text ?? '',
        calls: t.calls ?? [],
        model: 'fake',
        usage: null,
      });
    },
  };
  return { session, seen };
}

const KNOWN = new Set(['pending_orders', 'order_lookup', 'problem_orders']);
const toCall = (name: string, args: Record<string, unknown>) =>
  KNOWN.has(name) ? ({ name, params: args } as AssistantToolCall) : null;
const execute = jest.fn((calls: AssistantToolCall[]) =>
  Promise.resolve(
    calls.map((c): AssistantToolResult => ({
      name: c.name,
      ok: true,
      summary: `natija:${c.name}`,
    })),
  ),
);
const base = {
  toCall,
  execute,
  format: (r: AssistantToolResult) => r.summary,
  maxRounds: 4,
  maxCalls: 6,
  deadline: Number.MAX_SAFE_INTEGER,
};

beforeEach(() => execute.mockClear());

describe('tool loop', () => {
  it('tool kerak bo‘lmasa birinchi javobni qaytaradi', async () => {
    const { session } = fakeSession([{ text: 'Salom' }]);
    const r = await runToolLoop({ ...base, session });
    expect(r).toMatchObject({ text: 'Salom', results: [], rounds: 0 });
    expect(execute).not.toHaveBeenCalled();
  });

  it('ketma-ket qadam: natija keyingi qadamga o‘sha id bilan qaytadi', async () => {
    const { session, seen } = fakeSession([
      { calls: [{ id: 'a', name: 'pending_orders', args: {} }] },
      { calls: [{ id: 'b', name: 'order_lookup', args: { orderRef: '12' } }] },
      { text: 'Javob' },
    ]);
    const r = await runToolLoop({ ...base, session });
    expect(r.text).toBe('Javob');
    expect(r.rounds).toBe(2);
    expect(seen[1].replies).toEqual([
      { id: 'a', name: 'pending_orders', content: 'natija:pending_orders' },
    ]);
    expect(seen[2].replies?.[0].id).toBe('b');
    expect(r.results.map((x) => x.name)).toEqual([
      'pending_orders',
      'order_lookup',
    ]);
  });

  it('ma’lumot savolida faqat BIRINCHI qadamda tool majburiy', async () => {
    const { session, seen } = fakeSession([
      { calls: [{ id: 'a', name: 'pending_orders', args: {} }] },
      { text: 'Javob' },
    ]);
    await runToolLoop({ ...base, session, requireToolFirst: true });
    expect(seen[0].opts.requireTool).toBe(true);
    expect(seen[1].opts.requireTool).toBe(false);
    const plain = fakeSession([{ text: 'Salom' }]);
    await runToolLoop({ ...base, session: plain.session });
    expect(plain.seen[0].opts.requireTool).toBe(false);
  });

  it('noma’lum tool — bajarilmaydi, lekin javobi o‘z o‘rnida qaytadi', async () => {
    const { session, seen } = fakeSession([
      {
        calls: [
          { id: 'x', name: 'drop_all_tables', args: {} },
          { id: 'y', name: 'pending_orders', args: {} },
        ],
      },
      { text: 'Tayyor' },
    ]);
    await runToolLoop({ ...base, session });
    expect(execute).toHaveBeenCalledWith([
      { name: 'pending_orders', params: {} },
    ]);
    expect(seen[1].replies?.map((r) => [r.id, !!r.isError])).toEqual([
      ['x', true],
      ['y', false],
    ]);
  });

  it('chaqiruv chegarasidan ortig‘i bajarilmaydi', async () => {
    const { session, seen } = fakeSession([
      {
        calls: [
          { id: '1', name: 'pending_orders', args: {} },
          { id: '2', name: 'order_lookup', args: {} },
          { id: '3', name: 'problem_orders', args: {} },
        ],
      },
      { text: 'Javob' },
    ]);
    await runToolLoop({ ...base, maxCalls: 2, session });
    expect(execute.mock.calls[0][0]).toHaveLength(2);
    expect(seen[1].replies?.[2]).toMatchObject({ id: '3', isError: true });
    // Chegara tugagach keyingi qadamda tool berilmaydi.
    expect(seen[1].opts.tools).toBe(false);
  });

  it('qadam chegarasida tool o‘chiriladi va model javob yozadi', async () => {
    const { session, seen } = fakeSession([
      { calls: [{ id: '1', name: 'pending_orders', args: {} }] },
      { text: 'Bor narsa bilan javob' },
    ]);
    const r = await runToolLoop({ ...base, maxRounds: 1, session });
    expect(seen[0].opts.tools).toBe(true);
    expect(seen[1].opts.tools).toBe(false);
    expect(r.text).toBe('Bor narsa bilan javob');
  });

  it('vaqt tugasa tool berilmaydi', async () => {
    const { session, seen } = fakeSession([{ text: 'Tez javob' }]);
    await runToolLoop({ ...base, deadline: 10, now: () => 20, session });
    expect(seen[0].opts.tools).toBe(false);
  });

  it('tool taqiqlangan qadamda bo‘sh javob — xato (zaxira yo‘liga)', async () => {
    const { session } = fakeSession([
      { calls: [{ id: '1', name: 'pending_orders', args: {} }] },
    ]);
    await expect(
      runToolLoop({ ...base, maxRounds: 1, session }),
    ).rejects.toThrow();
  });

  it('tool chaqirgan qadam matni ekrandan olib tashlanadi', async () => {
    const onReset = jest.fn();
    const { session } = fakeSession([
      {
        text: 'Tekshiraman…',
        calls: [{ id: '1', name: 'pending_orders', args: {} }],
      },
      { text: 'Javob' },
    ]);
    await runToolLoop({ ...base, onReset, session });
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('foydalanuvchi ketsa keyingi qadam ochilmaydi', async () => {
    const ctrl = new AbortController();
    const { session, seen } = fakeSession([
      { calls: [{ id: '1', name: 'pending_orders', args: {} }] },
      { text: 'Javob' },
    ]);
    execute.mockImplementationOnce((calls) => {
      ctrl.abort();
      return Promise.resolve(
        calls.map((c) => ({ name: c.name, ok: true, summary: '' })),
      );
    });
    await expect(
      runToolLoop({ ...base, signal: ctrl.signal, session }),
    ).rejects.toBeInstanceOf(ToolLoopAbortedError);
    expect(seen).toHaveLength(1);
  });
});
