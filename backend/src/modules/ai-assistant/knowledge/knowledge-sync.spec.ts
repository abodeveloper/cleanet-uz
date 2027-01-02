import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import {
  ExpensePaidBy,
  ExpenseStatus,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  PaymentMethod,
  UserRole,
} from '../../../common/enums';
import {
  KNOWLEDGE_SECTIONS,
  ROLE_CAPABILITIES,
  formatKnowledgeContext,
  selectKnowledge,
} from './index';
import { ALL_SYSTEM_FACT_CODES, buildSystemFactsBlock } from './system-facts';

/**
 * Drift-guard: kod (yagona haqiqat) va AI bilim bazasi sinxronligini kafolatlaydi.
 * Kodga yangi status/rol/marshrut qo‘shilsa-yu bu yerda tushuntirilmasa — test qizil.
 * Ya’ni bilim bazasini «unutib bo‘lmaydi».
 */

/** Curated (qo‘lda yozilgan) bilim matni — auto fakt bloki hisobga olinmaydi. */
const curatedText = [
  ...KNOWLEDGE_SECTIONS.map((s) => `${s.title}\n${s.content}`),
  ...Object.values(ROLE_CAPABILITIES),
]
  .join('\n')
  .toLowerCase();

describe('AI bilim bazasi ↔ kod sinxronligi', () => {
  it('har bir rol (UserRole) uchun imkoniyat bloki bor', () => {
    const missing = Object.values(UserRole).filter(
      (role) => !(role in ROLE_CAPABILITIES),
    );
    expect(missing).toEqual([]);
  });

  // Prose bilan tushuntirilishi shart bo‘lgan enumlar (foydalanuvchiga muhim).
  const strictEnums: Record<string, string[]> = {
    OrderLifecycleStatus: Object.values(OrderLifecycleStatus),
    OrderFulfillmentMode: Object.values(OrderFulfillmentMode),
    ExpenseStatus: Object.values(ExpenseStatus),
    ExpensePaidBy: Object.values(ExpensePaidBy),
    PaymentMethod: Object.values(PaymentMethod),
  };

  for (const [enumName, values] of Object.entries(strictEnums)) {
    it(`${enumName} ning har bir kodi bilim bazasida tushuntirilgan`, () => {
      const missing = values.filter((v) => !curatedText.includes(v));
      expect(missing).toEqual([]);
    });
  }

  it('barcha tizim fakt kodlari auto blokda bor (drift-proof)', () => {
    const block = buildSystemFactsBlock();
    const missing = ALL_SYSTEM_FACT_CODES.filter((c) => !block.includes(c));
    expect(missing).toEqual([]);
  });

  it('frontend marshrutlari (top-level) bilim bazasida qamrab olingan', () => {
    const appPath = findFrontendApp();
    if (!appPath) {
      // Cross-package fayl topilmadi (masalan izolyatsiya) — backend testni buzmaymiz.
      console.warn(
        'frontend/src/App.tsx topilmadi — marshrut tekshiruvi o‘tkazib yuborildi',
      );
      return;
    }

    const app = readFileSync(appPath, 'utf8');
    const routes = new Set<string>();
    const re = /path="(\/[a-z0-9/-]*)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(app))) {
      const top = '/' + (m[1].split('/')[1] || '');
      routes.add(top);
    }

    const ignore = new Set(['/', '/login']);
    const missing = [...routes].filter(
      (r) => !ignore.has(r) && !curatedText.includes(r),
    );
    expect(missing).toEqual([]);
  });

  it.each([
    ['mijoz uyda yo‘q, nima qilaman?', '«Bajarilmadi»'],
    ['mashinam buzildi, nima qilay', '«Yura olmayman»'],
    ['gilamlar mashinaga sig‘madi', '«Mashina to‘ldi»'],
    ['mijoz kam to‘ladi, qolgani nima bo‘ladi', 'qarzga yoziladi'],
  ])('haydovchi savoli «%s» — yo‘riqnomadagi qadam topiladi', (q, expected) => {
    const guide = selectKnowledge('/tasks', q).find(
      (s) => s.id === 'driver-guide',
    );
    expect(guide?.content).toContain(expected);
  });

  it('formatKnowledgeContext auto fakt blokini kiritadi', () => {
    const ctx = formatKnowledgeContext(
      selectKnowledge('/', 'test'),
      'operator',
    );
    expect(ctx).toContain('Tizim faktlari');
    expect(ctx).toContain(OrderLifecycleStatus.PENDING_INTAKE);
  });
});

function findFrontendApp(): string | null {
  let dir = __dirname;
  for (let i = 0; i < 8; i += 1) {
    const candidate = resolve(dir, 'frontend/src/App.tsx');
    if (existsSync(candidate)) return candidate;
    dir = resolve(dir, '..');
  }
  return null;
}
