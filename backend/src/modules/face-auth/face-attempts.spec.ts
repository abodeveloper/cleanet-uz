import sharp from 'sharp';
import { FaceAttemptsService } from './face-attempts.service';
import {
  FACE_ATTEMPT_PHOTOS_PER_DAY,
  assessIncidentRisk,
  attemptExplainedBySuccess,
  incidentExplainedBySuccess,
  moreSevereReason,
} from './face-rules';

/** Birlik vektor — `cosine` uchun qulay. */
const unit = (i: number, n = 4) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0));
const EMPLOYEE = unit(0);
const STRANGER = unit(1);

describe('Yuz hodisasi — qaror qoidalari (modelsiz)', () => {
  const passed = { challengeId: 'c2', embedding: EMPLOYEE };

  it('o‘sha sinov ichida o‘tgan bo‘lsa — xodimning o‘zi (spoof ham)', () => {
    for (const reason of ['face_mismatch', 'spoof', 'frames_mismatch']) {
      expect(
        attemptExplainedBySuccess(
          { reason, challengeId: 'c2', embeddings: [STRANGER] },
          passed,
        ),
      ).toBe(true);
    }
  });

  it('keyinroq kirgan yuz rad etilgan kadrdagi bilan bir odam — xodimning o‘zi', () => {
    expect(
      attemptExplainedBySuccess(
        { reason: 'face_mismatch', challengeId: 'c1', embeddings: [EMPLOYEE] },
        passed,
      ),
    ).toBe(true);
  });

  it('kadrdagi boshqa odam bo‘lsa — yopilmaydi', () => {
    expect(
      attemptExplainedBySuccess(
        { reason: 'face_mismatch', challengeId: 'c1', embeddings: [STRANGER] },
        passed,
      ),
    ).toBe(false);
  });

  it('ekrandagi rasm (spoof) boshqa sinovda — yuz mos bo‘lsa ham yopilmaydi', () => {
    // Ekrandagi rasm aynan xodimning yuzi — moslik hech narsani isbotlamaydi.
    expect(
      attemptExplainedBySuccess(
        { reason: 'spoof', challengeId: 'c1', embeddings: [EMPLOYEE] },
        passed,
      ),
    ).toBe(false);
  });

  it('izsiz urinish faqat o‘sha sinov bilan izohlanadi', () => {
    expect(
      attemptExplainedBySuccess(
        { reason: 'face_mismatch', challengeId: 'c1', embeddings: [] },
        passed,
      ),
    ).toBe(false);
  });

  it('hodisa faqat HAMMA urinishi izohlansa yopiladi', () => {
    const ok = { reason: 'face_mismatch', challengeId: 'c1', embeddings: [EMPLOYEE] };
    const bad = { reason: 'face_mismatch', challengeId: 'c1', embeddings: [STRANGER] };
    expect(incidentExplainedBySuccess([ok, ok], passed)).toBe(true);
    expect(incidentExplainedBySuccess([ok, bad], passed)).toBe(false);
    expect(incidentExplainedBySuccess([], passed)).toBe(false);
  });

  it('hodisada eng shubhali sabab qoladi', () => {
    expect(moreSevereReason('face_mismatch', 'spoof')).toBe('spoof');
    expect(moreSevereReason('spoof', 'face_mismatch')).toBe('spoof');
  });
});

describe('Yuz hodisasi — xavf darajasi (hukm emas)', () => {
  const base = { attempts: [], otherAccountsFromIp: 0, deviceSeenBefore: true };

  it('yuz umuman o‘xshamasa — yuqori xavf', () => {
    expect(
      assessIncidentRisk({ ...base, attempts: [{ reason: 'face_mismatch', similarity: 0.05 }] }),
    ).toEqual({ level: 'high', reasons: ['face_unlike'] });
  });

  it('chegara yaqinidagi o‘xshashlik (qorong‘i xodim) — oddiy', () => {
    expect(
      assessIncidentRisk({ ...base, attempts: [{ reason: 'face_mismatch', similarity: 0.32 }] }).level,
    ).toBe('normal');
  });

  it('tirik emas, lekin yuz xodimniki — ekrandagi rasm, yuqori xavf', () => {
    expect(
      assessIncidentRisk({ ...base, attempts: [{ reason: 'spoof', similarity: 0.7 }] }),
    ).toEqual({ level: 'high', reasons: ['photo_of_employee'] });
  });

  it('bir IP’dan boshqa akkauntlarga ham urinish — yuqori xavf', () => {
    expect(assessIncidentRisk({ ...base, otherAccountsFromIp: 2 }).reasons).toEqual([
      'many_accounts',
    ]);
  });

  it('notanish qurilma YOLG‘IZ yuqori xavf emas — faqat sabab', () => {
    expect(assessIncidentRisk({ ...base, deviceSeenBefore: false })).toEqual({
      level: 'normal',
      reasons: ['unknown_device'],
    });
  });

  it('kirish tarixi yo‘q bo‘lsa — «notanish» deb aytilmaydi', () => {
    expect(assessIncidentRisk({ ...base, deviceSeenBefore: null }).reasons).toEqual([]);
  });
});

