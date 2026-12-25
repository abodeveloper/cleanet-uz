import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PackageOpen, Repeat, Star, TrendingDown, Wallet, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { StaffSnow } from '@/components/snow/StaffSnow';
import { AiCore } from '@/components/common/AiCore';
import { CarpetArt, ChatArt, FaceArt, MapArt } from './showcase-art';

/** Sahnadan xulosa kartasigacha bo'lgan masofa: AI chizig'i shu yerdan tushadi. */
const GAP = 34;
/** To'liq (olti signal) ko'rinish uchun eng kichik joy; kichigida to'rttasi qoladi. */
const FULL = { width: 560, height: 330 };

/** Asosiy xulosa tagidagi qisqa tahlillar (rahbar, 2026-12-22: «bir nechta tahlil chiqsin»). */
const FINDINGS: { name: string; icon: LucideIcon }[] = [
  { name: 'sales', icon: TrendingDown },
  { name: 'rewash', icon: Repeat },
  { name: 'packing', icon: PackageOpen },
];

type Size = { width: number; height: number };
type Flow = { path: string; alert?: boolean; dots: number[] };

/**
 * Kirish formasi yonidagi panel, faqat keng ekranda: korxonaning har joyidan
 * signal AI ga oqadi, AI tsexda topgan muammolarini aytadi. Bu CHIZMA — ism va
 * raqamlar namuna, so'rov yo'q, ekran o'qigichdan
 * yashirin. Mazmun va rad etilgan variantlar: `docs/agents/ui/login.md`.
 */
