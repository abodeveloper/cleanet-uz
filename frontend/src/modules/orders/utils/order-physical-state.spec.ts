import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isOrderInWarehouse,
  physicalStateHintKey,
  resolveOrderPhysicalState,
  type OrderPhysicalStateInput,
} from './order-physical-state';
import { collectItemPhysicalLocations } from './physical-locations';
import { uzLatn } from '../../../i18n/locales/uz-latn';
import { uzCyrl } from '../../../i18n/locales/uz-cyrl';
import { ru } from '../../../i18n/locales/ru';
import { en } from '../../../i18n/locales/en';

/**
 * Drift-guard: «BUYUM HOZIR QAYERDA» degan savol javobsiz qolmasin.
 *
 * Ilgari buyurtma tafsilotida ombor joyi UMUMAN chizilmasdi: buyum
 * qatorlaridagi qadoqlash javoni «omborga ko'chgan» deb ataylab
 * so'ndirilar, o'rniga chiqishi kerak bo'lgan ombor qatorini esa hech kim
 * ishlatmasdi (`OrderPhysicalLocationList` yozilgan-u, chaqirilmagan
 * komponent edi). Natijada omborda yotgan buyurtma «Yetkazishga tayyor»
 * badge'i ostida joysiz turardi.
 */

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../../../..');
const read = (path: string) => readFileSync(resolve(repoRoot, path), 'utf8');

const LOCALES = {
  'uz-Latn': uzLatn,
  'uz-Cyrl': uzCyrl as unknown as typeof uzLatn,
  ru: ru as unknown as typeof uzLatn,
  en: en as unknown as typeof uzLatn,
};

/** Qadoqlangan, ombor izlari yo'q buyurtma. */
const packagedOrder: OrderPhysicalStateInput = {
  status: 'ready_for_delivery',
  items: [
    { itemStatus: 'ready_for_delivery', rackNumber: 'A1' },
    { itemStatus: 'ready_for_delivery', rackNumber: 'A2' },
  ],
};

