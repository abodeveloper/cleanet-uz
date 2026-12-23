import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import {
  OrderLifecycleStatus,
  isTerminalItemStatus,
} from '../../common/enums';

/**
 * Drift-guard: CHIQIB KETGAN BUYUM SHARTNI BUZMASIN.
 *
 * `syncOrderStatus` buyurtma holatini FAQAT tirik buyumlar bo'yicha
 * hisoblaydi — bekor qilingan yoki yo'qolgan buyum yopilishni to'smaydi.
 * Shu bilan bir xil qoidani boshqa joyda unutish jimgina o'lik shox
 * yaratadi: buyurtma `packaged` bo'lib «Tayyor buyurtmalar» navbatiga
 * tushadi, `items.every(...)` esa bekor qilingan buyum tufayli `false`
 * qaytaradi va operatorga «Buyurtma tayyor» xabari UMUMAN bormaydi.
 *
 * Aynan shu sodir bo'lgan edi: xodim xato buyumni bekor qilgan, buyurtma
 * tayyor bo'lgan, lekin hech kimga xabar kelmagan.
 */
describe('chiqib ketgan buyum — shartlarda hisobga olinmaydi', () => {
  const read = (rel: string) =>
    readFileSync(join(__dirname, rel), 'utf8');

  it('«hammasi qadoqlandi» sharti tirik buyumlar bo‘yicha', () => {
    const router = read('notification-router.service.ts');
    const fn = router.slice(
      router.indexOf('private allItemsPackaged'),
      router.indexOf('private liveItems'),
    );
    expect(fn).toContain('this.liveItems(order)');
    expect(fn).not.toMatch(/\(order\.items \?\? \[\]\)\.every/);
  });

  it('«Buyurtma tayyor» xabaridagi son ham tirik buyumlar', () => {
    // «4 ta buyum» deb yozib, bittasi bekor qilingan bo'lsa operator
    // yetkazishda kam buyum topib qolardi.
    const router = read('notification-router.service.ts');
    expect(router).toContain('const itemCount = this.liveItems(order).length;');
  });

  /*
   * Butun buyurtma bo'yicha «hammasi shu holatdami?» degan tekshiruv ikki
   * shaklda yoziladi va ikkalasi ham chiqib ketgan buyumda buziladi:
   *
   *   items.every((i) => i.itemStatus === X)     // hammasi X emas
   *   items.some((i) => i.itemStatus !== X)      // biror biri X emas
   *
   * Shuning uchun manba matnida shu ikki shakl qidiriladi va ular
   * `liveOrderItems(...)` ustida bo'lishi talab qilinadi. Foydalanuvchi
   * ANIQ tanlagan buyumlar (`dto.itemIds`) bundan mustasno — u yerda
   * bekor qilingan buyum tanlangani xato, demak xabar ham to'g'ri.
   */
  it('buyurtma bo‘yicha umumiy shartlar tirik buyumlar ustida', () => {
    const dirs = [
      join(__dirname, '../orders'),
      join(__dirname, '../payments'),
    ];
    // Foydalanuvchi tanlagan to'plamlar — ular butun buyurtma emas.
    // `splitItems` — `splitItemsIntoSubOrder` ga berilgan readyItems/reworkItems.
    const SELECTION = /^(reworkItems|readyItems|splitItems|selected|drafts|editable)$/;
    const hits: string[] = [];

    for (const dir of dirs) {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.service.ts')) continue;
        const src = readFileSync(join(dir, file), 'utf8');
        const lines = src.split('\n');

        // `const live = liveOrderItems(...)` — shunday e'lon qilingan
        // o'zgaruvchi ustidagi shart allaqachon himoyalangan.
        const guardedVars = new Set(
          [...src.matchAll(/const (\w+) = liveOrderItems\(/g)].map((m) => m[1]),
        );

        lines.forEach((line, index) => {
          const call = /(\w+)\.(every|some)\($/.exec(line.trim());
          const inline =
            /(\w+)\.(every|some)\(\((\w+)\) =>/.exec(line.trim()) ?? call;
          if (!inline) return;
          const receiver = inline[1];
          if (SELECTION.test(receiver)) return;

          // Shartning o'zi keyingi qatorlarda ham bo'lishi mumkin.
          const body = lines.slice(index, index + 6).join(' ');
          const isNegative =
            /itemStatus !==/.test(body) ||
            /!\w+\.has\(\w+\.itemStatus\)/.test(body);
          const isEveryEquals =
            inline[2] === 'every' && /itemStatus ===/.test(body);
          if (!isNegative && !isEveryEquals) return;

          // Tirik buyumlar ustida bo'lsa — joyida.
          const guarded =
            /liveOrderItems\(/.test(line) ||
            /liveOrderItems\(/.test(lines[index - 1] ?? '') ||
            guardedVars.has(receiver);
          if (!guarded) {
            hits.push(`${file}:${index + 1}: ${line.trim()}`);
          }
        });
      }
    }

    expect(hits).toEqual([]);
  });

  it('terminal holatlar ro‘yxati yagona manbadan', () => {
    expect(isTerminalItemStatus(OrderLifecycleStatus.CANCELLED)).toBe(true);
    expect(isTerminalItemStatus(OrderLifecycleStatus.LOST)).toBe(true);
    expect(isTerminalItemStatus(OrderLifecycleStatus.PACKAGED)).toBe(false);
  });
});
