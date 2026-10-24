import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ENGINE_REPLY_WAIT_MS,
  engineCommandBlock,
  engineSmsCommand,
  engineState,
  parseCommandResult,
  type EngineCheckInput,
} from './vehicle-engine-rules';

const now = new Date('2026-10-24T10:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);
const kmhToMs = (kmh: number) => kmh / 3.6;

const base = (over: Partial<EngineCheckInput> = {}): EngineCheckInput => ({
  action: 'stop',
  channel: 'gprs',
  reason: 'Ruxsatsiz olib ketildi',
  confirmMoving: false,
  tracker: { lastMessageAt: ago(30_000), offlineSince: null },
  last: { speed: 0, recordedAt: ago(60_000) },
  state: 'normal',
  now,
  ...over,
});

describe('engineCommandBlock — bloklash', () => {
  it('turgan, ulangan mashina, sabab bor — ruxsat', () => {
    expect(engineCommandBlock(base())).toBeNull();
  });

  it('sababsiz bloklanmaydi (SMS yo‘lida ham)', () => {
    expect(engineCommandBlock(base({ reason: '' }))).toBe('reasonRequired');
    expect(engineCommandBlock(base({ reason: ' . ' }))).toBe('reasonRequired');
    expect(engineCommandBlock(base({ reason: null, channel: 'sms' }))).toBe(
      'reasonRequired',
    );
  });

  it('trackersiz — rad', () => {
    expect(engineCommandBlock(base({ tracker: null }))).toBe('noTracker');
  });

  it('tracker oflayn yoki uzoq jim — GPRS rad, SMS ruxsat', () => {
    const offline = { lastMessageAt: ago(10_000), offlineSince: ago(5_000) };
    expect(engineCommandBlock(base({ tracker: offline }))).toBe('offline');
    const silent = { lastMessageAt: ago(10 * 60_000), offlineSince: null };
    expect(engineCommandBlock(base({ tracker: silent }))).toBe('offline');
    expect(
      engineCommandBlock(base({ tracker: offline, channel: 'sms' })),
    ).toBeNull();
  });

  it('joy eski — mashina turganini bilmaymiz', () => {
    expect(
      engineCommandBlock(
        base({ last: { speed: 0, recordedAt: ago(6 * 60_000) } }),
      ),
    ).toBe('noFix');
    expect(engineCommandBlock(base({ last: null }))).toBe('noFix');
  });

  it('sekin yurayotgan mashina — faqat ATAYLAB tasdiq bilan', () => {
    const slow = { speed: kmhToMs(15), recordedAt: ago(20_000) };
    expect(engineCommandBlock(base({ last: slow }))).toBe('movingConfirm');
    expect(
      engineCommandBlock(base({ last: slow, confirmMoving: true })),
    ).toBeNull();
  });

  it('tez yurayotganda tasdiq bilan ham rad — tracker bajarmaydi', () => {
    const fast = { speed: kmhToMs(60), recordedAt: ago(20_000) };
    expect(engineCommandBlock(base({ last: fast, confirmMoving: true }))).toBe(
      'tooFast',
    );
  });

  it('GPS tebranishi (2–3 km/soat) turgan hisoblanadi', () => {
    expect(
      engineCommandBlock(
        base({ last: { speed: kmhToMs(3), recordedAt: ago(20_000) } }),
      ),
    ).toBeNull();
  });

  it('allaqachon bloklangan / javob kutilayotgan — takror yo‘q; javob kelmagani — takror mumkin', () => {
    expect(engineCommandBlock(base({ state: 'blocked' }))).toBe(
      'alreadyBlocked',
    );
    expect(engineCommandBlock(base({ state: 'stopPending' }))).toBe(
      'alreadyBlocked',
    );
    expect(engineCommandBlock(base({ state: 'blockedSms' }))).toBe(
      'alreadyBlocked',
    );
    expect(engineCommandBlock(base({ state: 'stopNoReply' }))).toBeNull();
  });
});

describe('engineCommandBlock — yoqish', () => {
  it('sabab va tezlik shart emas, holat qanday bo‘lsa ham — xato bloklashni darhol bekor qilish', () => {
    const r = base({
      action: 'resume',
      reason: null,
      last: { speed: kmhToMs(60), recordedAt: ago(10 * 60_000) },
    });
    expect(engineCommandBlock({ ...r, state: 'stopPending' })).toBeNull();
    expect(engineCommandBlock({ ...r, state: 'normal' })).toBeNull();
  });

  it('GPRS uchun tracker ulangan bo‘lishi shart, SMS — yo‘q', () => {
    const offline = { lastMessageAt: null, offlineSince: ago(5_000) };
    expect(
      engineCommandBlock(base({ action: 'resume', tracker: offline })),
    ).toBe('offline');
    expect(
      engineCommandBlock(
        base({ action: 'resume', tracker: offline, channel: 'sms' }),
      ),
    ).toBeNull();
  });
});

describe('engineState', () => {
  const cmd = (
    action: 'stop' | 'resume',
    status: 'sent' | 'confirmed' | 'manual' | 'failed',
    age: number,
  ) => ({
    action,
    status,
    requestedAt: ago(age),
  });

  it('buyruq yo‘q yoki yiqilgan — normal', () => {
    expect(engineState(null, now)).toBe('normal');
    expect(engineState(cmd('stop', 'failed', 1000), now)).toBe('normal');
  });

  it('bloklash: kutish → javobsiz; tasdiq → bloklangan; SMS → SMS bilan', () => {
    expect(engineState(cmd('stop', 'sent', 1000), now)).toBe('stopPending');
    expect(
      engineState(cmd('stop', 'sent', ENGINE_REPLY_WAIT_MS + 1), now),
    ).toBe('stopNoReply');
    expect(engineState(cmd('stop', 'confirmed', 1000), now)).toBe('blocked');
    expect(engineState(cmd('stop', 'manual', 1000), now)).toBe('blockedSms');
  });

  it('yoqish tasdiqsiz «yoqildi» demaydi', () => {
    expect(engineState(cmd('resume', 'sent', 1000), now)).toBe('resumePending');
    expect(
      engineState(cmd('resume', 'sent', ENGINE_REPLY_WAIT_MS + 1), now),
    ).toBe('resumeNoReply');
    expect(engineState(cmd('resume', 'confirmed', 1000), now)).toBe('normal');
    expect(engineState(cmd('resume', 'manual', 1000), now)).toBe('normal');
  });
});

describe('SMS va tracker javobi', () => {
  it('ST-901 qo‘llanmasidagi buyruqlar', () => {
    expect(engineSmsCommand('stop')).toBe('9400000');
    expect(engineSmsCommand('resume')).toBe('9410000');
    expect(engineSmsCommand('stop', '1234')).toBe('9401234');
  });

  it('commandResult hodisasi o‘qiladi, boshqasi — yo‘q', () => {
    const parsed = parseCommandResult(
      {
        event: { type: 'commandResult', eventTime: '2026-10-24T09:59:00Z' },
        position: { attributes: { result: 'S20,OK' } },
        device: { uniqueId: '8160528336' },
      },
      now,
    );
    expect(parsed).toEqual({
      trackerId: '8160528336',
      result: 'S20,OK',
      at: new Date('2026-10-24T09:59:00Z'),
    });
    expect(
      parseCommandResult(
        { event: { type: 'alarm' }, device: { uniqueId: '8160528336' } },
        now,
      ),
    ).toBeNull();
  });
});

describe('ulanish (manba matnidan)', () => {
  const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');

  it('endpoint alohida huquq bilan himoyalangan (menyu yashirish himoya emas)', () => {
    const controller = read('vehicle-tracking.controller.ts');
    expect(controller).toMatch(
      /@Post\(':id\/engine'\)\s*@RequiresAction\(COMPANY_ACTIONS\.VEHICLE_ENGINE_CONTROL\)/,
    );
  });

  it('buyruq navbatga QO‘YILMAYDI — kechikib bajarilgan bloklash xavfli', () => {
    expect(read('traccar-command.client.ts')).toContain('noQueue: true');
  });

  it('yuborilmagan buyruq iz qoldiradi, holatni o‘zgartirmaydi', () => {
    const service = read('vehicle-engine.service.ts');
    expect(service).toContain("status: 'failed'");
    expect(service).toContain("status: Not('failed')");
  });
});
