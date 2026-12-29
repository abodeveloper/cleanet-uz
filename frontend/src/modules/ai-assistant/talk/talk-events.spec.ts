import { describe, expect, it } from 'vitest';
import {
  answered,
  newTalkMachine,
  pendingExchange,
  pendingLine,
  readUsage,
  reduceTalk,
  spokenAnswer,
  type TalkEffect,
  type TalkEvent,
  type TalkMachine,
} from './talk-events';

import { sayTsex, writeTsex } from './spoken-uzbek';

function play(events: TalkEvent[], from: TalkMachine = newTalkMachine()) {
  let m = from;
  const effects: TalkEffect[] = [];
  for (const e of events) {
    const r = reduceTalk(m, e);
    m = r.next;
    effects.push(...r.effects);
  }
  return { m, effects };
}
const say = (id: string, source: string, text: string): TalkEvent[] => [
  { event_type: 'output.transcript.start', transcript_id: id, source },
  {
    event_type: 'output.transcript.delta',
    transcript_id: id,
    text,
    transcription_type: 'final',
  },
  { event_type: 'output.transcript.stop', transcript_id: id },
];
const call = (id: string, question?: string): TalkEvent => ({
  event_type: 'function_call',
  call_id: id,
  name: 'ask_cleanet',
  arguments: { question },
});

describe('ovozda «sex», yozuvda «tsex»', () => {
  it('modelga «sex» ketadi, ekran va savolga «tsex» qaytadi', () => {
    expect(sayTsex('Tsexda 10 ta, tsexga 2 ta')).toBe('Sexda 10 ta, sexga 2 ta');
    expect(writeTsex('Sexda 10 ta, sexga')).toBe('Tsexda 10 ta, tsexga');
    expect(writeTsex(sayTsex('tsexdan tsexga'))).toBe('tsexdan tsexga');
    expect(writeTsex('tsexda, hisse')).toBe('tsexda, hisse');
    const { m, effects } = play([...say('1', 'user', 'Sexda nima gap?'), call('c', 'Sexda nima gap?')]);
    expect(effects).toEqual([expect.objectContaining({ question: 'Tsexda nima gap?' })]);
    expect(m.turn.called).toBe(true);
    const line = pendingLine(play(say('2', 'model', 'Hozir sexda')).m);
    expect(line.reply).toBe('Hozir tsexda');
  });
});

describe('jonli suhbat hodisalari', () => {
  it('savol → yordamchi → javob: holatlar tartibi', () => {
    const a = play([
      ...say('1', 'user', "Bugun qancha tushum bo'ldi?"),
      { event_type: 'output.audio.start' },
      ...say('2', 'model', 'Hozir qarayman'),
      call('c1', "Bugun qancha tushum bo'ldi?"),
    ]);
    expect(a.m.phase).toBe('speaking');
    expect(a.effects).toEqual([
      {
        type: 'call',
        callId: 'c1',
        name: 'ask_cleanet',
        question: "Bugun qancha tushum bo'ldi?",
      },
    ]);
    // Gapirib bo'ldi, javob hali yo'q — «Qarayapman».
    const b = play([{ event_type: 'output.audio.stop' }], a.m);
    expect(b.m.phase).toBe('thinking');
    expect(answered(b.m).phase).toBe('listening');
    // Yordamchi so'ralgan navbat tarixga ikkinchi marta yozilmaydi.
    expect(pendingExchange(b.m)).toEqual([]);
  });

  it('yordamchisiz savol-javob keyingi gapda tarixga yoziladi', () => {
    const { effects } = play([
      ...say('1', 'user', 'Buyurtmani och'),
      ...say('2', 'model', 'Qaysi mijozga?'),
      ...say('3', 'user', 'Dilnozaga'),
    ]);
    expect(effects).toEqual([
      { type: 'exchange', user: 'Buyurtmani och', reply: 'Qaysi mijozga?' },
    ]);
  });

  it('gapini bo‘lsa tinglashga qaytadi, ikki chaqiruv alohida sanaladi', () => {
    const { m } = play([
      call('c1', 'a'),
      call('c2', 'b'),
      { event_type: 'output.audio.start' },
      { event_type: 'output.interrupted' },
    ]);
    expect(m.phase).toBe('thinking');
    expect(answered(answered(m)).phase).toBe('listening');
  });

  it('oraliq matn olinmaydi, savolsiz chaqiruvda odamning gapi ketadi', () => {
    const { effects } = play([
      { event_type: 'output.transcript.start', transcript_id: '1', source: 'user' },
      { event_type: 'output.transcript.delta', transcript_id: '1', text: 'Bug', transcription_type: 'interim' },
      { event_type: 'output.transcript.delta', transcript_id: '1', text: 'Bugun nechta?', transcription_type: 'final' },
      call('c1'),
    ]);
    expect(effects[0]).toMatchObject({ question: 'Bugun nechta?' });
  });

  it('ekrandagi qator: yozuvga tushmagan gaplargina', () => {
    // Gapiryapti, matn yo'q — uch nuqta.
    const line = (events: TalkEvent[]) => pendingLine(play(events).m);
    expect(line([say('1', 'user', '')[0]])).toEqual({ hearing: true, user: '', reply: '' });
    // Yordamchisiz o'tgan gap darrov ko'rinadi.
    const chat = [...say('1', 'user', 'Rahmat'), ...say('2', 'model', 'Arzimaydi')];
    expect(line(chat)).toEqual({ hearing: false, user: 'Rahmat', reply: 'Arzimaydi' });
    // Yordamchi so'raldi — savol yozuvda turibdi, ikki marta chiqmasin.
    expect(line([...say('1', 'user', 'Tushum?'), call('c1'), ...say('2', 'model', 'Hozir')])).toEqual({
      hearing: false,
      user: '',
      reply: '',
    });
  });

  it('sarf: matn, ovoz va o‘ylash alohida', () => {
    expect(
      readUsage({
        input_tokens_by_modality: [
          { modality: 'text', tokens: 1213 },
          { modality: 'audio', tokens: 86 },
        ],
        output_tokens_by_modality: [
          { modality: 'text', tokens: 23 },
          { modality: 'audio', tokens: 115 },
        ],
        total_thought_tokens: 258,
      }),
    ).toEqual({ textIn: 1213, audioIn: 86, textOut: 281, audioOut: 115 });
    expect(readUsage(undefined)).toBeNull();
  });

  it('uzilish, tugash va xato', () => {
    expect(
      play([
        { event_type: 'interaction.requires_reconnection' },
        { event_type: 'error', error: { code: 'x', message: 'y' } },
        { event_type: 'interaction.completed' },
      ]).effects.map((e) => e.type),
    ).toEqual(['reconnect', 'error', 'ended']);
  });

  it('modelga belgilarsiz, qisqa matn ketadi', () => {
    const out = spokenAnswer(
      '## Tushum\n**12 450 000 so‘m**, [Buyurtma № 5](/orders/5)\n```openui\nroot = Card()\n```',
    );
    expect(out).toBe('Tushum\n12 450 000 so‘m, Buyurtma № 5');
    expect(spokenAnswer('a'.repeat(9000))).toHaveLength(2500);
    // Jadval ovozda o'qilmasin.
    expect(spokenAnswer('Uchta.\n\n| № | Kun |\n|---|---|\n| 1 | 9 |\n\nOxiri.')).toBe(
      'Uchta.\n\n(the table is on the screen)\n\nOxiri.',
    );
  });
});
