import { useId } from 'react';
import { cn } from '@/lib/utils';

const MARK =
  'M12 2.4C12 2.4 4.8 10.7 4.8 15.2C4.8 19.18 7.98 22.4 12 22.4C16.02 22.4 19.2 19.18 19.2 15.2C19.2 10.7 12 2.4 12 2.4ZM12 10.6L15.9 15.3L12 20L8.1 15.3Z';

/**
 * Cleanet yordamchisi — robot: AI ekani bir qarashda bilinadi (odam rasmi rad
 * etildi: xodim narigi tomonda operator bor deb o'ylardi). Ochilganda bir marta
 * qo'l silkitadi, keyin faqat ko'zini yumib ochadi (`.robot-*`, index.css).
 */
export function AssistantRobot({ className }: { className?: string }) {
  const id = useId();
  const shell = `${id}-shell`;
  const visor = `${id}-visor`;
  return (
    <svg viewBox="22 0 172 180" fill="none" strokeLinecap="round" aria-hidden className={cn('shrink-0', className)}>
      <defs>
        <linearGradient id={shell} x2=".5" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#cfe3dd" />
        </linearGradient>
        <linearGradient id={visor} x2="0" y2="1">
          <stop stopColor="#0c4644" />
          <stop offset="1" stopColor="#042628" />
        </linearGradient>
      </defs>
      <ellipse cx="100" cy="173" rx="40" ry="5" fill="#04170c" opacity=".14" />
      <g className="robot-arm">
        <path d="M134 130Q168 130 175 103" stroke="#bfd8d0" strokeWidth="13" />
        <circle cx="177" cy="96" r="10.5" fill="#1fc455" />
      </g>
      <path d="M65 128Q46 136 50 152" stroke="#bfd8d0" strokeWidth="13" />
      <circle cx="50" cy="155" r="9" fill="#1fc455" />
      <path
        d="M66 122Q66 112 78 112H122Q134 112 134 122V138Q134 168 100 168Q66 168 66 138Z"
        fill={`url(#${shell})`}
        stroke="#a9c8be"
        strokeWidth="2"
      />
      <path transform="translate(83.2 121) scale(1.4)" fill="#12b04b" fillRule="evenodd" d={MARK} />
      <path d="M100 26V14" stroke="#a9c8be" strokeWidth="5" />
      <circle cx="100" cy="11" r="7" fill="#1fd45a" />
      <rect x="36" y="54" width="16" height="32" rx="8" fill="#12b04b" />
      <rect x="148" y="54" width="16" height="32" rx="8" fill="#12b04b" />
      <rect x="44" y="26" width="112" height="86" rx="38" fill={`url(#${shell})`} stroke="#a9c8be" strokeWidth="2" />
      <rect x="57" y="42" width="86" height="54" rx="25" fill={`url(#${visor})`} />
      <path
        className="robot-eyes"
        d="M75 68Q82 57 89 68M111 68Q118 57 125 68"
        stroke="#54f58a"
        strokeWidth="6"
      />
      <path d="M91 79Q100 87 109 79" stroke="#54f58a" strokeWidth="4.5" />
      <path d="M69 52Q78 46 92 46" stroke="#fff" strokeWidth="3" opacity=".35" />
    </svg>
  );
}
