/**
 * To'lov jadvali sarlavhasi: «Har hafta | dushanba» → ikki qism.
 *
 * Tarjimada qismlar «|» bilan ajratilgan (bitta kalitdan ham qisqa, ham
 * to'liq matn chiqsin uchun), lekin EKRANDA «|» ko'rsatilmaydi: u tor
 * joyda yangi qator boshida qolib ketardi («| Har oyning 5-sanasi») va
 * texnik belgidek ko'rinardi. Web va mobil shu funksiyani ishlatadi.
 */
export function scheduleHeadlineParts(text: string): {
  head: string;
  rest: string;
} {
  const [head = '', ...tail] = text
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);
  return { head, rest: tail.join(' · ') };
}
