import { readFileSync } from 'fs';
import { join } from 'path';
import { sanitizeQuickReplies } from './instagram-conversations-rules';

describe('tez javoblar — server tekshiruvi', () => {
  it('ruscha matn saqlanadi, bo‘sh bo‘lsa maydon yo‘q', () => {
    const [a, b] = sanitizeQuickReplies([
      { id: 'a', title: 'Salom', text: 'Assalomu alaykum, {ism}!', textRu: ' Здравствуйте! ' },
      { id: 'b', title: 'Narx', text: 'Narx o‘lchamga bog‘liq', textRu: '   ' },
    ]);
    expect(a.textRu).toBe('Здравствуйте!');
    expect(b).not.toHaveProperty('textRu');
  });

  it('korxona telefoni — mijoz raqami, Cleanet bilan aloqa raqami (`phone`) EMAS', () => {
    const src = readFileSync(join(__dirname, 'instagram-conversations.service.ts'), 'utf8');
    const body = src.slice(src.indexOf('async quickReplyVars'), src.indexOf('async saveQuickReplies'));
    expect(body).toContain('customerPhone');
    expect(body).not.toMatch(/company\?\.phone\b/);
  });
});
