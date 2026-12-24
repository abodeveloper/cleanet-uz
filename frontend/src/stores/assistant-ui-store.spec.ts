import { beforeEach, describe, expect, it } from 'vitest';
import { useAssistantUiStore, type AssistantThread } from './assistant-ui-store';

const store = () => useAssistantUiStore.getState();
const T = Date.now() - 60_000;
const thread = (id: string, patch: Partial<AssistantThread> = {}): AssistantThread => ({
  id,
  ownerKey: 'u:c',
  updatedAt: T,
  syncedAt: T,
  messages: [{ id: `${id}-m`, role: 'user', text: id }],
  ...patch,
});
const ids = () => store().threads.filter((t) => t.messages.length).map((t) => t.id);

beforeEach(() =>
  useAssistantUiStore.setState({
    ownerKey: 'u:c',
    activeId: 'a',
    threads: [thread('a'), thread('b')],
  }),
);

describe('suhbatlar keshi va server', () => {
  it('boshqa qurilmada o‘chirilgan suhbat keshdan ham ketadi', () => {
    store().mergeRemote([], ['b']);
    expect(ids()).toEqual(['a']);
    expect(store().activeId).toBe('a');
  });

  it('ochiq turgan suhbat o‘chirilgan bo‘lsa — yangi bo‘sh suhbat', () => {
    store().mergeRemote([], ['a']);
    expect(ids()).toEqual(['b']);
    const active = store().threads.find((t) => t.id === store().activeId);
    expect(active?.messages).toEqual([]);
  });

  it('saqlashga ulgurmagan yangi xabari bor suhbat qoladi', () => {
    useAssistantUiStore.setState({ threads: [thread('a', { updatedAt: T + 5000 })] });
    store().mergeRemote([], ['a']);
    expect(ids()).toEqual(['a']);
  });

  it('ochiq suhbatni o‘chirish boshqa eski suhbatni ochmaydi', () => {
    store().removeThread('a');
    expect(ids()).toEqual(['b']);
    expect(store().activeId).not.toBe('b');
    expect(store().threads.some((t) => t.id === store().activeId)).toBe(true);
  });
});
