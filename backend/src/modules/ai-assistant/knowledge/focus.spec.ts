import { focusContent, queryTerms } from './focus';
import { KNOWLEDGE_SECTIONS, scoreSections, selectKnowledge } from './index';

const top = (q: string) =>
  scoreSections('/', q)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((x) => x.section.id);

describe('bilim bazasi — savolga mos joyi', () => {
  it.each([
    ['Kechish nima degani?', 'payments-finance'],
    ['Кечиш нима дегани?', 'payments-finance'],
    ['Кассани қандай ёпаман?', 'payments-finance'],
    ['SMS balansni qanday to‘ldiraman?', 'marketing-sms'],
    ['Bonus qanday ishlaydi?', 'marketing-sms'],
    ['Avans qanday beriladi?', 'payroll'],
  ])('%s → %s', (q, id) => {
    expect(top(q)).toContain(id);
  });

  it('uzun bo‘lim promptni egallab olmaydi, kerakli gap esa qoladi', () => {
    // Majburiy uch bo'lim chegaradan tashqari qo'shiladi.
    for (const q of ['Reklama sahifasi nima?', 'Kechish nima degani?', 'x']) {
      const picked = selectKnowledge('/', q);
      const size = picked.reduce((n, s) => n + s.content.length, 0);
      expect(size).toBeLessThan(27_000);
    }
    const money = selectKnowledge('/', 'Kechish nima degani?').find(
      (s) => s.id === 'payments-finance',
    );
    expect(money?.content).toContain('voz kechadi');
  });

  it('ochiq sahifaning tavsifi topiladi', () => {
    const pages = KNOWLEDGE_SECTIONS.find((s) => s.id === 'menus-pages')!;
    const text = focusContent(
      pages.content,
      queryTerms('Bu sahifa nima uchun?'),
      '/announcements',
      3000,
    );
    expect(text).toContain("- /announcements — E'lonlar");
    expect(text.length).toBeLessThan(3600);
  });
});
