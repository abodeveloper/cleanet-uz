/** O'lchamga kerakli maydonlar — yorliq ham, skaner kartasi ham shu shaklni beradi. */
export interface ItemMeasureFields {
  unitType: 'sq_meter' | 'piece' | 'kg' | null;
  quantity: number;
  area: string | null;
  width: string | null;
  length: string | null;
}

type MeasureText = (key: string, params?: Record<string, string | number>) => string;

/**
 * O'lcham: gilam — «2 × 3 = 6 m²», ko'rpa — dona, parda — kg. Yorliq va
 * qabuldagi skaner kartasi BIR XIL yozsin: odam qog'ozdagini ekrandagi bilan
 * solishtiradi.
 */
export function itemMeasure(item: ItemMeasureFields, t: MeasureText): string | null {
  if (item.unitType === 'piece') return t('itemLabels.pieces', { n: item.quantity });
  if (item.unitType === 'kg') return item.area ? `${Number(item.area)} kg` : null;
  if (item.width && item.length) {
    // Maydon ham: narx m² bo'yicha, odam ko'paytirib o'tirmasin.
    // «2 × 3 = 6 m²»: birlik natijada bir marta — «2x3 m = 6 m²» ortiqcha edi.
    const size = `${Number(item.width)} × ${Number(item.length)}`;
    return item.area ? `${size} = ${Number(item.area)} m²` : `${size} m`;
  }
  return item.area ? `${Number(item.area)} m²` : null;
}
