import { getDict } from '@/content';
import type { Locale } from '@/lib/site';
import { DemoForm } from './DemoForm';
import { Footer } from './Footer';
import { Header } from './Header';
import { FeatureStory } from './v2/FeatureStory';
import { HeroV2 } from './v2/HeroV2';
import { SmoothScroll } from './v2/SmoothScroll';
import { JsonLd } from './JsonLd';
import { Motion } from './Motion';
import { Modules, Pain, PricingFaq } from './Sections';

export function HomePage({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
  const f = dict.final;
  return (
    <>
      <JsonLd dict={dict} locale={locale} />
      <Header dict={dict} locale={locale} />
      <main id="main">
        <HeroV2 dict={dict} locale={locale} />
        {dict.stories.map((st) => (
          <FeatureStory story={st} locale={locale} key={st.id} />
        ))}
        <Pain dict={dict} />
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
      <SmoothScroll />
    </>
  );
}
