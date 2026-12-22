/**
 * `index.html` dagi ochilish ekrani (logo, rahbar 2026-12-18).
 * BIRINCHI SAHIFA chizilgach yopiladi: sahifalar alohida bo'lak bo'lgani uchun
 * `App` chizilganda sahifa hali yo'lda bo'lishi mumkin — o'shanda `holdSplash`
 * ushlab turadi. Bundan ortiq kutish ataylab YO'Q: logo ko'rinsin deb sahifani
 * ushlab turish har yangilashda vaqt olardi.
 *
 * Butun ekranli sahifa (kirish, menyu qobig'i) keyinroq yuklansa — masalan
 * hisobdan chiqqanda — `openSplash` AYNAN shu elementni qaytaradi (rahbar,
 * 2026-12-22): logoning ikkinchi nusxasi yo'q, joyi ham bir xil.
 */
let waiting = 0;
let appReady = false;
let splash: HTMLElement | null = null;
let removal: number | undefined;

function closeWhenReady() {
  if (!appReady || waiting > 0) return;
  splash ??= document.getElementById('splash');
  if (!splash?.isConnected || splash.classList.contains('splash-done')) return;
  const el = splash;
  // Bir kadr kutiladi — ostida tayyor sahifa chizilib ulgursin.
  requestAnimationFrame(() => {
    // Shu orada ichki sahifa (menyu ichidagi) kutila boshlagan bo'lishi mumkin.
    if (waiting > 0) return;
    el.classList.add('splash-done');
    // `transitionend` fon varag'ida kelmasligi mumkin, shuning uchun taymer.
    window.clearTimeout(removal);
    removal = window.setTimeout(() => el.remove(), 350);
  });
}

/** Ilova birinchi marta chizildi. */
export function hideSplash() {
  appReady = true;
  closeWhenReady();
}

/** Sahifa bo'lagi yuklanyapti — ekran turaversin. Qaytgan funksiya qo'yib yuboradi. */
export function holdSplash(): () => void {
  waiting += 1;
  return () => {
    waiting -= 1;
    closeWhenReady();
  };
}

/** `holdSplash` kabi, lekin yopilgan ekranni qayta ochadi. */
export function openSplash(): () => void {
  splash ??= document.getElementById('splash');
  if (splash) {
    window.clearTimeout(removal);
    splash.classList.remove('splash-done');
    if (!splash.isConnected) document.body.prepend(splash);
  }
  return holdSplash();
}
