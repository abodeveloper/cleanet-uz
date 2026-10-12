import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

/**
 * Demo korxona xodimlari uchun CHIZILGAN avatarlar.
 *
 * Haqiqiy odam surati ishlatilmaydi (demo ma'lumotga begona odamning yuzi
 * yopishtirilmaydi) — har xodimga ismidan kelib chiqadigan, har safar bir
 * xil bo'ladigan sodda rasm chiziladi. Fayl `/uploads/demo-avatars` ga
 * yoziladi — oddiy profil rasmi bilan bir xil yo'l.
 *
 * DIQQAT: bu rasm YUZ IZI EMAS — yuz orqali kirish va davomat uchun
 * xodimning haqiqiy yuzi alohida kiritiladi.
 */
export const DEMO_AVATAR_DIR = 'demo-avatars';

/** Demo ro'yxatidagi ayol ismlari — soch shakli shunga qarab tanlanadi. */
const FEMALE_FIRST_NAMES = new Set([
  'Dilnoza',
  'Sevara',
  'Nilufar',
  'Nodira',
  'Gulnora',
  'Madina',
  'Zarina',
]);

const BACKGROUNDS = ['#DDEEFF', '#E3F6E8', '#FFEFD6', '#F3E5FF', '#FFE3E3', '#DFF5F5', '#FFF4C9'];
const SKINS = ['#F2C9A5', '#E8B58A', '#D9A074'];
const HAIRS = ['#1F1A17', '#2E221B', '#3B2A20'];
const SHIRTS = ['#0E9F6E', '#2563EB', '#7C3AED', '#DB6B14', '#0891B2', '#475569', '#BE185D'];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isDemoFemaleName(fullName: string): boolean {
  return FEMALE_FIRST_NAMES.has(fullName.trim().split(/\s+/)[0] ?? '');
}

/** Ismdan avatar — bir xil ism har doim bir xil rasm beradi. */
export function demoAvatarSvg(fullName: string): string {
  const h = hash(fullName);
  const pick = <T>(list: T[], shift: number) => list[(h >>> shift) % list.length];
  const bg = pick(BACKGROUNDS, 0);
  const skin = pick(SKINS, 5);
  const hair = pick(HAIRS, 9);
  const shirt = pick(SHIRTS, 13);
  const female = isDemoFemaleName(fullName);
  const style = (h >>> 17) % 3;

  // Soch boshning ORQASIDA (uzun) yoki USTIDA (qisqa) chiziladi.
  const hairBack = female
    ? `<path d="M70 118c0-44 26-70 58-70s58 26 58 70c0 34-6 62-14 78H84c-8-16-14-44-14-78z" fill="${hair}"/>`
    : '';
  const hairTop = female
    ? style === 0
      ? `<path d="M80 112c2-34 22-52 48-52s46 18 48 52c-14-18-30-26-48-26s-34 8-48 26z" fill="${hair}"/>`
      : `<path d="M80 114c0-36 22-56 48-56s48 20 48 56c-10-12-18-30-30-34-18 10-44 14-66 34z" fill="${hair}"/>`
    : style === 0
      ? `<path d="M82 108c-2-32 18-50 46-50s48 18 46 50c-6-14-18-24-46-24s-40 10-46 24z" fill="${hair}"/>`
      : style === 1
        ? `<path d="M82 110c-4-34 16-54 46-54s50 18 46 54c-4-12-10-20-18-24-22 6-50 4-74 24z" fill="${hair}"/>`
        : `<path d="M84 104c0-28 18-46 44-46s44 18 44 46c-10-10-24-16-44-16s-34 6-44 16z" fill="${hair}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
<rect width="256" height="256" fill="${bg}"/>
${hairBack}
<path d="M40 256c4-48 40-72 88-72s84 24 88 72z" fill="${shirt}"/>
<path d="M108 168h40v28c0 10-9 18-20 18s-20-8-20-18z" fill="${skin}"/>
<path d="M108 176c12 8 28 8 40 0v8c-12 10-28 10-40 0z" fill="#000" opacity=".1"/>
<ellipse cx="128" cy="122" rx="44" ry="52" fill="${skin}"/>
${hairTop}
<circle cx="111" cy="126" r="4.5" fill="#2B211C"/>
<circle cx="145" cy="126" r="4.5" fill="#2B211C"/>
<path d="M112 148c9 9 23 9 32 0" fill="none" stroke="#9A5B43" stroke-width="4" stroke-linecap="round"/>
</svg>
`;
}

/** Faylni yozadi va saqlanadigan `avatarUrl` ni qaytaradi. */
export function writeDemoAvatar(fileKey: string, fullName: string): string {
  const dir = join(process.cwd(), 'uploads', DEMO_AVATAR_DIR);
  mkdirSync(dir, { recursive: true });
  const file = `${fileKey.replace(/[^a-zA-Z0-9]/g, '')}.svg`;
  writeFileSync(join(dir, file), demoAvatarSvg(fullName), 'utf8');
  return `/uploads/${DEMO_AVATAR_DIR}/${file}`;
}
