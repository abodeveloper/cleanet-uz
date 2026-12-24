import { UserRole } from '../../../common/enums';
import { foldText, parseAnyScript } from './action-text.util';
import { toYou } from './explicit-actions';

/**
 * «Ertaga hamma ishchilarga ayt soat 8 da yig'ilish», «haydovchilarga yoz: …».
 * Ilgari AI «har biriga alohida yozing» der, ustiga E'lonlar sahifasini
 * taklif qilardi — u esa mijozlar uchun (rol sinovi, 2026-12-25). Sof.
 */
export type StaffGroup = UserRole | 'all';
export type StaffBroadcast = { group: StaffGroup; text: string };

const GROUPS: Array<[RegExp, StaffGroup]> = [
  [/^joyida yuvuvchi/, UserRole.ON_SITE_WASHER],
  [/^(haydovchi|shofyor|shofer)/, UserRole.DRIVER],
  [/^yuvuvchi/, UserRole.WASHER],
  [/^qadoqlovchi/, UserRole.PACKAGER],
  [/^operator/, UserRole.OPERATOR],
  [/^kassir/, UserRole.CASHIER],
  [/^menejer/, UserRole.MANAGER],
  [/^(xodim|ishchi|hodim|jamoa)/, 'all'],
];
const Q = "[‘'`’ʻ]?";
const WHO = `(?:(?:hamma|barcha|butun)\\s+)?(?:joyida\\s+yuvuvchi|haydovchi|shofyor|shofer|yuvuvchi|qadoqlovchi|operator|kassir|menejer|xodim|hodim|ishchi)lar(?:imiz|im)?ga|(?:hamma|barcha)(?:miz|si)?ga|(?:butun\\s+)?jamoaga`;
const SAY = `(?:xabar\\s+)?(?:ayt|yoz|yubor|yetkaz|ber|qil)(?:ib)?(?:\\s*(?:qo${Q}y|yubor|ber))?(?:gin|ing(?:lar)?)?`;
const DAY =
  '(?:bugun|ertaga|indinga|\\p{L}*shanba\\p{L}*(?:\\s+kuni)?|juma(?:\\s+kuni)?)';
const FRONT = new RegExp(
  `^\\s*(${DAY}\\s+)?(${WHO})\\s+${SAY}(?!\\p{L})\\s*[:,—-]?\\s*(.{3,})$`,
  'isu',
);
const BACK = new RegExp(
  `^\\s*(${DAY}\\s+)?(${WHO})[\\s,:]+(.{3,}?)\\s*,?\\s+(?:deb|degin)\\s+${SAY}[.!]?$`,
  'isu',
);

function parse(message: string): StaffBroadcast | null {
  if (/\?\s*$/.test(message)) return null;
  const m = BACK.exec(message) ?? FRONT.exec(message);
  if (!m) return null;
  const who = foldText(m[2]).replace(/^(hamma|barcha|butun)\s+/, '');
  const group = GROUPS.find(([re]) => re.test(who))?.[1] ?? 'all';
  const body = m[3].trim().replace(/\s*,?\s+(?:deb|degin)[.!]?$/i, '');
  // «Haydovchilarga pul ber» — xabar emas.
  if (/^(pul|maosh|oylik|avans|ruxsat)/i.test(foldText(body))) return null;
  const text = toYou(`${m[1] ?? ''}${body}`.replace(/\s+/g, ' ').trim());
  return { group, text };
}

export function parseStaffBroadcast(message: string): StaffBroadcast | null {
  const r = parseAnyScript(message.trim(), parse, (x, back) => ({
    ...x,
    text: back(x.text),
  }));
  return r && { ...r, text: r.text.charAt(0).toUpperCase() + r.text.slice(1) };
}

export const GROUP_UZ: Record<string, string> = {
  all: 'hamma xodimlar',
  [UserRole.DRIVER]: 'haydovchilar',
  [UserRole.WASHER]: 'yuvuvchilar',
  [UserRole.PACKAGER]: 'qadoqlovchilar',
  [UserRole.OPERATOR]: 'operatorlar',
  [UserRole.CASHIER]: 'kassirlar',
  [UserRole.MANAGER]: 'menejerlar',
  [UserRole.ON_SITE_WASHER]: 'joyida yuvuvchilar',
};
