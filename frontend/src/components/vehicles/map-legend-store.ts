const STORE_KEY = "cleanet-map-legend";

/** «Belgilar» paneli ochiqmi — shu brauzerda eslab qolinadi (standart: ochiq). */
export function readLegendOpen(): boolean {
  try {
    return localStorage.getItem(STORE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveLegendOpen(open: boolean) {
  try {
    localStorage.setItem(STORE_KEY, open ? "1" : "0");
  } catch {
    // Saqlab bo'lmasa ham panel ishlayveradi.
  }
}
