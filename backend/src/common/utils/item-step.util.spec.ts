import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { OrderLifecycleStatus as S } from '../enums';
import { itemDelay, itemStepOf, stepReadyAt, workSpan } from './item-step.util';
import type { WorkRow } from './item-works.util';
import { buildWorkshopPace, workClockOf } from './workshop-pace.util';

const now = Date.parse('2026-12-20T12:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000);
/** Tarixi yo'q korxona: ishda 1,5 soat, navbatda 3 soat. */
const noHistory = buildWorkshopPace(workClockOf({}), []);
const isItemStuck = (
  item: Parameters<typeof itemDelay>[0],
  opts: Partial<Parameters<typeof itemDelay>[1]>,
) =>
  itemDelay(item, { pace: noHistory, kind: 'x', work: null, ...opts })?.late ??
  false;

describe('buyum bosqichi', () => {
  it('holat + qo‘shimcha ish + quritish', () => {
    const washed = { itemStatus: S.WASHED, washedAt: ago(60) };
    const step = (item: object, hasWork: boolean) =>
      itemStepOf({ ...washed, ...item }, hasWork, [], now);
    expect(itemStepOf({ itemStatus: S.QUEUED }, true)).toBe('before_work');
    expect(itemStepOf({ itemStatus: S.QUEUED }, false)).toBe('wash_queue');
    expect(itemStepOf({ itemStatus: S.WASHING }, false)).toBe('washing');
    expect(itemStepOf(washed, true)).toBe('after_work');
    // Vaqtsiz joy: qachon qurishi noma'lum, odam olguncha quriyapti.
    expect(step({ dryingLocation: 'A1' }, false)).toBe('drying');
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

  it('avval quriydi, keyin dazmol; vaqti to‘lgach navbatga o‘zi o‘tadi', () => {
    const curtain = {
      itemStatus: S.WASHED,
      washedAt: ago(60),
      dryingLocation: 'A1',
    };
    const wet = { ...curtain, dryReadyAt: ago(-60) };
    const dried = { ...curtain, dryReadyAt: ago(1) };
    const at = (item: object, hasWork: boolean, works: WorkRow[] = []) =>
      itemStepOf({ ...curtain, ...item }, hasWork, works, now);
    const iron = (doneAt: Date | null) => [
      { addonId: 'i', name: 'Dazmol', leg: 'after_wash', doneAt },
    ];
    expect(at(wet, true)).toBe('drying');
    expect(at(wet, false)).toBe('drying');
    expect(at(dried, true)).toBe('after_work');
    expect(at(dried, false)).toBe('pack_queue');
    // Dazmol erta boshlandi — qurigani shu bilan tasdiqlandi, orqaga qaytmaydi.
    expect(at(wet, true, iron(null))).toBe('after_work');
    expect(at(wet, false, iron(ago(5)))).toBe('pack_queue');
    expect(stepReadyAt(wet, 'pack', iron(ago(5)))).toEqual(ago(5));
    // Yuvishdan oldingi ish qurigan degani emas.
    expect(at(wet, true, [{ ...iron(ago(90))[0], leg: 'before_wash' }])).toBe(
      'drying',
    );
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
        (f) =>
          !/item-step\.util|item-works\.util|drying-ready\.util|workshop-pace\.util/.test(
            f,
          ),
      );
    const users = files.filter((f) =>
      /pendingWorkSql|workBegunSql|DRYING_NOW_SQL|isDryingNow|stuckLimit\(/.test(
        readFileSync(join(root, f), 'utf8'),
      ),
    );
    // Yangi ro'yxat yoki son — `ITEM_STEP_SQL` / `itemStepOf` / `itemDelay`.
    expect(users).toEqual([]);
  });
});
