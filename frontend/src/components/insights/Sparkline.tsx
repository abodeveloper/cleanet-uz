import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Kartadagi kichik chiziq — davr ichidagi kunlik yo'nalish. O'q va
 * raqamlarsiz: aniq qiymat kartaning o'zida, bu faqat «qanday ketdi».
 * `null` kunlar uzilish bo'lib qoladi (namuna yo'q kun 0 emas).
 */
export function Sparkline({
  values,
  className,
}: {
  values: Array<number | null>;
  className?: string;
}) {
  const gid = useId().replace(/:/g, "");
  const known = values.filter((v): v is number => v != null);
  if (known.length < 2) return null;
  const w = 100;
  const h = 28;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min || 1;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const y = (v: number) => h - 2 - ((v - min) / span) * (h - 4);

  const segments: string[] = [];
  let cur = "";
  values.forEach((v, i) => {
    if (v == null) {
      if (cur) segments.push(cur);
      cur = "";
      return;
    }
    cur += `${cur ? "L" : "M"}${(i * step).toFixed(2)},${y(v).toFixed(2)}`;
  });
  if (cur) segments.push(cur);
  const line = segments.join(" ");
  const firstIdx = values.findIndex((v) => v != null);
  const lastIdx =
    values.length - 1 - [...values].reverse().findIndex((v) => v != null);
  const area =
    segments.length === 1
      ? `${line} L${(lastIdx * step).toFixed(2)},${h} L${(firstIdx * step).toFixed(2)},${h} Z`
      : null;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden
      className={cn("h-7 w-full overflow-visible text-primary", className)}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      {area && <path d={area} fill={`url(#${gid})`} />}
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
