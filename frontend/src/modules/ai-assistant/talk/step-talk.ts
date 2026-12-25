import { aiAssistantApi } from '../api';
import type { TalkLevels, TalkLink, TalkListeners } from './talk-connection';
import type { TalkEvent } from './talk-events';

/**
 * ZAXIRA ovozli suhbat: gap → matn → yordamchi → ovoz. Google Live yopiq
 * bo'lsa ham (chegara, kalit, ulanish) gapirib so'rasa bo'ladi. Google
 * hodisalarining O'ZINI chiqaradi — do'kon va ekran farqni bilmaydi.
 */
export type StepPhrases = {
  /** Tasdiq kartasi bor: tugmani bosish kerakligi. */
  card: string;
  /** Javob uzun — qolgani ekranda. */
  more: string;
  failed: string;
};

/** Gap boshlandi deyish uchun ovoz shuncha davom etsin (taqillash emas). */
const START_MS = 180;
/** Shuncha jimlik — gap tugadi. Odamlar raqam o'ylab to'xtaydi, 0,6 s qisqa. */
const END_MS = 1100;
const MAX_MS = 45_000;
/** Jim turganda yozuv yangilanadi: gap oldidan uzun jimlik yuborilmasin. */
const IDLE_CUT_MS = 3_000;
const SPEAK_MAX = 320;

/**
 * Nutqni jimlikdan ajratish. Tsexda doimiy shovqin bor: chegara o'sha
 * shovqinga moslashadi, qotirilgan son esa mashina yonida doim «gap» derdi. Sof.
 */
export function createVad() {
  let floor = 0.02;
  let loudSince = 0;
  let quietSince = 0;
  let startedAt = 0;
  return {
    feed(level: number, now: number): 'start' | 'end' | null {
      const limit = Math.max(0.06, floor * 2.4);
      const loud = level > limit;
      if (!startedAt) {
        // Pastga tez, yuqoriga sekin: gapning o'zi shovqin deb olinmasin.
        floor += (level - floor) * (level < floor ? 0.2 : 0.01);
        if (!loud) loudSince = 0;
        else if (!loudSince) loudSince = now;
        if (loudSince && now - loudSince >= START_MS) {
          startedAt = now;
          quietSince = 0;
          return 'start';
        }
        return null;
      }
      if (loud) quietSince = 0;
      else if (!quietSince) quietSince = now;
      if ((quietSince && now - quietSince >= END_MS) || now - startedAt >= MAX_MS) {
        startedAt = 0;
        loudSince = 0;
        return 'end';
      }
      return null;
    },
    reset() {
      startedAt = 0;
      loudSince = 0;
      quietSince = 0;
    },
  };
}

/** Ovozda aytiladigan qismi: birinchi xulosa, to'lig'i ekranda. Sof. */
export function stepSpeech(
  answer: string,
  card: boolean,
  phrases: StepPhrases,
): string {
  const clean = answer
    .replace(/\(the table is on the screen\)/g, '')
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '')
    .trim();
  const first = clean.split(/\n\s*\n|\n/).map((x) => x.trim()).find(Boolean) ?? '';
  let said = first;
  if (first.length > SPEAK_MAX) {
    const cut = first.slice(0, SPEAK_MAX);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('; '));
    said = end > 80 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
  }
  const rest = clean.length > said.length + 40;
  return [said, card ? phrases.card : rest ? phrases.more : '']
    .filter(Boolean)
    .join(' ');
}

const mimeType = () =>
  ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(
    (t) => MediaRecorder.isTypeSupported(t),
  );

export class StepTalk implements TalkLink {
  private readonly audio = new Audio();
  private readonly ctx = new AudioContext();
  private readonly micMeter: AnalyserNode;
  private readonly voiceMeter: AnalyserNode;
  private readonly vad = createVad();
  private recorder: MediaRecorder | null = null;
  private recordedAt = 0;
  private timer = 0;
  private closed = false;
  /** Tinglayapti; yordamchi o'ylayotgan va gapirayotganda — yo'q. */
  private open_ = false;
  private n = 0;
  private url: string | null = null;

  private readonly mic: MediaStream;
  private readonly on: TalkListeners;
  private readonly opts: { locale: string; voice?: string; phrases: StepPhrases };

  constructor(
    mic: MediaStream,
    on: TalkListeners,
    opts: { locale: string; voice?: string; phrases: StepPhrases },
  ) {
    this.mic = mic;
    this.on = on;
    this.opts = opts;
    this.micMeter = this.node();
    this.ctx.createMediaStreamSource(mic).connect(this.micMeter);
    this.voiceMeter = this.node();
    const out = this.ctx.createMediaElementSource(this.audio);
    out.connect(this.voiceMeter);
    out.connect(this.ctx.destination);
    this.audio.onended = () => this.listen();
    this.audio.onerror = () => {
      if (this.url) this.listen();
    };
  }

  begin(): void {
    void this.ctx.resume().catch(() => undefined);
    this.listen();
    this.timer = window.setInterval(() => this.tick(), 50);
  }

  levels(): TalkLevels {
    return { mic: this.level(this.micMeter), voice: this.level(this.voiceMeter) };
  }

  mute(muted: boolean): void {
    for (const track of this.mic.getAudioTracks()) track.enabled = !muted;
    this.vad.reset();
  }