describe('buyurtmaning jismoniy holati', () => {
  it('omborda turgan buyurtma REJA bilan ham omborda qoladi', () => {
    // Rejalashtirish gilamni javondan OLMAYDI — uni keyinroq sexdan
    // beruvchi olib chiqadi. Aynan shu farq ekranda ko'rinmasdi.
    const state = resolveOrderPhysicalState({
      ...packagedOrder,
      storedAt: '2026-09-01T10:00:00.000Z',
      warehouseLocation: 'A',
      deliveryScheduledAt: '2026-09-10T10:00:00.000Z',
    });
    expect(state).toEqual({
      place: 'warehouse',
      locations: ['A'],
      deliveryPlanned: true,
    });
  });

  it('joy maydoni o‘chirilgan korxonada ham OMBORDA deb o‘qiladi', () => {
    // Belgi `warehouse_location` emas, `stored_at` — backenddagi ombor
    // doirasi ham shunday. Aks holda buyum «qadoqlash javonida» bo'lib
    // ko'rinib, odam allaqachon bo'shatilgan katakka yuborilardi.
    const state = resolveOrderPhysicalState({
      ...packagedOrder,
      storedAt: '2026-09-01T10:00:00.000Z',
      warehouseLocation: null,
    });
    expect(state?.place).toBe('warehouse');
    expect(state?.locations).toEqual([]);
  });

  it('sexdan berilgan buyum omborda emas', () => {
    const state = resolveOrderPhysicalState({
      ...packagedOrder,
      storedAt: '2026-09-01T10:00:00.000Z',
      warehouseLocation: 'A',
      workshopReleasedAt: '2026-09-09T10:00:00.000Z',
    });
    expect(state?.place).toBe('released');
    expect(state?.locations).toEqual([]);
    expect(isOrderInWarehouse({
      storedAt: '2026-09-01T10:00:00.000Z',
      warehouseLocation: 'A',
      workshopReleasedAt: '2026-09-09T10:00:00.000Z',
    })).toBe(false);
  });

  it('javondagi buyurtmada HAMMA javon ko‘rinadi, takrorlanmaydi', () => {
    // Katta buyurtma bitta katakka sig'maydi — faqat bittasini ko'rsatish
    // buyurtmaning yarmi qayerdaligini yashirib qo'yardi.
    const state = resolveOrderPhysicalState({
      status: 'ready_for_delivery',
      items: [
        { itemStatus: 'packaged', rackNumber: 'A1' },
        { itemStatus: 'packaged', rackNumber: 'A2' },
        { itemStatus: 'ready_for_delivery', rackNumber: 'A1' },
      ],
    });
    expect(state?.place).toBe('packaging_rack');
    expect(state?.locations).toEqual(['A1', 'A2']);
  });

  it('qadoqlanmagan va chiqib ketgan buyum javonda sanalmaydi', () => {
    // `packaging` — buyum hali qadoqlovchining QO'LIDA; terminal buyum
    // esa umuman oqimda yo'q.
    const state = resolveOrderPhysicalState({
      status: 'packaging',
      items: [
        { itemStatus: 'packaging', rackNumber: 'A1' },
        { itemStatus: 'cancelled', rackNumber: 'A2' },
        { itemStatus: 'lost', rackNumber: 'A3' },
      ],
    });
    expect(state).toBeNull();
  });

  it('sex ishi davom etayotganda javob buyurtma darajasida YO‘Q', () => {
    // Joy o'sha bosqichda BUYUM darajasida bo'ladi va jadvalda
    // ko'rsatiladi — buyurtma bo'yicha bitta javob berib bo'lmaydi.
    expect(
      resolveOrderPhysicalState({
        status: 'washing',
        items: [{ itemStatus: 'washing', rackNumber: null }],
      }),
    ).toBeNull();
  });

  it('yopilgan buyurtma va joyida yuvish — qator chizilmaydi', () => {
    expect(
      resolveOrderPhysicalState({ ...packagedOrder, status: 'completed' }),
    ).toBeNull();
    expect(
      resolveOrderPhysicalState({ ...packagedOrder, status: 'cancelled' }),
    ).toBeNull();
    expect(
      resolveOrderPhysicalState({
        ...packagedOrder,
        deliveredAt: '2026-09-09T10:00:00.000Z',
      }),
    ).toBeNull();
    expect(
      resolveOrderPhysicalState({
        ...packagedOrder,
        storedAt: '2026-09-01T10:00:00.000Z',
        fulfillmentMode: 'on_site',
      }),
    ).toBeNull();
  });

  it('«omborda + reja bor» va «omborda + reja yo‘q» boshqacha o‘qiladi', () => {
    const planned = resolveOrderPhysicalState({
      ...packagedOrder,
      storedAt: '2026-09-01T10:00:00.000Z',
      deliveryScheduledAt: '2026-09-10T10:00:00.000Z',
    })!;
    const idle = resolveOrderPhysicalState({
      ...packagedOrder,
      status: 'in_storage',
      storedAt: '2026-09-01T10:00:00.000Z',
    })!;

    expect(physicalStateHintKey(planned)).toBe(
      'orderDetail.physicalState.deliveryPlanned',
    );
    expect(physicalStateHintKey(idle)).toBe(
      'orderDetail.physicalState.deliveryNotPlanned',
    );
  });

  it('javondagi buyumda izoh faqat reja bo‘lganda chiqadi', () => {
    const planned = resolveOrderPhysicalState({
      ...packagedOrder,
      deliveryScheduledAt: '2026-09-10T10:00:00.000Z',
    })!;
    expect(physicalStateHintKey(planned)).toBe(
      'orderDetail.physicalState.awaitingDispatch',
    );
    expect(physicalStateHintKey(resolveOrderPhysicalState(packagedOrder)!)).toBe(
      null,
    );
  });

  it('buyum joylari OMBOR qoidasini o‘zi yozmaydi', () => {
    // `collectItemPhysicalLocations` ham `isOrderInWarehouse` ga
    // tayanadi: ikki nusxa qoida bo'lsa joy maydoni o'chirilgan
    // korxonada javon yana «joriy» bo'lib qolardi.
    const entries = collectItemPhysicalLocations(
      { rackNumber: 'A1' },
      { itemStatus: 'ready_for_delivery', orderStoredAt: '2026-09-01T10:00:00.000Z' },
    );
    expect(entries.map((e) => e.code)).toEqual(['packaging_rack']);
    expect(entries.filter((e) => e.current)).toEqual([]);

    const source = read(
      'frontend/src/modules/orders/utils/physical-locations.ts',
    );
    expect(source).toContain('isOrderInWarehouse(');
  });
});

