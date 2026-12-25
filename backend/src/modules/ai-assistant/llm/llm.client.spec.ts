import { AI_PLATFORM_KEY_FAILED_EVENT } from '../../../common/events/ai-key.event';
import { emptyBalanceError, LlmProviderError } from './llm-errors';
import { LlmClient } from './llm.client';
import type { LlmConfig, LlmGenerateInput } from './llm.types';

function setup(error: Error) {
  const fail = jest.fn().mockRejectedValue(error);
  const gemini = { generateText: fail, generateJson: fail };
  const emit = jest.fn();
  const client = new LlmClient(
    gemini as never,
    {} as never,
    {} as never,
    { emit } as never,
  );
  return { client, emit };
}

const input = (keySource: LlmConfig['keySource']): LlmGenerateInput =>
  ({
    llm: {
      provider: 'gemini',
      apiKey: 'k',
      model: 'gemini-x',
      embed: null,
      speech: null,
      tts: null,
      keySource,
    },
  }) as LlmGenerateInput;

describe('LlmClient — Cleanet key failure signal', () => {
  it('platform key rejected → event, error rethrown unchanged', async () => {
    const err = new LlmProviderError('429', 'quota');
    const { client, emit } = setup(err);
    await expect(client.generateText(input('platform'))).rejects.toBe(err);
    expect(emit).toHaveBeenCalledWith(AI_PLATFORM_KEY_FAILED_EVENT, {
      provider: 'gemini',
      model: 'gemini-x',
      reason: 'quota',
    });
  });

  it('empty balance is told apart from a minute limit', async () => {
    const { client, emit } = setup(emptyBalanceError());
    await expect(client.generateText(input('platform'))).rejects.toThrow();
    expect(emit).toHaveBeenCalledWith(
      AI_PLATFORM_KEY_FAILED_EVENT,
      expect.objectContaining({ reason: 'quota', balance: true }),
    );
  });

  it('own key, network error or a plain error → no event', async () => {
    const own = setup(new LlmProviderError('bad', 'auth'));
    await expect(own.client.generateJson(input('own'))).rejects.toThrow();
    expect(own.emit).not.toHaveBeenCalled();

    const net = setup(new LlmProviderError('timeout', 'other'));
    await expect(net.client.generateText(input('platform'))).rejects.toThrow();
    expect(net.emit).not.toHaveBeenCalled();

    const plain = setup(new Error('boom'));
    await expect(
      plain.client.generateText(input('platform')),
    ).rejects.toThrow();
    expect(plain.emit).not.toHaveBeenCalled();
  });
});