/** Xotiradagi soxta jadvallar — servisning o'z mantig'i tekshiriladi. */
function makeService(
  opts: {
    photosToday?: number;
    failSave?: boolean;
    sessions?: { ipAddress: string | null; lastIp: string | null; userAgent: string | null }[];
  } = {},
) {
  type Row = Record<string, unknown> & { id: string };
  const incidents: Row[] = [];
  const attempts: Row[] = [];
  let seq = 0;
  const matches = (row: Row, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === 'object' && '_type' in v) {
        const op = v as { _type: string; _value: unknown };
        if (op._type === 'isNull') return row[k] == null;
        if (op._type === 'moreThan') return (row[k] as Date) > (op._value as Date);
        if (op._type === 'lessThan') return (row[k] as Date) < (op._value as Date);
        return true;
      }
      return row[k] === v;
    });

  const incidentRepo = {
    findOne: jest.fn(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(incidents.find((r) => matches(r, where)) ?? null),
    ),
    find: jest.fn(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(incidents.filter((r) => matches(r, where))),
    ),
    create: jest.fn((x: Record<string, unknown>) => ({ ...x })),
    save: jest.fn((x: Row) => {
      if (opts.failSave) return Promise.reject(new Error('db down'));
      if (!x.id) {
        x.id = `i${++seq}`;
        incidents.push(x);
      }
      return Promise.resolve(x);
    }),
    update: jest.fn((where: Record<string, unknown>, patch: Record<string, unknown>) => {
      const hit = incidents.filter((r) => matches(r, where));
      hit.forEach((r) => Object.assign(r, patch));
      return Promise.resolve({ affected: hit.length });
    }),
  };
  const attemptRepo = {
    count: jest.fn(() => Promise.resolve(opts.photosToday ?? 0)),
    create: jest.fn((x: Record<string, unknown>) => ({ ...x })),
    save: jest.fn((x: Row) => {
      x.id = `a${++seq}`;
      attempts.push(x);
      return Promise.resolve(x);
    }),
    update: jest.fn((where: Record<string, unknown>, patch: Record<string, unknown>) => {
      const hit = attempts.filter((r) => matches(r, where));
      hit.forEach((r) => Object.assign(r, patch));
      return Promise.resolve({ affected: hit.length });
    }),
    find: jest.fn(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(attempts.filter((r) => matches(r, where))),
    ),
    createQueryBuilder: jest.fn(() => {
      const p: Record<string, unknown> = {};
      const qb = {
        select: () => qb,
        addSelect: () => qb,
        where: (_: string, x: Record<string, unknown>) => (Object.assign(p, x), qb),
        andWhere: (_: string, x: Record<string, unknown>) => (Object.assign(p, x), qb),
        getMany: () =>
          Promise.resolve(attempts.filter((a) => a.incidentId === p.incidentId)),
        // COUNT(DISTINCT user_id): shu IP, boshqa akkaunt.
        getRawOne: () =>
          Promise.resolve({
            n: String(
              new Set(
                attempts
                  .filter((a) => a.ipAddress === p.ip && a.userId !== p.userId)
                  .map((a) => a.userId),
              ).size,
            ),
          }),
      };
      return qb;
    }),
  };
  const sessionRepo = {
    find: jest.fn(() => Promise.resolve(opts.sessions ?? [])),
  };
  const userRepo = {
    findOne: jest.fn(() =>
      Promise.resolve({ id: 'u1', fullName: 'Dilnoza', phone: '+998901112233' }),
    ),
  };
  const alert = { notifyFaceRejected: jest.fn().mockResolvedValue(undefined) };
  const service = new FaceAttemptsService(
    incidentRepo as never,
    attemptRepo as never,
    userRepo as never,
    sessionRepo as never,
    alert as never,
  );
  return { service, incidents, attempts, alert };
}