describe('jismoniy holat ekranda ko‘rinadi', () => {
  it('buyurtma tafsiloti (web) qatorni chizadi', () => {
    const detail = read('frontend/src/pages/OrderDetailPage.tsx');
    expect(detail).toContain('<OrderPhysicalStateLine');
    // Ombor bloki holat bo'yicha emas, JISMONIY holat bo'yicha chiqadi.
    expect(detail).toContain('isOrderInWarehouse(order)');
    expect(detail).toContain(
      'orderDetail.physicalLocationLabels.warehouse_location',
    );
  });

  it('buyurtma tafsiloti (mobil) ham shu manbani ishlatadi', () => {
    const detail = read('mobile/app/orders/[id].tsx');
    expect(detail).toContain('resolveOrderPhysicalState(order)');
    expect(detail).toContain('isOrderInWarehouse(order)');
  });

  it('o‘lik ombor komponenti qaytib kelmaydi', () => {
    /*
      Xatoning ILDIZI shu edi: ombor qatori uchun komponent ham, yordamchi
      ham yozilgan, lekin HECH QAYERDA chaqirilmagan. Qayta paydo bo'lsa —
      joy yana ko'rinmay qoladi.
    */
    const list = read('frontend/src/components/orders/PhysicalLocationList.tsx');
    expect(list).not.toContain('OrderPhysicalLocationList');
    const utils = read('frontend/src/modules/orders/utils/physical-locations.ts');
    expect(utils).not.toContain('export function collectOrderPhysicalLocations');
  });

  it('matnlar to‘rtala tilda bor', () => {
    const keys = [
      'warehouse',
      'packaging_rack',
      'released',
      'noLocation',
      'deliveryPlanned',
      'deliveryNotPlanned',
      'awaitingDispatch',
      'releasedHint',
    ] as const;
    const missing: string[] = [];
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      const block = bundle.orderDetail.physicalState as unknown as Record<
        string,
        string
      >;
      for (const key of keys) {
        if (!block?.[key]?.trim()) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('matn BUYURTMA nomidan gapiradi, buyum nomidan emas', () => {
    /*
      Sahifa BUYURTMA haqida: buyum darajasidagi joylar buyum jadvalida
      chiqadi. Ilgari qator «Buyum hozir — Omborda: A» deb yozilar va
      foydalanuvchi buni to'g'ridan-to'g'ri xato deb ko'rsatgan edi —
      bitta buyurtmada bir necha buyum bor, qator esa ularning
      hammasi haqida.
    */
    const itemWords: Record<string, string[]> = {
      'uz-Latn': ['buyum'],
      'uz-Cyrl': ['буюм'],
      ru: ['предмет'],
      en: ['item'],
    };
    for (const [locale, bundle] of Object.entries(LOCALES)) {
      const block = bundle.orderDetail.physicalState as unknown as Record<
        string,
        string
      >;
      for (const [key, text] of Object.entries(block)) {
        for (const word of itemWords[locale]) {
          expect(
            text.toLowerCase().includes(word),
            `${locale} · ${key} matnida buyum haqida gapiriladi: ${word}`,
          ).toBe(false);
        }
      }
    }
  });

  it('o‘chirilgan `label` kaliti hech qayerda ishlatilmaydi', () => {
    // `t()` da zaxira yo'q — kalitning o'zi ekranga chiqadi.
    const line = read(
      'frontend/src/components/orders/OrderPhysicalStateLine.tsx',
    );
    expect(line).not.toContain('physicalState.label');
    expect(read('mobile/app/orders/[id].tsx')).not.toContain(
      'physicalState.label',
    );
  });

  it('izoh matnida ROL nomlanmaydi', () => {
    /*
      Sexdan kim berishi `WAREHOUSE_DISPATCH` sozlamasidan keladi —
      «qadoqlovchi beradi» degan matn korxonaning yarmida yolg'on.
    */
    const block = uzLatn.orderDetail.physicalState as unknown as Record<
      string,
      string
    >;
    const roleWords = ['qadoqlovchi', 'yuvuvchi', 'haydovchi', 'operator'];
    for (const [key, text] of Object.entries(block)) {
      for (const word of roleWords) {
        expect(
          text.toLowerCase().includes(word),
          `${key} matnida rol nomi bor: ${word}`,
        ).toBe(false);
      }
    }
  });
});
