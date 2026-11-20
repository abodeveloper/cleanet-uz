import type { Metadata } from 'next';
import { ModulesIndex } from '@/components/v2/ModulesIndex';
import { SITE_URL, languageAlternates, localePath } from '@/lib/site';

const TITLE = { uz: "Cleanet imkoniyatlari — gilam yuvish sexi uchun barcha modullar", ru: 'Возможности Cleanet — все модули для химчистки ковров' }.ru;
const DESC = {
  uz: "Buyurtmalar, murojaatlar va AI sotuvchi, logistika, GPS, QR yorliq, kassa, ish haqi, davomat, tahlil, AI yordamchi, mijozlar va huquqlar.",
  ru: 'Заказы, заявки и AI-продавец, логистика, GPS, QR-бирки, касса, зарплата, посещаемость, аналитика, AI-помощник, клиенты и права.',
}.ru;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESC,
  alternates: { canonical: `${SITE_URL}${localePath('ru', '/imkoniyatlar')}`, languages: languageAlternates('/imkoniyatlar') },
  openGraph: { title: TITLE, description: DESC, url: `${SITE_URL}${localePath('ru', '/imkoniyatlar')}`, siteName: 'Cleanet' },
};

export default function Page() {
  return <ModulesIndex locale="ru" />;
}
