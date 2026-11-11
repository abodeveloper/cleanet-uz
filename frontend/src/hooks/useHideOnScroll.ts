import { useEffect, useState } from 'react';

/**
 * Pastga aylantirganda `true` (yashirish), yuqoriga yoki sahifa tepasida —
 * `false`. Telefonda suzuvchi tugma (AI) kartalar va ulardagi tugmalarni
 * yopib qo'ymasin: odam o'qiyotganda chetga chiqadi, qaytganda ko'rinadi.
 * `enabled` o'chiq bo'lsa doim `false`.
 *
 * Har piksel emas, bir yo'nalishdagi YIG'INDI masofa (`threshold`) hal
 * qiladi: ilgari 8 px dan oshgan har silkinish holatni almashtirardi —
 * iOS'dagi «rezina» qaytishi, adres qatorining yig'ilishi va barmoqning
 * kichik tebranishi tugmani yo'qolib-chiqib turadigan qilardi
 * (foydalanuvchi «g'alati yo'qolyapti» degan). Sahifa chegarasidan
 * tashqaridagi qiymat (rezina) hisobga olinmaydi.
 */
export function useHideOnScroll(enabled: boolean, threshold = 40): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const clampY = () => {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.min(Math.max(window.scrollY, 0), max);
    };
    let last = clampY();
    // Joriy yo'nalishda yig'ilgan masofa (+ pastga, − yuqoriga).
    let travel = 0;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const y = clampY();
        const delta = y - last;
        last = y;
        if (delta === 0) return;
        if (y < 80) {
          travel = 0;
          setHidden(false);
          return;
        }
        // Yo'nalish almashsa sanoq qaytadan boshlanadi.
        travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
        if (travel > threshold) setHidden(true);
        else if (travel < -threshold) setHidden(false);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      setHidden(false);
    };
  }, [enabled, threshold]);

  return enabled && hidden;
}
