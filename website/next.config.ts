import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Docker'da kichik konteyner: faqat kerakli fayllar (`.next/standalone`).
  output: 'standalone',
  poweredByHeader: false,
  images: { formats: ['image/avif', 'image/webp'], qualities: [75, 88] },
  // Repo ildizida boshqa lock fayllar bor — kuzatuv shu papkadan.
  outputFileTracingRoot: path.join(__dirname),
  turbopack: { root: path.join(__dirname) },
  experimental: {
    // Ikki ildiz layout (uz va ru) bor — mos kelmagan manzil uchun umumiy 404.
    globalNotFound: true,
  },
  // Eski modul sahifalari yangi yo'nalish sahifalariga (qidiruvdagi havolalar ishlasin).
  async redirects() {
    const old: Record<string, string> = {
      buyurtmalar: 'sex',
      'qr-yorliq': 'sex',
      'gps-mashinalar': 'mashinalar',
      'kassa-moliya': 'moliya',
      'ish-haqi': 'jamoa',
      davomat: 'jamoa',
    };
    return Object.entries(old).flatMap(([from, to]) => [
      { source: `/imkoniyatlar/${from}`, destination: `/imkoniyatlar/${to}`, permanent: true },
      { source: `/ru/imkoniyatlar/${from}`, destination: `/ru/imkoniyatlar/${to}`, permanent: true },
    ]);
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
    ];
  },
};

export default nextConfig;
