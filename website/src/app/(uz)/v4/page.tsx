import type { Metadata } from 'next';
import { V4Slice } from '@/components/v4/Slice';

/** Yangi dizayn bo'lagi — faqat ko'rib chiqish uchun, qidiruvga kirmaydi. */
export const metadata: Metadata = { title: 'Cleanet — yangi dizayn (sinov)', robots: { index: false, follow: false } };

export default function Page() {
  return <V4Slice locale="uz" />;
}
