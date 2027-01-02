/**
 * Onlayn to'lov tizimining nomi. Lug'atdagi matnlar «Click» bilan yozilgan
 * (mobil ham o'sha lug'atni o'qiydi), Rahmat'da esa shu so'z almashtiriladi.
 * Rad etilgan: lug'atga `{{payName}}` qo'yish — mobil ilovada o'sha belgining
 * o'zi chiqib qolardi; har matnning ikkinchi nusxasi — 4 tilda ~45 kalit.
 */
export function withPayName(text: string, provider: unknown): string {
  return provider === 'rahmat' ? text.replaceAll('Click', 'Rahmat') : text;
}
