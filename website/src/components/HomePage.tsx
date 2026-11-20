import { getDict } from '@/content';
import type { Locale } from '@/lib/site';
import { DemoForm } from './DemoForm';
import { Footer } from './Footer';
import { Header } from './Header';
import { Hero } from './Hero';
import { Journey } from './Journey';
import { JsonLd } from './JsonLd';
import { Motion } from './Motion';
import { Modules, Owner, Pain, PricingFaq } from './Sections';

export function HomePage({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
  const f = dict.final;
  return (
    <>
      <JsonLd dict={dict} locale={locale} />
      <Header dict={dict} locale={locale} />
      <main id="main">
        <Hero dict={dict} />
        <Pain dict={dict} />
        <Journey dict={dict} />
        <Owner dict={dict} />
        <Modules dict={dict} />
        <PricingFaq dict={dict} />
        <section className="final" id="demo">
          <div className="glow" />
          <div className="in">
            <div>
              <div className="eyebrow">{f.eyebrow}</div>
              <h2 style={{ marginTop: 14 }}>{f.title}</h2>
              <p>{f.text}</p>
            </div>
            <DemoForm dict={dict} locale={locale} />
          </div>
        </section>
      </main>
      <Footer dict={dict} locale={locale} />
      <Motion />
    </>
  );
}
