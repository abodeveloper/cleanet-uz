import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTACT_CHANNELS, channelOfRequestSource } from './contact-channels';
import {
  DEFAULT_OPERATOR_CALL_VALUES,
  operatorCallSchema,
} from './schemas/operator-call.schema';

const base = {
  ...DEFAULT_OPERATOR_CALL_VALUES,
  lookupPhone: '+998901112233',
  fullName: 'Ali',
  outcome: 'follow_up' as const,
  followUpScheduledAt: '2026-12-01T10:00',
  followUpReasonCategory: 'thinking' as const,
};

const issues = (data: unknown) =>
  operatorCallSchema.safeParse(data).error?.issues.map((i) => i.path[0]) ?? [];

describe('kanal va «Qayerdan bildi» (2026-11-20)', () => {
  it('standart qiymat YO‘Q — «Instagram» o‘zi tanlanmaydi', () => {
    expect(DEFAULT_OPERATOR_CALL_VALUES.source).toBe('');
    expect(DEFAULT_OPERATOR_CALL_VALUES.channel).toBe('');
  });

  it('yangi odamda manba majburiy, «Bilmayman» qabul qilinadi', () => {
    expect(issues({ ...base, channel: 'call' })).toContain('source');
    expect(issues({ ...base, channel: 'call', source: 'unknown' })).not.toContain('source');
  });

  it('web formada kanal majburiy, mobilda (tanlovsiz) emas', () => {
    expect(issues({ ...base, source: 'unknown', channelRequired: true })).toContain('channel');
    expect(issues({ ...base, source: 'unknown', channelRequired: false })).not.toContain('channel');
  });

  it('backend ro‘yxati bilan bir xil', () => {
    const entity = readFileSync(
      resolve(__dirname, '../../../../backend/src/entities/customer-order-request.entity.ts'),
      'utf8',
    );
    const block = entity.slice(entity.indexOf('export const CONTACT_CHANNELS'));
    for (const c of CONTACT_CHANNELS) expect(block).toContain(`'${c}'`);
  });

  it('murojaat manbasidan kanal', () => {
    expect(channelOfRequestSource('bot_chat')).toBe('telegram');
    expect(channelOfRequestSource('instagram')).toBe('instagram');
    expect(channelOfRequestSource('missed_call')).toBe('call');
  });
});
