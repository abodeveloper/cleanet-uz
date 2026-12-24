import { useEffect, useRef } from 'react';
import { AiCore } from '@/components/common/AiCore';
import { cn } from '@/lib/utils';
import { talkLevels, useAssistantTalkStore } from '@/stores/assistant-talk-store';

const RAYS = 60;
const RINGS = 4;
/** Shar SVG maydonining shu qismi (qolgani — halqa va nurlar uchun). */
const CORE = 0.5;
const C = 150;
const R = C * CORE;

/** Har nurning o'z uzunligi — hammasi birdek ko'tarilsa tishli g'ildirak bo'lardi. */
const shape = (k: number, t: number) =>
  0.35 + 0.65 * Math.abs(Math.sin(k * 0.9 + t) * Math.cos(k * 0.31 - t * 0.6));

type Props = {
  size: number;
  /** Suhbat boshlanmagan — tinch halqalar. */
  idle?: boolean;
  className?: string;
};

/**
 * Suhbat shari: odam gapirsa atrofida halqalar tarqaladi, Cleanet gapirsa
 * nurlar cho'ziladi. Harakat HAQIQIY ovoz balandligidan — odam eshitilayotganini
 * shundan biladi. Kadrlar React'siz chiziladi.
 */
export function TalkSphere({ size, idle = false, className }: Props) {
  const rings = useRef<SVGGElement>(null);
  const rays = useRef<SVGGElement>(null);
  const status = useAssistantTalkStore((s) => s.status);
  const phase = useAssistantTalkStore((s) => s.phase);
  const active = !idle && status === 'on';
  const speaking = active && phase === 'speaking';
  const listening = active && phase === 'listening';
  const calm = !speaking && !listening;

  useEffect(() => {
    if (calm) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let level = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 33) return;
      last = now;
      const { mic, voice } = talkLevels();
      const target = speaking ? voice : mic;
      // Tez ko'tarilib, sekin tushadi — aks holda bo'g'inlar orasida miltillaydi.
      level += (target - level) * (target > level ? 0.5 : 0.14);
      const t = still ? 0 : now / 900;
      if (speaking) {
        Array.from(rays.current?.children ?? []).forEach((el, k) => {
          const a = (k / RAYS) * Math.PI * 2;
          const to = R + 14 + (6 + 46 * level) * shape(k, t);
          el.setAttribute('x2', String(C + Math.cos(a) * to));
          el.setAttribute('y2', String(C + Math.sin(a) * to));
        });
      } else {
        Array.from(rings.current?.children ?? []).forEach((el, k) => {
          const gap = 8 + 10 * level;
          el.setAttribute('r', String(R + 10 + k * gap));
          el.setAttribute(
            'stroke-opacity',
            String((0.3 + 0.6 * level) * (1 - k / RINGS)),
          );
        });
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [calm, speaking]);

  const core = size * CORE;
  return (
    <div
      aria-hidden
      className={cn('relative shrink-0 text-[#12a845] dark:text-[#4ade80]', className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 300 300" className="absolute inset-0 size-full" fill="none" stroke="currentColor">
        {calm && (
          <>
            <circle cx={C} cy={C} r={R + 16} strokeOpacity=".4" strokeWidth="1.5" />
            <circle
              cx={C}
              cy={C}
              r={R + 38}
              strokeOpacity=".55"
              strokeWidth="2.5"
              strokeDasharray="1 10"
              strokeLinecap="round"
              className={cn(
                'origin-center',
                active && phase === 'thinking' && 'motion-safe:animate-[spin_6s_linear_infinite]',
              )}
            />
          </>
        )}
        {listening && (
          <g ref={rings} strokeWidth="2.5">
            {Array.from({ length: RINGS }, (_, k) => (
              <circle key={k} cx={C} cy={C} r={R + 10 + k * 8} strokeOpacity={0.3 * (1 - k / RINGS)} />
            ))}
          </g>
        )}
        {speaking && (
          <g ref={rays} strokeWidth="3.5" strokeLinecap="round" strokeOpacity=".75">
            {Array.from({ length: RAYS }, (_, k) => {
              const a = (k / RAYS) * Math.PI * 2;
              const at = (r: number) => [C + Math.cos(a) * r, C + Math.sin(a) * r];
              const [x1, y1] = at(R + 13);
              const [x2, y2] = at(R + 17);
              return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} />;
            })}
          </g>
        )}
      </svg>
      <div
        className="absolute"
        style={{ width: core, height: core, left: (size - core) / 2, top: (size - core) / 2 }}
      >
        <AiCore size={core} />
      </div>
    </div>
  );
}
