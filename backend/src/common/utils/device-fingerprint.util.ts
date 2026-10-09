/**
 * User-Agent dan qurilma «barmoq izi» (brauzer + OS).
 * Brauzer minor versiyasi o‘zgarsa ham bir xil qurilma deb hisoblanadi.
 */
export function deviceFingerprint(userAgent: string | null | undefined): string {
  if (!userAgent?.trim()) return 'unknown';

  const ua = userAgent;
  const browser = /Edg\/[\d.]+/.test(ua)
    ? 'edge'
    : /Chrome\/[\d.]+/.test(ua) && !/Edg\//.test(ua)
      ? 'chrome'
      : /Firefox\/[\d.]+/.test(ua)
        ? 'firefox'
        : /Safari\/[\d.]+/.test(ua) && !/Chrome\//.test(ua)
          ? 'safari'
          : 'other';

  const os = /iPhone|iPad/.test(ua)
    ? 'ios'
    : /Android/.test(ua)
      ? 'android'
      : /Mac OS X/.test(ua)
        ? 'macos'
        : /Windows/.test(ua)
          ? 'windows'
          : /Linux/.test(ua)
            ? 'linux'
            : 'other';

  const form = /iPhone|iPad|Android|Mobile/.test(ua) ? 'mobile' : 'desktop';
  return `${form}:${os}:${browser}`;
}

export type ClientPlatform = 'web' | 'ios' | 'android';

/**
 * Mijoz platformasini o'zi aytmasa (eski mobil ilova) — User-Agent dan.
 * React Native so'rovlari brauzer UA'sini yubormaydi: Android'da
 * «okhttp/…», iOS'da «<ilova>/… CFNetwork/… Darwin/…». Telefondagi
 * BRAUZER esa «Mozilla/…» bilan boshlanadi — u web.
 */
export function inferClientPlatform(
  userAgent: string | null | undefined,
): ClientPlatform {
  const ua = userAgent ?? '';
  if (/okhttp/i.test(ua)) return 'android';
  if (/CFNetwork|Darwin/.test(ua) && !/Mozilla/.test(ua)) return 'ios';
  return 'web';
}
