/**
 * Skaner ovozi: sex shovqinli va odam ekranga qaramasligi mumkin — natija
 * QULOQ bilan ham bilinsin. «O'qildi» — qisqa baland, «diqqat» — past ikki
 * marta (ombor skanerlaridagi odatiy farq). Ovoz o'chiq/qo'llanmasa — jim.
 */
let ctx: AudioContext | null = null;

function tone(freq: number, startMs: number, durationMs: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  const at = ctx.currentTime + startMs / 1000;
  gain.gain.setValueAtTime(0.06, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + durationMs / 1000);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + durationMs / 1000);
}

export function scanSound(kind: 'ok' | 'warn') {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
    if (kind === 'ok') {
      tone(1760, 0, 90);
      navigator.vibrate?.(60);
    } else {
      tone(220, 0, 160);
      tone(220, 220, 160);
      navigator.vibrate?.([80, 80, 80]);
    }
  } catch {
    // Ovoz — qo'shimcha signal, ish unga bog'liq emas.
  }
}