export function LoginShowcase() {
  const { t } = useTranslation();
  const brand = t('common.brand.name');
  const [before, after] = t('login.showcase.title').split(brand);

  return (
    <section className="login-showcase relative isolate m-3 ml-0 hidden flex-col justify-center overflow-hidden rounded-xl px-6 py-5 lg:flex">
      <StaffSnow place="page" />
      <div className="mx-auto flex max-h-[760px] w-full max-w-[740px] flex-1 flex-col">
        <h2 className="max-w-[17em] text-[27px] leading-[1.18] font-semibold tracking-tight text-balance xl:text-[34px]">
          {before}
          <span className="text-primary">{brand}</span>
          {after}
        </h2>
        <div aria-hidden className="mt-5 flex min-h-0 flex-1 flex-col">
          <Stage />
          <div
            className="login-result relative mx-auto w-full max-w-[540px] rounded-2xl bg-card shadow-[var(--shadow-float)]"
            style={{ marginTop: GAP }}
          >
            <div className="px-5 py-3">
              <p className="text-lg leading-snug font-semibold tracking-tight">
                {t('login.showcase.result.title')}
              </p>
              <p className="mt-0.5 text-sm leading-snug text-pretty text-muted-foreground">
                {t('login.showcase.result.text')}
              </p>
            </div>
            <ul className="divide-y border-t px-5">
              {FINDINGS.map(({ name, icon: Icon }) => (
                <li key={name} className="flex items-center gap-2.5 py-1.75 text-[13px] leading-snug">
                  <Icon className="size-4 shrink-0 text-amber-600 dark:text-amber-300" />
                  <span className="font-semibold">{t(`login.showcase.${name}.title`)}</span>
                  <span className="ml-auto text-right text-muted-foreground">
                    {t(`login.showcase.${name}.text`)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/** O'rtada AI, ikki yonida signallar. Chiziqlar joyga qarab hisoblanadi. */
function Stage() {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // Telefonda panel yashirin, eni 0: chizilmaydi (manfiy o'lcham xato berardi).
      setSize(width > 0 ? { width, height } : null);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const full = !!size && size.width >= FULL.width && size.height >= FULL.height;
  const tile = !size || size.width < 580 ? 164 : 180;
  const scene = size && sceneOf(size, tile, full);

  return (
    <div ref={ref} className="relative min-h-[244px] flex-1">
      {scene && (
        <>
          <Lines {...size} {...scene} />
          <div className="absolute inset-y-0 left-0 flex flex-col justify-between" style={{ width: tile }}>
            <Tile className="flex gap-2 px-2.5 py-2.5">
              <ChatArt className="size-8 shrink-0" />
              <Words name="chat" />
            </Tile>
            <Tile>
              <MapArt />
              <Words name="driver" className="px-2.5 pt-1.5 pb-2" />
            </Tile>
            {full && (
              <Tile className="flex items-center gap-2 px-2.5 py-2">
                <FaceArt className="size-9 shrink-0" />
                <Words name="staff" />
              </Tile>
            )}
          </div>
          <div className="absolute inset-y-0 right-0 flex flex-col justify-between" style={{ width: tile }}>
            <Tile className="flex gap-2 px-2.5 py-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                <Wallet className="size-4.5" />
              </span>
              <Words name="cash" />
            </Tile>
            {full && (
              <Tile className="px-2.5 py-2">
                <Words name="rating">
                  <span className="my-0.5 flex gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="size-4 fill-current" />
                    ))}
                  </span>
                </Words>
              </Tile>
            )}
            <Tile className="ring-2 ring-amber-400 dark:ring-amber-400/80">
              <CarpetArt />
              <Words
                name="workshop"
                className="px-2.5 pt-1.5 pb-2"
                textClassName="text-amber-800 dark:text-amber-300"
              />
            </Tile>
          </div>
          <div
            className="absolute -translate-1/2"
            style={{ left: scene.x, top: scene.y, width: scene.core, height: scene.core }}
          >
            <span className="login-pulse absolute inset-0 rounded-full" />
            <AiCore size={scene.core} />
            <span className="absolute top-full left-1/2 mt-3 -translate-x-1/2 rounded-full bg-foreground px-3.5 py-1 text-sm font-semibold whitespace-nowrap text-background">
              {t('login.showcase.ai')}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('overflow-hidden rounded-xl bg-card shadow-md dark:border', className)}>{children}</div>
  );
}

function Words({
  name,
  className,
  textClassName = 'text-muted-foreground',
  children,
}: {
  name: string;
  /** Sarlavha bilan matn orasida (yulduzchalar). */
  children?: ReactNode;
  className?: string;
  textClassName?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-[13px] leading-snug font-semibold">{t(`login.showcase.${name}.title`)}</p>
      {children}
      <p className={cn('text-xs leading-snug', textClassName)}>
        {t(`login.showcase.${name}.text`)}
      </p>
    </div>
  );
}

type Scene = { x: number; y: number; core: number; flows: Flow[] };

function sceneOf({ width, height }: Size, tile: number, full: boolean): Scene {
  const core = Math.min(164, width - 2 * tile - 36);
  const x = width / 2;
  // Tagida «Cleanet AI» yozuvi bor, shar shunga yuqoriroq turadi.
  const y = height / 2 - 14;
  const from = (side: -1 | 1, startY: number, angle: number, dots: number[], alert?: boolean): Flow => {
    const a = (angle * Math.PI) / 180;
    const point = (r: number) => [x + side * r * Math.cos(a), y + r * Math.sin(a)];
    const start = side < 0 ? tile - 6 : width - tile + 6;
    const [ex, ey] = point(core / 2);
    // Egilish masofaga qarab: doimiy bo'lsa tor joyda chiziq o'ziga qaytib burilardi.
    const bend = Math.hypot(ex - start, ey - startY) * 0.42;
    const [cx, cy] = point(core / 2 + bend);
    return {
      path: `M${start} ${startY}C${start - side * bend} ${startY} ${cx} ${cy} ${ex} ${ey}`,
      dots,
      alert,
    };
  };
  const flows = [
    from(-1, 32, -54, [10, 60]),
    from(-1, full ? height / 2 : height - 72, full ? 0 : 38, [35]),
    from(1, 32, -54, [30, 80]),
    from(1, height - 72, 42, [20, 70], true),
  ];
  if (full) {
    flows.push(from(-1, height - 30, 54, [0, 50]), from(1, height * 0.42, -8, [65]));
  }
  flows.push({
    path: `M${x} ${y + core / 2 + 40}V${height + GAP}`,
    dots: [20, 70],
    alert: true,
  });
  return { x, y, core, flows };
}

function Lines({ width, height, x, y, core, flows }: Size & Scene) {
  return (
    <>
      <svg width={width} height={height + GAP} className="absolute top-0 left-0 overflow-visible">
        <g fill="none" stroke="#12a845">
          <circle cx={x} cy={y} r={core / 2 + 20} strokeOpacity=".36" />
          <circle
            cx={x}
            cy={y}
            r={core / 2 + 50}
            strokeOpacity=".3"
            strokeWidth="1.5"
            strokeDasharray="1 9"
            strokeLinecap="round"
          />
          <circle cx={x} cy={y} r={core / 2 + 86} strokeOpacity=".14" />
        </g>
        {flows.map(({ path, alert }) => (
          <g key={path} fill="none" stroke={alert ? '#ef8e00' : '#12a845'} strokeLinecap="round">
            <path d={path} strokeWidth="9" strokeOpacity=".13" />
            <path d={path} strokeWidth={alert ? 3 : 2} strokeOpacity=".8" />
          </g>
        ))}
      </svg>
      {flows.flatMap(({ path, alert, dots }) =>
        dots.map((at) => (
          <span
            key={`${path}-${at}`}
            className={cn('login-flow', alert ? 'border-[#ef8e00]' : 'border-[#12a845]')}
            style={{ offsetPath: `path("${path}")`, '--at': at } as CSSProperties}
          />
        )),
      )}
    </>
  );
}
