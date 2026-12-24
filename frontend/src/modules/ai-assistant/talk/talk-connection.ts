import type { TalkEvent } from './talk-events';

/**
 * Brauzer ↔ Google Live ulanishi (WebRTC). SDK (`@google/genai`) olinmadi:
 * ulanish — bitta POST va bitta ma'lumot kanali, buning uchun yangi paket
 * kerak emas. Kalit bu yerda yo'q: server bergan qisqa token bilan ulanadi.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta/interactions';
/** «Ajraldim» xabari kanaldan chiqib ulgurishi uchun. */
const DETACH_MS = 250;
const OPEN_TIMEOUT_MS = 15_000;
/** Google manzili ochiq — to‘liq yig‘ilgan nomzodlar shart emas, uzoq kutilmaydi. */
const ICE_WAIT_MS = 400;

export type TalkLevels = { mic: number; voice: number };

type TalkListeners = {
  event: (e: TalkEvent) => void;
  /** Aloqa uzildi (biz yopmagan holda). */
  lost: () => void;
};

export class TalkConnection {
  private pc: RTCPeerConnection | null = null;
  private out: RTCDataChannel | null = null;
  private readonly audio = new Audio();
  private ctx: AudioContext | null = null;
  private micMeter: AnalyserNode | null = null;
  private voiceMeter: AnalyserNode | null = null;
  private closed = false;

  private readonly mic: MediaStream;
  private readonly on: TalkListeners;

  constructor(mic: MediaStream, on: TalkListeners) {
    this.mic = mic;
    this.on = on;
    this.audio.autoplay = true;
    try {
      this.ctx = new AudioContext();
      this.micMeter = this.meter(mic);
    } catch {
      /* to'lqin — bezak, usiz ham suhbat ishlaydi */
    }
  }

  async open(interactionId: string, token: string): Promise<void> {
    await this.dropPeer();
    if (this.closed) return;
    const pc = new RTCPeerConnection();
    this.pc = pc;
    for (const track of this.mic.getAudioTracks()) pc.addTrack(track, this.mic);
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      this.audio.srcObject = stream;
      void this.audio.play().catch(() => undefined);
      if (this.ctx) this.voiceMeter = this.meter(stream);
    };
    const channel = pc.createDataChannel('events');
    this.out = channel;
    const read = (m: MessageEvent) => void this.read(m.data);
    channel.onmessage = read;
    // Google hodisalarni O'ZI ochgan kanaldan yuboradi, biznikidan emas.
    pc.ondatachannel = (e) => {
      e.channel.onmessage = read;
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc || this.closed) return;
      if (pc.connectionState === 'failed') this.on.lost();
    };

    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    const res = await fetch(
      `${BASE}/${encodeURIComponent(interactionId)}:webrtc?auth_token=${encodeURIComponent(token)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offer_sdp: pc.localDescription?.sdp }),
        signal: AbortSignal.timeout(OPEN_TIMEOUT_MS),
      },
    );
    const body = (await res.json().catch(() => null)) as {
      answer_sdp?: string;
    } | null;
    if (!res.ok || !body?.answer_sdp) throw new Error('talk_connect_failed');
    if (this.closed) return;
    await pc.setRemoteDescription({ type: 'answer', sdp: body.answer_sdp });
    await opened(channel);
  }

  send(event: TalkEvent): void {
    if (this.out?.readyState === 'open') this.out.send(JSON.stringify(event));
  }

  mute(muted: boolean): void {
    for (const track of this.mic.getAudioTracks()) track.enabled = !muted;
  }

  /** 0…1 — to'lqin uchun. */
  levels(): TalkLevels {
    return { mic: loudness(this.micMeter), voice: loudness(this.voiceMeter) };
  }

  close(): void {
    if (this.closed) return;
    this.send({ event_type: 'interaction.complete' });
    this.closed = true;
    for (const track of this.mic.getTracks()) track.stop();
    this.audio.pause();
    this.audio.srcObject = null;
    void this.ctx?.close().catch(() => undefined);
    // «Tugadi» xabari kanaldan chiqib ulgursin.
    const pc = this.pc;
    window.setTimeout(() => pc?.close(), 250);
  }

  /**
   * Eski ulanish avval AJRATILADI: Google bitta suhbatga bitta mijozni qabul
   * qiladi va shusiz yangisini «another client is already connected» deb rad
   * etadi. Suhbatning o'zi tirik qoladi (`complete` emas, `disconnect`).
   */
  private async dropPeer(): Promise<void> {
    const old = this.pc;
    if (!old) return;
    this.send({ event_type: 'interaction.disconnect' });
    this.pc = null;
    this.out = null;
    await new Promise((r) => window.setTimeout(r, DETACH_MS));
    old.close();
  }

  private meter(stream: MediaStream): AnalyserNode {
    const node = this.ctx!.createAnalyser();
    node.fftSize = 512;
    this.ctx!.createMediaStreamSource(stream).connect(node);
    return node;
  }

  private async read(data: unknown): Promise<void> {
    try {
      const text =
        typeof data === 'string'
          ? data
          : data instanceof Blob
            ? await data.text()
            : new TextDecoder().decode(data as ArrayBuffer);
      if (!this.closed) this.on.event(JSON.parse(text) as TalkEvent);
    } catch {
      /* buzilgan xabar — tashlanadi */
    }
  }
}

function loudness(node: AnalyserNode | null): number {
  if (!node) return 0;
  const buf = new Float32Array(node.fftSize);
  node.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += v * v;
  return Math.min(1, Math.sqrt(sum / buf.length) * 6);
}

function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ICE_WAIT_MS);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState !== 'complete') return;
      window.clearTimeout(timer);
      resolve();
    });
  });
}

function opened(channel: RTCDataChannel): Promise<void> {
  if (channel.readyState === 'open') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error('talk_connect_failed')),
      OPEN_TIMEOUT_MS,
    );
    channel.addEventListener('open', () => {
      window.clearTimeout(timer);
      resolve();
    });
  });
}

/** Brauzer jonli suhbatni qo'llaydimi. */
export function talkSupported(): boolean {
  return (
    typeof RTCPeerConnection !== 'undefined' &&
    typeof navigator?.mediaDevices?.getUserMedia === 'function'
  );
}
