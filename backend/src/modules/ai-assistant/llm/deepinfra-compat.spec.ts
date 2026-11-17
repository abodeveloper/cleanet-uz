import { parseJsonLoose, supportsForcedToolChoice } from './deepinfra.client';

describe('DeepInfra — model mosligi', () => {
  it('Anthropic modellariga tool majburlanmaydi (400 beradi)', () => {
    expect(supportsForcedToolChoice('anthropic/claude-sonnet-5-5')).toBe(false);
    expect(supportsForcedToolChoice('deepseek-ai/DeepSeek-V4.1-Flash-1017')).toBe(true);
  });

  it('JSON: qobiq va izoh ichidan ham o‘qiladi', () => {
    expect(parseJsonLoose('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Mana javob:\n{"a":{"b":2}}\nTayyor.')).toEqual({ a: { b: 2 } });
    expect(() => parseJsonLoose('javob yo‘q')).toThrow();
  });
});
