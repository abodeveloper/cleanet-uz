import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Drift-guard: BUYURTMALAR RO'YXATI ODATIY HOLDA «JARAYONDA» BO'LSIN.
 *
 * Har kuni ro'yxatga qaraydigan odam «hozir nima bilan ishlayapmiz?» degan
 * savolga javob izlaydi. Yopilgan buyurtmalar vaqt o'tgani sari to'planib
 * boradi va ochiq ishni ko'mib tashlaydi — arxiv odatiy ko'rinish
 * bo'lolmaydi.
 *
 * Ro'yxat uch o'qdan iborat (bosqich → tur → diqqat), lekin ular EKRANDA
 * teng emas: faqat BOSQICH bo'lim almashtirgichi bo'ladi, qolgani toolbar
 * ichidagi oddiy tanlov. Uchala o'qni chip qatoriga aylantirish sahifani
 * filtr sho'rvasiga aylantirardi — to'rtta boshqaruv qatori ustma-ust.
 */
describe('buyurtmalar ro‘yxati — ko‘rinishlar ierarxiyasi', () => {
  const page = readFileSync(
    join(__dirname, 'OrdersPage.tsx'),
    'utf8',
  );
  const backend = readFileSync(
    join(
      __dirname,
      '../../../backend/src/modules/orders/order-query.service.ts',
    ),
    'utf8',
  );

  it('parametrsiz ro‘yxat — «Jarayonda»', () => {
    // `stage` bo'sh bo'lsa (toza URL, «Tozalash» dan keyin) — jarayonda.
    expect(page).toContain('const stageValue = filters.stage || "open";');
    expect(page).toMatch(/else if \(stage !== "all"\) next\.open = "true";/);
  });

  it('faqat BOSQICH bo‘lim almashtirgichi bo‘ladi', () => {
    // Uchala o'q ham chip qatori bo'lsa, jadval ustida to'rtta boshqaruv
    // qatori yig'ilib qolardi.
    expect(page).toContain('onValueChange={setStage}');
    expect(page).not.toContain('FilterCountChips');
    // Qolgan o'qlar toolbar tanlovi sifatida.
    expect(page).toMatch(/key: "fulfillmentMode"/);
    expect(page).toMatch(/key: "focus"/);
  });

  it('arxivda diqqat tanlovi umuman chiqmaydi', () => {
    // Yopilgan buyurtma «kechikkan» bo'lib kutmaydi.
    expect(page).toContain('if (stageValue !== "closed") {');
  });

  it('ochiq ro‘yxat ISH TARTIBIDA keladi', () => {
    // Yaratilgan sana bo'yicha saralasa, kechagi kechikkan buyurtma
    // bugungi yangisidan pastda qolib ketardi.
    expect(backend).toMatch(
      /if \(query\.open && !query\.sortBy\) \{\s*this\.applyQueueDeadlineOrder\(/,
    );
  });

  it('chip sonlari ro‘yxat bilan bir xil filtrlardan', () => {
    // Aks holda chipdagi raqam bosilgandan keyingi natijaga to'g'ri kelmasdi.
    expect(page).toContain('useOrderViewCounts(listParams)');
  });
});
