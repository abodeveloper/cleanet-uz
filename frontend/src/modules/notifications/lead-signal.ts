import { leadRequestId } from './lead-signal-rules';

/**
 * Yangi mijoz yoki javob muddati signali — QULOQ bilan ham (egasi, 2026-12-26):
 * operator boshqa oynada ishlaydi, besh soniyalik xabar esa ko'rinmay o'tib
 * ketardi. Har kim o'z qurilmasida o'chiradi (qo'ng'iroqcha panelidagi tugma).
 */
const OFF_KEY = 'cleanet-lead-sound-off';

export function leadSoundOn(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) !== '1';
  } catch {
    return true;
  }
}

export function setLeadSound(on: boolean): void {
  try {
    if (on) localStorage.removeItem(OFF_KEY);
    else localStorage.setItem(OFF_KEY, '1');
  } catch {
    // Xotira yopiq (maxfiy oyna) — sozlama shu ochilishgacha.
  }
}

let ctx: AudioContext | null = null;

function tone(freq: number, startMs: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const at = ctx.currentTime + startMs / 1000;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.4);
}

/** Ikki yumshoq ton. Sahifa hali bosilmagan bo'lsa brauzer ovozga ruxsat bermaydi — jim. */
export function playLeadSound(): void {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
    tone(784, 0);
    tone(1047, 160);
  } catch {
    // Ovoz — qo'shimcha signal, ish unga bog'liq emas.
  }
}

/** Bir nechta oyna ochiq bo'lsa bittasi chaladi. */
export function ringOnce(id: string): void {
  if (!leadSoundOn()) return;
  if (!navigator.locks) return playLeadSound();
  void navigator.locks.request(`cleanet-lead-sound:${id}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    playLeadSound();
    await new Promise((done) => setTimeout(done, 3000));
  });
}

/** Xodim aynan shu suhbatni ochib o'tiribdi — ovoz va oynacha ortiqcha. */
export function lookingAt(url: unknown): boolean {
  const id = leadRequestId(url);
  return (
    !!id &&
    document.visibilityState === 'visible' &&
    window.location.pathname === '/order-requests' &&
    new URLSearchParams(window.location.search).get('id') === id
  );
}