describe('FaceAttemptsService — hodisa', () => {
  const user = { id: 'u1', companyId: 'c1' };
  const meta = { ipAddress: '1.2.3.4', userAgent: 'test' };
  let frame: Buffer;
  beforeAll(async () => {
    frame = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: '#888' },
    })
      .jpeg()
      .toBuffer();
  });

  const reject = (
    over: Partial<{
      challengeId: string;
      reason: string;
      embedding: number[];
      finished: boolean;
      userId: string;
      similarity: number;
    }> = {},
  ) => ({
    user: over.userId ? { id: over.userId, companyId: 'c1' } : user,
    challenge: {
      id: over.challengeId ?? 'ch1',
      expiresAt: new Date(Date.now() + 120_000),
    },
    reason: over.reason ?? 'face_mismatch',
    similarity: over.similarity ?? 0.3,
    frames: { front: frame, action: frame },
    embeddings: {
      front: over.embedding ?? EMPLOYEE,
      action: over.embedding ?? EMPLOYEE,
    },
    meta,
    challengeFinished: over.finished ?? false,
  });

  it('urinishlar BITTA hodisaga birlashadi, kadrlar kichraytiriladi', async () => {
    const { service, incidents, attempts } = makeService();
    await service.recordRejection(reject());
    await service.recordRejection(reject({ reason: 'spoof' }));
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({ attemptCount: 2, reason: 'spoof' });
    expect(attempts).toHaveLength(2);
    const m = await sharp(attempts[0].frontPhoto as Buffer).metadata();
    expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(480);
  });

  it('sinov davom etsa xabar KETMAYDI, tugaganda bitta ketadi', async () => {
    const { service, alert } = makeService();
    await service.recordRejection(reject());
    expect(alert.notifyFaceRejected).not.toHaveBeenCalled();
    await service.recordRejection(reject({ finished: true }));
    await service.recordRejection(reject({ finished: true }));
    expect(alert.notifyFaceRejected).toHaveBeenCalledTimes(1);
  });

  it('o‘sha sinovda o‘tsa — xabarsiz yopiladi va kadrlar o‘chadi', async () => {
    const { service, incidents, attempts, alert } = makeService();
    await service.recordRejection(reject({ embedding: STRANGER }));
    await service.resolveOnSuccess('u1', 'ch1', EMPLOYEE);
    expect(incidents[0]).toMatchObject({
      status: 'employee',
      resolution: 'passed_same_challenge',
    });
    expect(attempts[0]).toMatchObject({
      frontPhoto: null,
      actionPhoto: null,
      frontEmbedding: null,
      hasPhotos: false,
    });
    await service.notifyDue();
    expect(alert.notifyFaceRejected).not.toHaveBeenCalled();
  });

  it('boshqa sinovda begona yuz bilan o‘tilsa — hodisa ochiq qoladi', async () => {
    const { service, incidents } = makeService();
    await service.recordRejection(reject({ embedding: STRANGER, finished: true }));
    await service.resolveOnSuccess('u1', 'ch9', EMPLOYEE);
    expect(incidents[0].status).toBe('open');
  });

  it('kunlik chegaradan keyin urinish RASMSIZ yoziladi', async () => {
    const { service, attempts } = makeService({ photosToday: FACE_ATTEMPT_PHOTOS_PER_DAY });
    await service.recordRejection(reject());
    expect(attempts[0]).toMatchObject({ hasPhotos: false, frontPhoto: null });
  });

  it('saqlash yiqilsa kirish oqimi buzilmaydi', async () => {
    const { service } = makeService({ failSave: true });
    await expect(service.recordRejection(reject())).resolves.toBeUndefined();
  });

  it('rahbar «Xodimning o‘zi» desa kadrlar o‘chadi, «Begona» — qoladi', async () => {
    const a = makeService();
    await a.service.recordRejection(reject({ finished: true }));
    jest.spyOn(a.service, 'detail').mockResolvedValue({} as never);
    await a.service.resolve('c1', 'i1', 'employee', 'admin');
    expect(a.incidents[0]).toMatchObject({ status: 'employee', resolvedById: 'admin' });
    expect(a.attempts[0].hasPhotos).toBe(false);

    const b = makeService();
    await b.service.recordRejection(reject({ finished: true }));
    jest.spyOn(b.service, 'detail').mockResolvedValue({} as never);
    await b.service.resolve('c1', 'i1', 'intruder', 'admin');
    expect(b.incidents[0].status).toBe('intruder');
    expect(b.attempts[0].hasPhotos).toBe(true);
  });

  it('bir IP’dan ikkinchi akkauntga urinilsa — hodisa yuqori xavf, xabarda sabab', async () => {
    const { service, incidents, alert } = makeService();
    await service.recordRejection(reject({ userId: 'u1' }));
    await service.recordRejection(reject({ userId: 'u2', finished: true }));
    const second = incidents.find((i) => i.userId === 'u2')!;
    expect(second).toMatchObject({ riskLevel: 'high', riskReasons: ['many_accounts'] });
    expect(alert.notifyFaceRejected).toHaveBeenCalledWith(
      expect.objectContaining({ risk: { level: 'high', reasons: ['many_accounts'] } }),
    );
  });

  it('akkauntga shu IP’dan kirilgan bo‘lsa — qurilma notanish emas', async () => {
    const { service, incidents } = makeService({
      sessions: [{ ipAddress: '1.2.3.4', lastIp: null, userAgent: null }],
    });
    await service.recordRejection(reject());
    expect(incidents[0]).toMatchObject({ riskLevel: 'normal', riskReasons: [] });
  });

  it('kirish tarixi bor-u, bu qurilma va IP notanish — sabab yoziladi', async () => {
    const { service, incidents } = makeService({
      sessions: [{ ipAddress: '9.9.9.9', lastIp: null, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/129.0' }],
    });
    await service.recordRejection(reject());
    expect(incidents[0].riskReasons).toEqual(['unknown_device']);
  });
});
