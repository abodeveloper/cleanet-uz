import { OG_SIZE, ogImage } from '@/components/OgImage';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Cleanet';

export default function Image() {
  return ogImage('oz');
}
