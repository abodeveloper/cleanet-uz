import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { OrderLifecycleStatus as S } from '../enums';
import {
  isItemStuck,
  itemStepOf,
  stepReadyAt,
  workSpan,
} from './item-step.util';

const now = Date.parse('2026-12-20T12:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000);

describe('buyum bosqichi', () => {
  it('holat + qo‘shimcha ish + quritish', () => {
    const washed = { itemStatus: S.WASHED, washedAt: ago(60) };
    expect(itemStepOf({ itemStatus: S.QUEUED }, true)).toBe('before_work');
    expect(itemStepOf({ itemStatus: S.QUEUED }, false)).toBe('wash_queue');
    expect(itemStepOf({ itemStatus: S.WASHING }, false)).toBe('washing');
    expect(itemStepOf(washed, true)).toBe('after_work');
    expect(itemStepOf({ ...washed, dryReadyAt: ago(-60) }, false)).toBe(
      'drying',
    );
    expect(itemStepOf({ ...washed, dryingLocation: 'A1' }, false)).toBe(
      'drying',
    );
    // Quritish kutilmaydi: vaqt yuvilgan paytning o'zi, joy ham yo'q.
    expect(
      itemStepOf(
        { ...washed, dryReadyAt: washed.washedAt, dryingLocation: ' ' },
        false,
      ),
    ).toBe('pack_queue');
    expect(itemStepOf({ itemStatus: S.PACKAGING }, false)).toBe('packaging');
    expect(itemStepOf({ itemStatus: S.PENDING_STORAGE }, false)).toBeNull();
  });

  it('quritish vaqti kechikish emas: kutish qurigandan sanaladi', () => {
    const carpet = { itemStatus: S.WASHED, washedAt: ago(260) };
    // 4 soat quriydi, 20 daqiqa oldin qurigan.
    expect(isItemStuck({ ...carpet, dryReadyAt: ago(20) }, { now })).toBe(
      false,
    );
    expect(isItemStuck({ ...carpet, dryReadyAt: ago(-60) }, { now })).toBe(
      false,
    );
    expect(isItemStuck({ ...carpet, dryReadyAt: ago(180) }, { now })).toBe(
      true,
    );
    expect(isItemStuck(carpet, { now })).toBe(true);
  });

  it('qo‘shimcha ish ham sanaladi: boshlanganidan, tugagach — tugaganidan', () => {
    const curtain = { itemStatus: S.WASHED, washedAt: ago(400) };
    const works = [
      { addonId: 'i', name: 'Dazmol', leg: 'after_wash', doneAt: ago(10) },
    ];
    expect(isItemStuck(curtain, { now, workStartedAt: ago(95) })).toBe(true);
    expect(isItemStuck(curtain, { now, workStartedAt: ago(30) })).toBe(false);
    expect(stepReadyAt(curtain, 'pack', works)).toEqual(ago(10));
    expect(isItemStuck(curtain, { now, works })).toBe(false);
  });

  it('bosqich vaqti yozilmagan eski buyum ham sanaladi', () => {
    for (const itemStatus of [S.QUEUED, S.WASHING, S.WASHED, S.PACKAGING]) {
      expect(isItemStuck({ itemStatus, updatedAt: ago(200) }, { now })).toBe(
        true,
      );
      expect(isItemStuck({ itemStatus, updatedAt: ago(5) }, { now })).toBe(
        false,
      );
    }
    // Ishda emas — belgi yo'q.
    expect(
      isItemStuck(
        { itemStatus: S.PENDING_STORAGE, updatedAt: ago(900) },
        { now },
      ),
    ).toBe(false);
  });

  it('jurnal: boshlangani noma’lum bo‘lsa taxmin yozilmaydi, erta boshlangan ish kutmagan', () => {
    expect(workSpan(null, ago(60))).toEqual({ startedAt: null, readyAt: null });
    expect(workSpan(ago(30), ago(60)).readyAt).toEqual(ago(60));
    expect(workSpan(ago(30), ago(-10)).readyAt).toEqual(ago(30));
  });

  it('drift-guard: bosqich sharti boshqa joyda qayta yozilmaydi', () => {
    const root = join(__dirname, '..', '..');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .filter(
        (f) => !/item-step\.util|item-works\.util|drying-ready\.util/.test(f),
      );
    const users = files.filter((f) =>
      /pendingWorkSql|PACK_DRYING_SQL|isStageStuck\(/.test(
        readFileSync(join(root, f), 'utf8'),
      ),
    );
    // Yangi ro'yxat yoki son — `ITEM_STEP_SQL` / `itemStepOf` / `isItemStuck`.
    expect(users.filter((f) => !f.endsWith('stage-timing.util.ts'))).toEqual(
      [],
    );
  });
});
