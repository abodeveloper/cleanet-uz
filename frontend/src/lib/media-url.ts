/** Backend static fayllar uchun to'liq URL */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  // `//sayt.uz` va `/\sayt.uz` — brauzer uchun begona sayt, o'zimizdagi rasm emas.
  if (/^[/\\]{2}/.test(path)) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  const apiBase = import.meta.env.VITE_API_URL ?? '/api';
  const origin = apiBase.replace(/\/api\/?$/, '');
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}
