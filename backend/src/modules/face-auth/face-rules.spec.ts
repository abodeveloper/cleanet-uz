import { headPose, l2normalize, type Landmarks } from './face-geometry';
import {
  expectedYawSign,
  FACE_MATCH_THRESHOLD,
  identifyFace,
  isSecurityReject,
  judgeChallenge,
  judgeEnrollment,
  judgePresence,
  type FrameAnalysis,
} from './face-rules';

/** `seed` yo'nalishidagi birlik vektor — «odam» o'rnida. */
function person(seed: number): number[] {
  return l2normalize(
    Array.from({ length: 128 }, (_, i) => Math.sin(seed * (i + 1))),
  );
}

const me = person(1);
const stranger = person(7);

function frame(over: Partial<FrameAnalysis> = {}): FrameAnalysis {
  return {
    faceCount: 1,
    faceSize: 200,
    liveness: 0.95,
    embedding: me,
    yaw: 0,
    ...over,
  };
}

function judge(over: {
  front?: Partial<FrameAnalysis>;
  action?: Partial<FrameAnalysis>;
  challenge?: 'turn_left' | 'turn_right';
  enrolled?: number[];
}) {
  const challenge = over.challenge ?? 'turn_left';
  return judgeChallenge({
    front: frame(over.front),
    action: frame({ yaw: 0.3 * expectedYawSign(challenge), ...over.action }),
    challenge,
    enrolled: over.enrolled ?? me,
  });
}

describe('Yuz orqali kirish — sinov hukmi', () => {
  it('o‘z yuzi, buyruq bajarilgan — o‘tadi', () => {
    expect(judge({})).toMatchObject({ ok: true });
    expect(judge({ challenge: 'turn_right' })).toMatchObject({ ok: true });
  });

  it('begona yuz — rad etiladi', () => {
    expect(judge({ enrolled: stranger })).toMatchObject({
      ok: false,
      reason: 'face_mismatch',
    });
  });

  it('chegara OpenCV tavsiyasidan (0.363) yumshoq emas', () => {
    expect(FACE_MATCH_THRESHOLD).toBeGreaterThanOrEqual(0.363);
  });

  it('teskari tomonga burilgan — buyruq bajarilmagan', () => {
    // Oldindan yozilgan video to'g'ri yo'nalishni bilmaydi.
    expect(judge({ action: { yaw: -0.3 } })).toMatchObject({
      ok: false,
      reason: 'action_not_done',
    });
    expect(
      judge({ challenge: 'turn_right', action: { yaw: 0.3 } }),
    ).toMatchObject({
      ok: false,
      reason: 'action_not_done',
    });
  });

  it('burilmagan (ikki marta bir xil kadr) — buyruq bajarilmagan', () => {
    expect(judge({ action: { yaw: 0 } })).toMatchObject({
      ok: false,
      reason: 'action_not_done',
    });
  });

  it('ikkinchi kadrda boshqa odam — kadrlar mos emas', () => {
    expect(judge({ action: { embedding: stranger } })).toMatchObject({
      ok: false,
      reason: 'frames_mismatch',
    });
  });

  it('ekrandagi rasm (tiriklik past) — rad etiladi', () => {
    expect(judge({ front: { liveness: 0.2 } })).toMatchObject({
      ok: false,
      reason: 'spoof',
    });
  });

  it('sifat sababi xavfsizlik sababidan OLDIN aytiladi', () => {
    // Qorong'i xonadagi haqiqiy xodim «begona yuz» deb xabar qilinmasin.
    const bad = { enrolled: stranger, front: { liveness: 0.1 } };
    expect(
      judge({ ...bad, front: { ...bad.front, faceCount: 0 } }),
    ).toMatchObject({
      reason: 'no_face',
    });
    expect(judge({ ...bad, action: { faceCount: 2 } })).toMatchObject({
      reason: 'multiple_faces',
    });
    expect(
      judge({ ...bad, front: { ...bad.front, faceSize: 40 } }),
    ).toMatchObject({
      reason: 'face_too_small',
    });
    expect(judge({ ...bad, front: { ...bad.front, yaw: 0.2 } })).toMatchObject({
      reason: 'not_frontal',
    });
  });

  it('signal faqat xavfsizlik sababida beriladi', () => {
    expect(isSecurityReject('face_mismatch')).toBe(true);
    expect(isSecurityReject('spoof')).toBe(true);
    expect(isSecurityReject('frames_mismatch')).toBe(true);
    for (const r of [
      'no_face',
      'multiple_faces',
      'face_too_small',
      'not_frontal',
      'action_not_done',
    ] as const) {
      expect(isSecurityReject(r)).toBe(false);
    }
  });
});

describe('Yuzni kiritish hukmi', () => {
  it('to‘g‘ri qaragan bitta yuz qabul qilinadi', () => {
    expect(judgeEnrollment(frame())).toEqual({ ok: true });
  });

  it('yon qaragan, kichik yoki bir nechta yuz rad etiladi', () => {
    expect(judgeEnrollment(frame({ yaw: 0.3 }))).toMatchObject({
      reason: 'not_frontal',
    });
    expect(judgeEnrollment(frame({ faceSize: 50 }))).toMatchObject({
      reason: 'face_too_small',
    });
    expect(judgeEnrollment(frame({ faceCount: 3 }))).toMatchObject({
      reason: 'multiple_faces',
    });
    expect(judgeEnrollment(frame({ faceCount: 0 }))).toMatchObject({
      reason: 'no_face',
    });
  });
});

describe('Bosh holati va buyruq yo‘nalishi', () => {
  // Rasmda: o'ng ko'z chapda (x=40), chap ko'z o'ngda (x=80).
  const face = (noseX: number): Landmarks => [
    [40, 50],
    [80, 50],
    [noseX, 70],
    [45, 90],
    [75, 90],
  ];

  it('to‘g‘ri qaragan yuzda yaw nolga yaqin', () => {
    expect(headPose(face(60)).yaw).toBeCloseTo(0);
  });

  it('odam O‘Z chapiga burilsa burun rasmda o‘ngga siljiydi — «chapga» musbat', () => {
    expect(headPose(face(72)).yaw).toBeGreaterThan(0);
    expect(expectedYawSign('turn_left')).toBe(1);
    expect(expectedYawSign('turn_right')).toBe(-1);
  });
});

describe('Davomat qurilmasi — rasm/ekran bilan aldash', () => {
  const staff = [
    { userId: 'me', embedding: me },
    { userId: 'other', embedding: stranger },
  ];

  it('tirik odam — tanilib o‘tadi', () => {
    expect(identifyFace(frame(), staff)).toMatchObject({ ok: true, userId: 'me' });
    expect(judgePresence(frame(), me)).toMatchObject({ ok: true });
  });

  it('xodimning SURATI yoki ekrandagi rasmi (tiriklik past) — tanilmaydi', () => {
    // Yuz aynan xodimniki bo'lsa ham: tiriklik tekshiruvi yuz solishtirishdan OLDIN.
    expect(identifyFace(frame({ liveness: 0.2 }), staff)).toEqual({
      ok: false,
      reason: 'spoof',
    });
    expect(judgePresence(frame({ liveness: 0.2 }), me)).toEqual({
      ok: false,
      reason: 'spoof',
    });
  });

  it('ismni tanlab surat ko‘rsatish — xavfsizlik urinishi sifatida yoziladi', () => {
    const verdict = judgePresence(frame({ liveness: 0.2 }), me);
    expect(verdict.ok === false && isSecurityReject(verdict.reason)).toBe(true);
  });
});
