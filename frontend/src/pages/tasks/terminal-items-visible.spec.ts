import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  isTerminalItemStatus,
  liveItems,
  resolveTerminalItem,
} from '@/modules/orders/utils/terminal-item';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { ru } from '@/i18n/locales/ru';
import { en } from '@/i18n/locales/en';

const repoRoot = join(__dirname, '../../../..');
const read = (path: string) => readFileSync(join(repoRoot, path), 'utf8');

/**
 * Drift-guard: CHIQIB KETGAN BUYUM RO'YXATDAN YO'QOLMASIN.
 *
 * Bekor qilingan yoki yo'qolgan buyum qatordan olib tashlanmaydi — u
 * chizilgan holda, qizil belgi bilan turadi. Aks holda uni chiqargan odam
 * «hech narsa bo'lmadi» deb o'ylardi va amal o'chirishdan farq qilmasdi.
 *
 * Qoida qabul jadvalida bor edi, TAYYOR BUYURTMA jadvalida esa unutilgan:
 * operator kartada uch qator ko'rar, ulardan biri bekor qilingani haqida
 * hech qanday belgi yo'q edi.
 */
describe('chiqib ketgan buyum — kartalarda ko‘rinadi', () => {
  const parts = readFileSync(
    join(__dirname, 'taskCardParts.tsx'),
    'utf8',
  );

  const summary = (name: string) => {
    const start = parts.indexOf(`export function ${name}(`);
    expect(start).toBeGreaterThan(-1);
    const next = parts.indexOf('\nexport function ', start + 1);
    return parts.slice(start, next === -1 ? undefined : next);
  };

  for (const name of ['ReadyOrderItemsSummary']) {
    it(`${name} chiqib ketgan buyumni belgilaydi`, () => {
      const src = summary(name);
      expect(src).toContain('isTerminalItemStatus(item.itemStatus)');
      expect(src).toContain('line-through');
      // Belgi asosiy; sabab faqat FOYDALI bo'lsa. Uzun explain esse
      // chalkashtirardi («mijoz to'lamaydi» summa ustunida allaqachon bor).
      expect(src).toContain('<TerminalItemBadge item={item} />');
      expect(src).toContain('<TerminalItemNote');
      // Summa hisobga kirmasligi ko'rinsin, aks holda qatorlar
      // yig'indisi yakuniy summaga to'g'ri kelmagani sir bo'lib qolardi.
      expect(src).toContain('<TerminalItemLineTotal');
    });
  }

  it('sarlavhadagi son tirik buyumlar bo‘yicha', () => {
    // «Qadoqlangan buyumlar (3)» deb yozib, ichida bekor qilingani
    // turgani operatorga ham, mijozga ham noto'g'ri raqam berardi.
    expect(summary('ReadyOrderItemsSummary')).toContain(
      'const countedItems = liveItems(items).length;',
    );
    // Sex qabuli kartalarda (2026-12-12): son o'sha tirik buyumlardan.
    const intake = readFileSync(join(__dirname, 'IntakeItemsPanel.tsx'), 'utf8');
    expect(intake).toContain('const live = liveItems(ordered);');
    expect(intake).toContain("t('tasks.pickup.itemsCount', { count: live.length })");
  });

  it('buyum kartasi (haydovchi va sex qabuli) chiqib ketganini belgilaydi', () => {
    // Jadval o'rniga karta: chiqib ketgan buyum O'SHA karta, chizilgan va
    // belgi bilan; summasi umuman yozilmaydi — yig'indiga kirmagani sir qolmaydi.
    const card = readFileSync(join(__dirname, 'ItemCard.tsx'), 'utf8');
    expect(card).toContain('isTerminalItemStatus(item.itemStatus)');
    expect(card).toContain('line-through');
    expect(card).toContain('<TerminalItemBadge item={item} />');
    expect(card).toContain('<TerminalItemNote');
    const terminal = card.slice(
      card.indexOf('isTerminalItemStatus(item.itemStatus)'),
      card.indexOf('const hasDefect'),
    );
    expect(terminal).toContain('<TerminalItemLineTotal');
    expect(terminal).toContain('removed');
  });

  /*
   * «Hamma buyum shu holatdami?» degan shart chiqib ketgan buyumda
   * buziladi: bitta bekor qilingani «Yetkazishni rejalashtirish» tugmasini
   * butunlay to'sib qo'yardi (server ham xuddi shu qoida bilan rad etardi).
   */
  it('buyum bo‘yicha umumiy shartlar tirik buyumlar ustida', () => {
    const files = [
      '../../modules/orders/order-actions.ts',
      '../../modules/orders/utils/driver-task-status.ts',
      './task-card.utils.ts',
    ];
    for (const rel of files) {
      const src = readFileSync(join(__dirname, rel), 'utf8');
      expect(src).toContain('liveItems(');
      // Xom `items.every(... itemStatus ...)` qolmasin.
      const raw = [
        ...src.matchAll(/(?:task\.)?items(?:\s*\?\?\s*\[\])?\.every\(/g),
      ];
      expect({ rel, raw: raw.length }).toEqual({ rel, raw: 0 });
    }
  });

  it('holatlar ro‘yxati qo‘lda yozilmaydi', () => {
    expect(isTerminalItemStatus('cancelled')).toBe(true);
    expect(isTerminalItemStatus('lost')).toBe(true);
    expect(isTerminalItemStatus('packaged')).toBe(false);
    expect(isTerminalItemStatus(null)).toBe(false);
    expect(
      liveItems([
        { itemStatus: 'packaged' },
        { itemStatus: 'cancelled' },
      ]),
    ).toHaveLength(1);
  });
});

/**
 * Drift-guard: QIZIL BELGI «NIMA BO'LDI» DEB AYTSIN.
 *
 * Ilgari `lost` holati ekranda HAR DOIM «Kelmadi» deb yozilardi —
 * qadoqlangandan keyin yo'qolgan buyumda ham. Sabab esa umuman
 * ko'rinmasdi. Foydalanuvchi shuni «tushunib bo'lmaydi: bu yo'qolganmi,
 * qabulda adashib kiritilganmi, bekor qilinganmi?» deb ko'rsatgan edi.
 */
describe('chiqib ketgan buyum — nima bo‘lgani o‘qiladi', () => {
  it('qabulda kelmagani yo‘qotishdan ALOHIDA holat', () => {
    const notArrived = resolveTerminalItem({
      itemStatus: 'lost',
      lostFromStatus: 'pending_intake',
      lostReason: 'haydovchi yozgan, mashinada yo‘q',
    });
    expect(notArrived?.kind).toBe('not_arrived');
    expect(notArrived?.reason).toBe('haydovchi yozgan, mashinada yo‘q');

    const missing = resolveTerminalItem({
      itemStatus: 'lost',
      lostFromStatus: 'ready_for_delivery',
      lostReason: 'Sexdan berishda topilmadi: A2 yo‘q',
    });
    expect(missing?.kind).toBe('missing_at_dispatch');
    expect(missing?.labelKey).toContain('missingAtDispatch');
    // Nomuvofiqlik haqidagi matn bosqich nomini so'ramaydi.
    expect(notArrived?.fromStatus).toBe(null);

    // Sex ishi davomida yo'qolgan — umumiy «yo'qolgan» (javon emas).
    const lost = resolveTerminalItem({
      itemStatus: 'lost',
      lostFromStatus: 'washing',
    });
    expect(lost?.kind).toBe('lost');
    expect(lost?.fromStatus).toBe('washing');
    expect(lost?.explainKey).toContain('explainFrom');
  });

  it('bosqichi noma‘lum yo‘qotishda «{{stage}}» so‘ralmaydi', () => {
    // Aks holda ekranda to'ldirilmagan parametr chiqib qolardi.
    const lost = resolveTerminalItem({ itemStatus: 'lost' });
    expect(lost?.explainKey).toBe('orderDetail.itemRemoval.state.lost.explain');
    expect(uzLatn.orderDetail.itemRemoval.state.lost.explain).not.toContain(
      '{{stage}}',
    );
    expect(uzLatn.orderDetail.itemRemoval.state.lost.explainFrom).toContain(
      '{{stage}}',
    );
  });

  it('bekor qilingan buyum sababi bilan o‘qiladi', () => {
    const cancelled = resolveTerminalItem({
      itemStatus: 'cancelled',
      cancelReason: 'xato kiritilgan',
    });
    expect(cancelled?.kind).toBe('cancelled');
    expect(cancelled?.reason).toBe('xato kiritilgan');
  });

  it('bo‘sh sabab yo‘q deb hisoblanadi', () => {
    // Bo'sh satr yorliqni («Sabab:») bo'sh qoldirib, xato taassurot
    // qoldirardi.
    expect(
      resolveTerminalItem({ itemStatus: 'cancelled', cancelReason: '   ' })
        ?.reason,
    ).toBe(null);
    expect(resolveTerminalItem({ itemStatus: 'packaged' })).toBe(null);
  });

  it('web TerminalItemNote foydali sababni filtrlaydi, uzun izoh yo‘q', () => {
    const note = read('frontend/src/components/orders/TerminalItemNote.tsx');
    expect(note).toContain('usefulLossReason');
    expect(note).toContain('stageHint');
    // Jadval qatorida uzun «mijoz to'lamaydi» esse kerak emas — belgi
    // yetarli; aks holda ekran yana chalkashib ketadi.
    expect(note).not.toMatch(/view\.explain/);
  });

  it('matnlar to‘rtala tilda bor', () => {
    const locales = {
      'uz-Latn': uzLatn,
      'uz-Cyrl': uzCyrl as unknown as typeof uzLatn,
      ru: ru as unknown as typeof uzLatn,
      en: en as unknown as typeof uzLatn,
    };
    const missing: string[] = [];
    for (const [locale, bundle] of Object.entries(locales)) {
      const state = bundle.orderDetail.itemRemoval.state as unknown as Record<
        string,
        Record<string, string> | string
      >;
      const keys = [
        'notArrived.label',
        'notArrived.explain',
        'missingAtDispatch.label',
        'missingAtDispatch.explain',
        'lost.label',
        'lost.explain',
        'lost.explainFrom',
        'lost.stageOnly',
        'cancelled.label',
        'cancelled.explain',
        'reasonLabel',
        'notCounted',
      ];
      for (const key of keys) {
        const value = key
          .split('.')
          .reduce<unknown>(
            (node, part) => (node as Record<string, unknown>)?.[part],
            state,
          );
        if (typeof value !== 'string' || !value.trim()) {
          missing.push(`${locale}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('NARX kartasi ham belgilaydi', () => {
    /*
      Narx kartasi aynan pul haqida, ya'ni «bu buyum hisobga kirmaydi»
      degan javob birinchi navbatda shu yerda kerak. Ilgari u yerda
      belgi yo'q edi va karta yolg'on gapirardi: qatorlar yig'indisi
      1 335 000, pastdagi «Xizmatlar jami» esa 705 000 bo'lib turardi.
    */
    const web = read('frontend/src/components/orders/OrderPricingCard.tsx');
    expect(web).toContain('isTerminalItemStatus(item.itemStatus)');
    expect(web).toContain('<TerminalItemBadge item={item} />');
    expect(web).toContain('<TerminalItemLineTotal');

    const mobile = read('mobile/src/features/orders/OrderPricingCard.tsx');
    expect(mobile).toContain('isTerminalItemStatus(item.itemStatus)');
    expect(mobile).toContain('TerminalItemNote');
    // Mobil jami o'zi hisoblanadi — chiqib ketgani qo'shilmasin.
    expect(mobile).toContain('line.removed ? sum :');
  });

  it('buyurtma/buyum tafsilotida ham kind-aware belgi', () => {
    /*
      Navbat kartalarida TerminalItemBadge bor edi, registr/tafsilotda
      esa StatusBadge: cancelled qizil, lost outline — odam bir xil
      hodisani ikki xil rangda ko'rardi.
    */
    for (const rel of [
      'frontend/src/pages/OrderDetailPage.tsx',
      'frontend/src/pages/ItemDetailPage.tsx',
      'mobile/app/orders/[id].tsx',
      'mobile/app/orders/[orderId]/items/[itemId].tsx',
    ]) {
      const src = read(rel);
      expect(src).toContain('TerminalItemBadge');
      expect(src).toContain('isTerminalItemStatus');
    }
  });

  it('belgi ranglari holatni ajratadi', () => {
    const web = read('frontend/src/components/orders/TerminalItemNote.tsx');
    expect(web).toMatch(/not_arrived:\s*'warning'/);
    expect(web).toMatch(/lost:\s*'danger'/);
    expect(web).toMatch(/cancelled:\s*'muted'/);
    const mobile = read('mobile/src/features/orders/TerminalItemNote.tsx');
    expect(mobile).toMatch(/not_arrived:\s*'warning'/);
    expect(mobile).toMatch(/lost:\s*'destructive'/);
    expect(mobile).toMatch(/cancelled:\s*'neutral'/);
  });

  it('mobil ham SHU manbani ishlatadi', () => {
    // Mobilda buyum qatorlari umuman belgilanmasdi: haydovchi kartada
    // sexga kelmagan gilamni tirik buyum bilan bir xil ko'rardi.
    const note = read('mobile/src/features/orders/TerminalItemNote.tsx');
    expect(note).toContain('resolveTerminalItem');
    for (const rel of [
      'mobile/src/features/tasks/TaskItemsPriceBlock.tsx',
      'mobile/src/features/tasks/OnSiteTaskCard.tsx',
      'mobile/app/orders/[id].tsx',
    ]) {
      expect(read(rel)).toContain('TerminalItemNote');
    }
    // Jami TIRIK buyumlar bo'yicha — chiqib ketgani mijozga hisoblanmaydi.
    expect(read('mobile/src/features/tasks/TaskItemsPriceBlock.tsx')).toContain(
      'const counted = liveItems(items);',
    );
  });

  it('navbat javoblari sababni YUBORADI', () => {
    /*
      Frontend nechta matn yozsa ham, sabab javobda bo'lmasa ekranda
      ko'rinmaydi: navbat mappinglari faqat `itemStatus` yuborardi.
    */
    const service = read(
      'backend/src/modules/orders/order-query.service.ts',
    );
    const hooks = [...service.matchAll(/\.\.\.terminalItemFields\(item\)/g)];
    expect(hooks.length).toBeGreaterThanOrEqual(4);
    const util = read('backend/src/common/utils/order-items.util.ts');
    expect(util).toContain('export function terminalItemFields');
  });

  it('eski «har doim Kelmadi» belgisi qaytib kelmaydi', () => {
    // `tasks.intake.notArrivedBadge` har qanday `lost` buyumga
    // yopishtirilar va qadoqlangandan keyin yo'qolganini ham
    // «kelmadi» deb ko'rsatardi.
    for (const rel of [
      'frontend/src/pages/tasks/taskCardParts.tsx',
      'frontend/src/i18n/locales/uz-latn.ts',
      'frontend/src/i18n/locales/uz-cyrl.ts',
      'frontend/src/i18n/locales/ru.ts',
      'frontend/src/i18n/locales/en.ts',
    ]) {
      expect(read(rel)).not.toContain('notArrivedBadge');
    }
  });
});

