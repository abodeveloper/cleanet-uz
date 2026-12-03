import { describe, expect, it } from 'vitest';
import type { Announcement } from '@/modules/announcements';
import type { PromoSmsCampaign, PromoSmsTemplate } from '@/modules/promo-sms';
import { announcementDelivery, codeInText, smsDelivery } from './promotion-delivery';

const tpl = (over: Partial<PromoSmsTemplate>): PromoSmsTemplate => ({
  id: 't1',
  text: 'QISH25 kodi bilan 20% chegirma',
  full: null,
  parts: 1,
  moderation: 'approved',
  stale: false,
  submittedAt: null,
  createdAt: '2026-12-01T00:00:00Z',
  used: 0,
  promotion: null,
  ...over,
});

const camp = (over: Partial<PromoSmsCampaign>) =>
  ({
    id: 'c1',
    templateId: 't1',
    text: 'QISH25 kodi bilan 20% chegirma',
    status: 'sent',
    sendAt: null,
    startedAt: '2026-12-03T05:00:00Z',
    finishedAt: '2026-12-03T05:10:00Z',
    total: 1240,
    createdAt: '2026-12-03T04:00:00Z',
    promo: null,
    ...over,
  }) as PromoSmsCampaign;

const ann = (over: Partial<Announcement>) =>
  ({ id: 'a1', title: 'Qish aksiyasi', body: 'QISH25 kodi bilan 20%', status: 'published', phase: 'active', ...over }) as Announcement;

describe('promotion delivery', () => {
  it('kod matnda alohida so‘z bo‘lsa — katta-kichik harfsiz; QISH250 emas', () => {
    expect(codeInText('Kodingiz: qish25!', 'QISH25')).toBe(true);
    expect(codeInText('QISH250 kodi', 'QISH25')).toBe(false);
  });

  it('SMS: yuborilgan > rejada > matn tayyor > tekshiruvda > rad > yo‘q', () => {
    expect(smsDelivery('QISH25', [tpl({})], [camp({})])).toEqual({ state: 'sent', at: '2026-12-03T05:10:00Z', total: 1240 });
    expect(smsDelivery('QISH25', [tpl({})], [camp({ status: 'scheduled', sendAt: '2026-12-04T05:00:00Z' })])).toEqual({
      state: 'scheduled',
      at: '2026-12-04T05:00:00Z',
    });
    expect(smsDelivery('QISH25', [tpl({})], [camp({ status: 'cancelled' })])).toEqual({ state: 'ready', templateId: 't1' });
    expect(smsDelivery('QISH25', [tpl({ moderation: 'moderation' })], [])).toEqual({ state: 'review' });
    expect(smsDelivery('QISH25', [tpl({ moderation: 'rejected' })], [])).toEqual({ state: 'rejected' });
    expect(smsDelivery('QISH25', [tpl({ text: 'Boshqa aksiya BAHOR20' })], [])).toEqual({ state: 'none' });
  });

  it('eskirgan tasdiqlangan matn «tayyor» emas', () => {
    expect(smsDelivery('QISH25', [tpl({ stale: true })], [])).toEqual({ state: 'none' });
  });

  it('e’lon: faol e’lon matnida kod bo‘lsa — bor; tugagani sanalmaydi', () => {
    expect(announcementDelivery('QISH25', [ann({})])).toEqual({ state: 'published', id: 'a1' });
    expect(announcementDelivery('QISH25', [ann({ phase: 'ended' })])).toEqual({ state: 'none' });
    expect(announcementDelivery('QISH25', [ann({ status: 'draft', phase: 'draft' })])).toEqual({ state: 'draft', id: 'a1' });
    expect(announcementDelivery('QISH25', [ann({ body: 'Chegirma bor' })])).toEqual({ state: 'none' });
  });
});
