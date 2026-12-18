/**
 * `index.html` dagi ochilish ekranini yopadi (logo, rahbar 2026-12-18).
 * Ilova birinchi marta chizilgach chaqiriladi. Ataylab kutish YO'Q: logo
 * ko'rinsin deb sahifani ushlab turish har yangilashda vaqt olardi.
 */
export function hideSplash() {
  const splash = document.getElementById('splash');
  if (!splash || splash.classList.contains('splash-done')) return;
  // Bir kadr kutiladi — ostida tayyor sahifa chizilib ulgursin.
  requestAnimationFrame(() => {
    splash.classList.add('splash-done');
    // `transitionend` fon varag'ida kelmasligi mumkin, shuning uchun taymer.
    window.setTimeout(() => splash.remove(), 350);
  });
}
