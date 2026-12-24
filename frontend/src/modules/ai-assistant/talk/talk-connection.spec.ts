import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TalkConnection } from './talk-connection';

class Channel extends EventTarget {
  readyState = 'connecting';
  sent: string[] = [];
  onmessage: unknown = null;
  send(x: string) {
    this.sent.push(x);
  }
  open() {
    this.readyState = 'open';
    this.dispatchEvent(new Event('open'));
  }
}
class Peer extends EventTarget {
  static all: Peer[] = [];
  channel = new Channel();
  connectionState = 'new';
  iceGatheringState = 'complete';
  localDescription = { sdp: 'x' };
  onconnectionstatechange: (() => void) | null = null;
  constructor() {
    super();
    Peer.all.push(this);
  }
  addTrack() {}
  createDataChannel() {
    return this.channel;
  }
  createOffer() {
    return Promise.resolve({});
  }
  setLocalDescription() {
    return Promise.resolve();
  }
  setRemoteDescription() {
    this.channel.open();
    return Promise.resolve();
  }
  close() {
    this.channel.readyState = 'closed';
  }
  state(s: string) {
    this.connectionState = s;
    this.onconnectionstatechange?.();
  }
}
let refuse: Error | null = null;
class FakeAudio {
  autoplay = false;
  srcObject: unknown = null;
  play() {
    return refuse ? Promise.reject(refuse) : Promise.resolve();
  }
  pause() {}
}
const mic = { getAudioTracks: () => [], getTracks: () => [] } as unknown as MediaStream;
const result = { event_type: 'function_result', call_id: '1' };

describe('jonli ulanish', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Peer.all = [];
    refuse = null;
    vi.stubGlobal('RTCPeerConnection', Peer);
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('fetch', () =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ answer_sdp: 'y' }) }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const make = () => {
    const on = { event: vi.fn(), lost: vi.fn(), blocked: vi.fn() };
    return { on, link: new TalkConnection(mic, on) };
  };
  const connect = async (link: TalkConnection) => {
    const p = link.open('i', 't');
    await vi.advanceTimersByTimeAsync(500);
    await p;
  };

  it('uzilgan paytdagi savol javobi qayta ulangach BIR MARTA yetib boradi', async () => {
    const { link } = make();
    await connect(link);
    Peer.all[0].close();
    link.send(result);
    link.send({ event_type: 'interaction.disconnect' });
    await connect(link);
    expect(Peer.all[1].channel.sent).toEqual([JSON.stringify(result)]);
    await connect(link);
    expect(Peer.all[2].channel.sent).toEqual([]);
  });

  it('uzilish 4 soniyada seziladi, tiklansa — tegilmaydi', async () => {
    const { link, on } = make();
    await connect(link);
    const pc = Peer.all[0];
    pc.state('disconnected');
    await vi.advanceTimersByTimeAsync(3000);
    pc.state('connected');
    await vi.advanceTimersByTimeAsync(5000);
    expect(on.lost).not.toHaveBeenCalled();
    pc.state('disconnected');
    await vi.advanceTimersByTimeAsync(4100);
    expect(on.lost).toHaveBeenCalledTimes(1);
    pc.state('disconnected');
    link.close();
    await vi.advanceTimersByTimeAsync(5000);
    expect(on.lost).toHaveBeenCalledTimes(1);
  });

  it('brauzer ovozni to‘ssa — aytiladi; oqim almashishi — taqiq emas', async () => {
    const { link, on } = make();
    refuse = Object.assign(new Error('x'), { name: 'AbortError' });
    link.resume();
    await vi.advanceTimersByTimeAsync(1);
    expect(on.blocked).not.toHaveBeenCalled();
    refuse = Object.assign(new Error('x'), { name: 'NotAllowedError' });
    link.resume();
    await vi.advanceTimersByTimeAsync(1);
    expect(on.blocked).toHaveBeenLastCalledWith(true);
    refuse = null;
    link.resume();
    await vi.advanceTimersByTimeAsync(1);
    expect(on.blocked).toHaveBeenLastCalledWith(false);
  });
});
