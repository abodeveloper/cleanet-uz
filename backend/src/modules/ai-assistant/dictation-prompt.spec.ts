import { dictationPrompt } from './dictation-prompt';

describe('xodim diktovkasi topshirig‘i', () => {
  const p = dictationPrompt({
    languageHint: 'TIL',
    names: ['Umid Qodirov', ' ', 'Bek"zod\nErgashev'],
  });

  it('o‘z-o‘zini tuzatish, sonlar va inkor qoidasi bor', () => {
    expect(p).toContain('TIL');
    expect(p).toContain('keep only the final version');
    expect(p).toContain('№ 12');
    expect(p).toContain('"qilma" stays "qilma"');
    expect(p).toContain('Never answer');
  });

  it('ismlar tozalanadi; ism bo‘lmasa qator ham yo‘q', () => {
    expect(p).toContain('Umid Qodirov, Bek zod Ergashev.');
    expect(dictationPrompt({ languageHint: '', names: [] })).not.toContain(
      'Employees of the company',
    );
  });
});
