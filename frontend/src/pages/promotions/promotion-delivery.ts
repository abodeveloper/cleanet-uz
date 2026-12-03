import type { Announcement } from '@/modules/announcements';
import type { PromoSmsCampaign, PromoSmsTemplate } from '@/modules/promo-sms';

/**
 * «Mijozlar kodni qayerdan biladi?» (rahbar 2026-12-03 chizmani ma'qulladi).
 * Kod bilan bog'lanish — MATNDAGI KOD bo'yicha, server `promoCodeInText`
 * bilan bir qoida: SMS jo'natma aksiyaga shunday bog'lanadi, e'lon ham.
 * Rejected: e'longa alohida «aksiya» maydoni — ikkinchi bog'lanish qoidasi
 * paydo bo'lardi va rahbar matnda boshqa kod yozsa, ikkisi zid chiqardi.
 */
export type SmsDelivery =
  | { state: 'sent'; at: string | null; total: number }
  | { state: 'scheduled'; at: string | null }
  | { state: 'ready'; templateId: string }
  | { state: 'review' }
  | { state: 'rejected' }
  | { state: 'none' };

export type AnnouncementDelivery =
  | { state: 'published'; id: string }
  | { state: 'draft'; id: string }
  | { state: 'none' };

/** Matnda shu kod alohida so'z bo'lib turibdimi (katta-kichik harfsiz). */
export function codeInText(text: string, code: string): boolean {
  const want = code.trim().toUpperCase();
  if (want.length < 3) return false;
  return text
    .split(/[^A-Za-z0-9_-]+/)
    .some((w) => w.replace(/^[-_]+|[-_]+$/g, '').toUpperCase() === want);
}

const newest = <T>(items: T[], at: (x: T) => string | null) =>
  [...items].sort((a, b) => (at(b) ?? '').localeCompare(at(a) ?? ''))[0];

export function smsDelivery(code: string, templates: PromoSmsTemplate[], campaigns: PromoSmsCampaign[]): SmsDelivery {
  const mine = campaigns.filter((c) => (c.promo?.code ? c.promo.code.toUpperCase() === code.toUpperCase() : codeInText(c.text, code)));
  const went = mine.filter((c) => c.status === 'sent' || c.status === 'sending');
  if (went.length) {
    const c = newest(went, (x) => x.startedAt ?? x.createdAt);
    return { state: 'sent', at: c.finishedAt ?? c.startedAt, total: c.total };
  }
  const planned = mine.filter((c) => c.status === 'scheduled');
  if (planned.length) return { state: 'scheduled', at: newest(planned, (x) => x.sendAt).sendAt };

  const texts = templates.filter((x) =>
    x.promotion?.code ? x.promotion.code.toUpperCase() === code.toUpperCase() : codeInText(x.text, code),
  );
  const ready = texts.find((x) => x.moderation === 'approved' && !x.stale && !x.missing);
  if (ready) return { state: 'ready', templateId: ready.id };
  if (texts.some((x) => x.moderation === 'moderation')) return { state: 'review' };
  if (texts.some((x) => x.moderation === 'rejected')) return { state: 'rejected' };
  return { state: 'none' };
}

export function announcementDelivery(code: string, items: Announcement[]): AnnouncementDelivery {
  const mine = items.filter((a) => codeInText(`${a.title} ${a.body}`, code));
  const live = mine.find((a) => a.status === 'published' && a.phase !== 'ended');
  if (live) return { state: 'published', id: live.id };
  const draft = mine.find((a) => a.status === 'draft');
  if (draft) return { state: 'draft', id: draft.id };
  return { state: 'none' };
}
