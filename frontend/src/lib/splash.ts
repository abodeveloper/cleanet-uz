/**
 * `index.html` dagi ochilish ekranini yopadi (logo, rahbar 2026-12-18).
 * BIRINCHI SAHIFA chizilgach yopiladi: sahifalar alohida bo'lak bo'lgani uchun
 * `App` chizilganda sahifa hali yo'lda bo'lishi mumkin — o'shanda `holdSplash`
 * ushlab turadi. Bundan ortiq kutish ataylab YO'Q: logo ko'rinsin deb sahifani
 * ushlab turish har yangilashda vaqt olardi.
 */
let waiting = 0;
let appReady = false;

function closeWhenReady() {
  if (!appReady || waiting > 0) return;
  const splash = document.getElementById('splash');
  if (!splash || splash.classList.contains('splash-done')) return;
  // Bir kadr kutiladi — ostida tayyor sahifa chizilib ulgursin.
  requestAnimationFrame(() => {
    // Shu orada ichki sahifa (menyu ichidagi) kutila boshlagan bo'lishi mumkin.
    if (waiting > 0) return;
    splash.classList.add('splash-done');
    // `transitionend` fon varag'ida kelmasligi mumkin, shuning uchun taymer.
    window.setTimeout(() => splash.remove(), 350);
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
