import L from 'leaflet';

/**
 * Xaritalardagi umumiy belgilar. Korxona (sex) belgisi mijozlar va
 * haydovchilar xaritasida BIR XIL — ikki xil chizilsa odam ularni boshqa
 * narsa deb o'qirdi.
 */

/** Korxona belgisi — uycha, odam/mijoz nuqtalaridan shakli bilan ajralib turadi. */
const WORKSHOP_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>';

export function workshopIcon() {
  return L.divIcon({
    className: '',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<span class="flex size-[34px] items-center justify-center rounded-xl border-2 border-white bg-rose-600 text-white shadow-lg">${WORKSHOP_SVG}</span>`,
  });
}

/** HTML ichiga xavfsiz matn (ism belgiga tushadi). */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
}
