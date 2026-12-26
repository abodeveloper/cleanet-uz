import { randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import {
  ORDER_REQUEST_DECLINE_REASONS,
  type OrderRequestDeclineReason,
} from '../../entities/customer-order-request.entity';

/**
 * Voz kechish sabablari korxona bo'yicha (`companies.lead_decline_reasons`;
 * egasi, 2026-12-27): tayyorlaridan keraksizi yashiriladi, o'zinikisi qo'shiladi.
 * Murojaatda KOD saqlanadi, nomi shu yerdan — nomini o'zgartirish eski
 * murojaat va hisobotga ham o'tadi. Olib tashlangan sabab o'chirilmaydi
 * (`removed`): eski murojaatda «own_1a2b…» degan kod ko'rinib qolardi.
 */
export type OwnDeclineReason = {
  code: string;
  name: string;
  hidden: boolean;
  removed: boolean;
};

export type LeadDeclineReasons = {
  /** Yashirilgan tayyor sabablar (`other` hech qachon yashirilmaydi). */
  hidden: string[];
  own: OwnDeclineReason[];
};

/** Sabab nomi — ekrandagi bilan bir xil (`orderRequests.declineReasons`). */
export const DECLINE_REASON_UZ: Record<OrderRequestDeclineReason, string> = {
  price: 'Narx qimmat',
  schedule: 'Vaqt to‘g‘ri kelmadi',
  not_needed: 'Kerak emas',
  went_elsewhere: 'Boshqa joyga berdi',
  out_of_area: 'Hududdan tashqarida',
  other: 'Boshqa',
  mistake: 'Xato yubordi',
  silent: 'Mijoz jim qoldi',
};

export const OWN_REASON_NAME_MAX = 40;
export const OWN_REASONS_MAX = 15;
/** Olib tashlanganlari bilan birga — jsonb cheksiz o'smasin. */
const OWN_STORED_MAX = 100;
const OWN_CODE_RE = /^own_[0-9a-f]{8}$/;
/** «Boshqa» doim turadi: ro'yxatda yo'q sababni operator shunga yozadi. */
export const DECLINE_OTHER = 'other';

const cleanName = (v: unknown): string =>
  typeof v === 'string'
    ? v.replace(/\s+/g, ' ').trim().slice(0, OWN_REASON_NAME_MAX).trim()
    : '';

/** Nomlar solishtiruvi: harf kattaligi va apostrof turi farq qilmaydi. */
const nameKey = (v: string) => v.toLowerCase().replace(/[ʻʼ‘’`´']/g, "'");

const hiddenOf = (v: unknown): string[] =>
  Array.isArray(v)
    ? ORDER_REQUEST_DECLINE_REASONS.filter(
        (c) => c !== DECLINE_OTHER && v.includes(c),
      )
    : [];

const objectOf = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

/** Bazadagi qiymat — buzuq yozuv tashlanadi, bo'sh — bugungi olti sabab. */
export function readLeadDeclineReasons(stored: unknown): LeadDeclineReasons {
  const raw = objectOf(stored);
  const seen = new Set<string>();
  const own = (Array.isArray(raw.own) ? raw.own : []).flatMap((x) => {
    const o = objectOf(x);
    const name = cleanName(o.name);
    const code = typeof o.code === 'string' ? o.code : '';
    if (!name || !OWN_CODE_RE.test(code) || seen.has(code)) return [];
    seen.add(code);
    return [
      { code, name, hidden: o.hidden === true, removed: o.removed === true },
    ];
  });
  return { hidden: hiddenOf(raw.hidden), own };
}

/**
 * Sozlamadan kelgan ro'yxat saqlanganining ustiga. Kodi yo'q — yangi; kelmay
 * qolgani — olib tashlangan. Tanish nom kodsiz kelsa (olib tashlangani ham)
 * o'sha kod qoladi: hisobotda bitta sabab ikki qator bo'lib ketmasin.
 */
export function mergeLeadDeclineReasons(
  stored: unknown,
  input: unknown,
  newCode: () => string = () => `own_${randomBytes(4).toString('hex')}`,
): LeadDeclineReasons {
  const before = readLeadDeclineReasons(stored);
  const raw = objectOf(input);
  const names = new Set(
    ORDER_REQUEST_DECLINE_REASONS.map((c) => nameKey(DECLINE_REASON_UZ[c])),
  );
  const list: unknown[] = Array.isArray(raw.own) ? raw.own : [];
  const sent = new Set(list.map((x) => objectOf(x).code));
  const own: OwnDeclineReason[] = [];
  for (const x of list) {
    const o = objectOf(x);
    const name = cleanName(o.name);
    if (!name) throw new BadRequestException('Sabab nomini yozing');
    if (names.has(nameKey(name))) {
      throw new BadRequestException(`«${name}» degan sabab allaqachon bor`);
    }
    names.add(nameKey(name));
    // Kodsiz kelgan tanish nom ham o'sha kod: «Saqlash» ikki marta bosilsa
    // (javob formaga yetguncha) hisobotda bitta sabab ikkiga bo'linardi.
    const known =
      before.own.find((b) => b.code === o.code) ??
      before.own.find(
        (b) => !sent.has(b.code) && nameKey(b.name) === nameKey(name),
      );
    const code = known?.code ?? newCode();
    if (own.some((k) => k.code === code)) continue;
    own.push({ code, name, hidden: o.hidden === true, removed: false });
  }
  if (own.length > OWN_REASONS_MAX) {
    throw new BadRequestException(
      `O‘z sabablaringiz ${OWN_REASONS_MAX} tadan oshmasin`,
    );
  }
  const kept = new Set(own.map((o) => o.code));
  const removed = before.own
    .filter((b) => !kept.has(b.code))
    .map((b) => ({ ...b, removed: true }));
  return {
    hidden: hiddenOf(raw.hidden),
    own: [...own, ...removed].slice(0, OWN_STORED_MAX),
  };
}

/** Operator tanlay oladigan sabablar, ekrandagi tartibda: «Boshqa» oxirida. */
export function activeDeclineReasons(
  reasons: LeadDeclineReasons,
): { code: string; name: string }[] {
  const std: { code: string; name: string }[] =
    ORDER_REQUEST_DECLINE_REASONS.filter(
      (c) => c !== DECLINE_OTHER && !reasons.hidden.includes(c),
    ).map((c) => ({ code: c, name: DECLINE_REASON_UZ[c] }));
  const own = reasons.own
    .filter((o) => !o.hidden && !o.removed)
    .map(({ code, name }) => ({ code, name }));
  return [
    ...std,
    ...own,
    { code: DECLINE_OTHER, name: DECLINE_REASON_UZ[DECLINE_OTHER] },
  ];
}

export function declineReasonName(
  code: string,
  reasons: LeadDeclineReasons,
): string {
  return (
    (DECLINE_REASON_UZ as Record<string, string>)[code] ??
    reasons.own.find((o) => o.code === code)?.name ??
    DECLINE_REASON_UZ[DECLINE_OTHER]
  );
}

/** Ombor (repository) bo'lmagan joyda — hisobot va AI matnlari uchun. */
export async function companyDeclineReasons(
  db: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  companyId: string,
): Promise<LeadDeclineReasons> {
  const rows = (await db.query(
    `SELECT lead_decline_reasons AS r FROM companies WHERE id = $1`,
    [companyId],
  )) as { r: unknown }[];
  return readLeadDeclineReasons(rows[0]?.r);
}
