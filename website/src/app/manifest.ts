import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Cleanet',
    short_name: 'Cleanet',
    description: 'Gilam yuvish biznesini boshqarish',
    start_url: '/',
    display: 'browser',
    background_color: '#002a30',
    theme_color: '#002a30',
    icons: [
      { src: '/icon.svg', type: 'image/svg+xml', sizes: 'any' },
      { src: '/apple-icon.png', type: 'image/png', sizes: '512x512' },
    ],
  };
}
