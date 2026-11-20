import { ImageResponse } from 'next/og';
import { getHome } from '@/content/home';
import type { HomeLocale } from '@/lib/site';
import { MARK_PATH } from './Logo';

export const OG_SIZE = { width: 1200, height: 630 };

/** Telegram, Facebook va qidiruvda ulashilganda chiqadigan rasm (har til o'z matni bilan). */
export function ogImage(locale: HomeLocale) {
  const d = getHome(locale);
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: 'radial-gradient(120% 120% at 85% 0%, #0a5a5f 0%, #002a30 55%)',
          color: '#e9fbf3',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 40, fontWeight: 800 }}>
          <svg viewBox="3 1.4 18 22" width="44" height="54">
            <path fill="#14d34b" fillRule="evenodd" d={MARK_PATH} />
          </svg>
          Cleanet
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, maxWidth: 900 }}>{d.meta.ogTitle}</div>
          <div style={{ fontSize: 30, color: '#9cc7bf', maxWidth: 900 }}>{d.footer.tagline}</div>
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          {d.ai.blocks.map((s) => (
            <div
              key={s.id}
              style={{ display: 'flex', fontSize: 22, padding: '10px 18px', borderRadius: 999, background: 'rgba(20,211,75,0.14)', color: '#8ff0ad' }}
            >
              {s.tag}
            </div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
