import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { parseInline, parseRuleText, ruleTextToPlain } from './rule-text';

describe('parseInline', () => {
  it('**qalin** bo‘laklarni ajratadi', () => {
    expect(parseInline('Oddiy **qalin** matn')).toEqual([
      { text: 'Oddiy ', bold: false },
      { text: 'qalin', bold: true },
      { text: ' matn', bold: false },
    ]);
  });

  it('yopilmagan ** oddiy matn bo‘lib qoladi', () => {
    // Aks holda foydalanuvchi bitta yulduzcha yozib qo'ysa, matnning
    // qolgan qismi butunlay yo'qolardi.
    expect(parseInline('Yarim **ochiq')).toEqual([
      { text: 'Yarim **ochiq', bold: false },
    ]);
  });
});

describe('parseRuleText', () => {
  it('sarlavha, ro‘yxat, qadamlar va xatboshini ajratadi', () => {
    const blocks = parseRuleText(
      [
        'Kirish matni.',
        '',
        '## Ish vaqti',
        '- Birinchi',
        '- Ikkinchi',
        '',
        '1. Bir',
        '2. Ikki',
      ].join('\n'),
    );

    expect(blocks.map((b) => b.type)).toEqual([
      'paragraph',
      'heading',
      'bullets',
      'steps',
    ]);
  });

  it('ketma-ket ro‘yxat qatorlari BITTA blokka yig‘iladi', () => {
    const blocks = parseRuleText('- Bir\n- Ikki\n- Uch');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: 'bullets' });
    if (blocks[0].type === 'bullets') {
      expect(blocks[0].items).toHaveLength(3);
    }
  });

  it('ro‘yxat turi almashsa yangi blok boshlanadi', () => {
    const blocks = parseRuleText('- Bir\n1. Ikki');
    expect(blocks.map((b) => b.type)).toEqual(['bullets', 'steps']);
  });

  it('bir nechta qator bitta xatboshiga qo‘shiladi', () => {
    const blocks = parseRuleText('Birinchi qator\nikkinchi qator');
    expect(blocks).toHaveLength(1);
    if (blocks[0].type === 'paragraph') {
      expect(blocks[0].tokens[0].text).toBe('Birinchi qator ikkinchi qator');
    }
  });

  it('bo‘sh matn bo‘sh ro‘yxat beradi', () => {
    expect(parseRuleText('')).toEqual([]);
  });

  it('xom HTML matn bo‘lib qoladi, blok bo‘lib chizilmaydi', () => {
    // Parser HTML ni tanimaydi — u oddiy matn. Web va mobil bloklarni
    // o'z komponentlari bilan chizadi, ya'ni teg hech qachon bajarilmaydi.
    const blocks = parseRuleText('<b>salom</b>');
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe('paragraph');
  });
});

describe('ruleTextToPlain', () => {
  it('belgilarsiz sof matn qaytaradi', () => {
    expect(ruleTextToPlain('## Sarlavha\n- **Qalin** band')).toBe(
      'Sarlavha Qalin band',
    );
  });
});

describe('ulashilgan qatlam', () => {
  it('rule-text.ts web komponentini import qilmaydi', () => {
    // `mobile/` shu faylni AYNAN o'zini ishlatadi (Metro aliaslari).
    // Web komponenti import qilinsa, mobil bundle yig'ilmay qolardi.
    const source = readFileSync(join(__dirname, 'rule-text.ts'), 'utf8');
    expect(source).not.toMatch(/@\/components\//);
    expect(source).not.toMatch(/from ['"]react/);
  });
});