  resume(): void {
    void this.ctx.resume().catch(() => undefined);
    if (this.url && this.audio.paused) this.play();
  }

  /** Odam javobni eshitib bo'lmasdan yana gapirmoqchi. */
  interrupt(): void {
    if (!this.url) return;
    this.emit({ event_type: 'output.interrupted' });
    this.listen();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    window.clearInterval(this.timer);
    this.drop();
    this.silence();
    for (const track of this.mic.getTracks()) track.stop();
    void this.ctx.close().catch(() => undefined);
  }

  /** Karta natijasi — faqat jim tinglab turganda, odamning gapini bo'lmasdan. */
  tell(text: string): void {
    if (this.closed || !this.open_ || this.speaking) return;
    this.open_ = false;
    this.drop();
    void this.say(text);
  }

  /** Do'kondan faqat savol javobi keladi — Google'ga ketadigan o'sha shaklda. */
  send(event: TalkEvent): void {
    if (event.event_type !== 'function_result' || this.closed) return;
    const r = event.result as { answer?: string; confirmation_on_screen?: boolean };
    const { phrases } = this.opts;
    void this.say(
      event.is_error || !r?.answer
        ? phrases.failed
        : stepSpeech(r.answer, r.confirmation_on_screen === true, phrases),
    );
  }

  private emit(e: TalkEvent) {
    if (!this.closed) this.on.event(e);
  }

  private node(): AnalyserNode {
    const node = this.ctx.createAnalyser();
    node.fftSize = 512;
    return node;
  }

  private level(node: AnalyserNode): number {
    const buf = new Float32Array(node.fftSize);
    node.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    return Math.min(1, Math.sqrt(sum / buf.length) * 6);
  }

  private listen() {
    if (this.closed) return;
    this.silence();
    this.emit({ event_type: 'output.audio.stop' });
    this.vad.reset();
    this.open_ = true;
    this.record();
  }

  private record() {
    this.drop();
    const rec = new MediaRecorder(this.mic, {
      ...(mimeType() ? { mimeType: mimeType() } : {}),
      audioBitsPerSecond: 48_000,
    });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      // `drop` bilan to'xtatilgani — kerakmas jimlik.
      if (this.recorder === rec) {
        this.recorder = null;
        void this.heard(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
      }
    };
    this.recorder = rec;
    this.recordedAt = Date.now();
    rec.start();
  }

  private drop() {
    const rec = this.recorder;
    this.recorder = null;
    if (rec && rec.state !== 'inactive') rec.stop();
  }

  private speaking = false;
  private tick() {
    if (!this.open_ || this.closed) return;
    const now = Date.now();
    const turn = this.vad.feed(this.level(this.micMeter), now);
    if (turn === 'start') this.speaking = true;
    else if (turn === 'end') {
      this.speaking = false;
      this.open_ = false;
      this.recorder?.stop();
    } else if (!this.speaking && now - this.recordedAt > IDLE_CUT_MS) this.record();
  }

  private async heard(blob: Blob) {
    // Navbat shu yerda ochiladi: matn kelguncha ekranda odamning pufagi turadi.
    const transcript_id = `user${Date.now()}`;
    this.emit({ event_type: 'output.transcript.start', transcript_id, source: 'user' });
    this.emit({ event_type: 'steps.busy' });
    const text = await aiAssistantApi
      .transcribe(blob, this.opts.locale)
      .then((r) => r.text.trim())
      .catch(() => null);
    if (this.closed) return;
    this.said(transcript_id, text ?? '');
    if (text === null) return void this.say(this.opts.phrases.failed);
    if (!text) return this.listen();
    this.n += 1;
    this.emit({
      event_type: 'function_call',
      call_id: `s${this.n}`,
      name: 'ask_cleanet',
      arguments: { question: text },
    });
  }

  private said(transcript_id: string, text: string) {
    this.emit({
      event_type: 'output.transcript.delta',
      transcript_id,
      transcription_type: 'final',
      text,
    });
    this.emit({ event_type: 'output.transcript.stop', transcript_id });
  }

  private async say(text: string) {
    // Do'kon javobni yuborgach holatni «tinglayapman» qiladi — ovoz tayyor
    // bo'lguncha esa mikrofon yopiq. Navbat bo'shagach to'g'ri holat qo'yiladi.
    await Promise.resolve();
    const transcript_id = `model${Date.now()}`;
    this.emit({ event_type: 'output.transcript.start', transcript_id, source: 'model' });
    this.said(transcript_id, text);
    this.emit({ event_type: 'steps.busy' });
    const blob = await aiAssistantApi
      .speak(text, this.opts.locale, this.opts.voice)
      .catch(() => null);
    if (this.closed) return;
    // Ovoz chiqmasa ham javob ekranda — suhbat to'xtab qolmaydi.
    if (!blob) return this.listen();
    this.url = URL.createObjectURL(blob);
    this.audio.src = this.url;
    this.emit({ event_type: 'output.audio.start' });
    this.play();
  }

  private play() {
    void this.audio.play().then(
      () => this.on.blocked(false),
      (err: unknown) => {
        if ((err as { name?: string })?.name === 'NotAllowedError' && !this.closed)
          this.on.blocked(true);
      },
    );
  }

  private silence() {
    this.audio.pause();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
}
