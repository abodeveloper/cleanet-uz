import { createHmac } from 'node:crypto';
import { CallDirection, CallStatus } from '../../../common/enums';
import type { RawWebhookRequest } from './telephony-provider.interface';
import { ZadarmaProvider } from './zadarma.provider';

const SECRET = 'test-secret';
const CREDENTIALS = { apiKey: 'test-key', apiSecret: SECRET };

/**
 * Zadarma webhook imzosini takrorlaydi — haqiqiy trafikdan aniqlangan sxema:
 * tanlangan maydonlar QIYMATI ketma-ket ulanadi (kalit nomlarisiz,
 * ajratuvchisiz), so'ng `base64( hex( hmac_sha1(...) ) )`.
 */
function signFields(body: Record<string, string>, fields: string[]): string {
  const message = fields.map((f) => body[f] ?? '').join('');
  const hex = createHmac('sha1', SECRET).update(message).digest('hex');
  return Buffer.from(hex).toString('base64');
}

function request(
  body: Record<string, string>,
  overrides: Partial<RawWebhookRequest> = {},
): RawWebhookRequest {
  return {
    headers: {},
    body,
    query: {},
    path: '/telephony/webhook/tok',
    ...overrides,
  };
}

describe('ZadarmaProvider', () => {
  let provider: ZadarmaProvider;

  beforeEach(() => {
    provider = new ZadarmaProvider();
  });

  describe('resolveChallenge', () => {
    it("query'dagi zd_echo qiymatini qaytaradi", () => {
      const result = provider.resolveChallenge(
        request({}, { query: { zd_echo: 'abc123' } }),
      );
      expect(result).toEqual({ challenge: 'abc123' });
    });

    it('oddiy hodisada null qaytaradi', () => {
      expect(
        provider.resolveChallenge(request({ event: 'NOTIFY_START' })),
      ).toBeNull();
    });
  });

  describe('verifySignature', () => {
    /**
     * Quyidagi uch payload va ular uchun imzolanadigan maydonlar haqiqiy
     * Zadarma trafigidan olingan (100 -> 101 qo'ng'irog'i).
     */
    const ANSWER = {
      event: 'NOTIFY_ANSWER',
      pbx_call_id: 'out_cb2a37657874dbcb6f1fe97f45753d60be8ddecf',
      caller_id: '100',
      destination: '101',
      internal: '101',
      calltype: 'normal',
      call_start: '2026-08-13 13:14:14',
    };
    const OUT_START = {
      event: 'NOTIFY_OUT_START',
      pbx_call_id: 'out_0f81ae6f1743c7d0',
      caller_id: '100',
      destination: '101',
      internal: '100',
      call_start: '2026-08-13 13:10:38',
    };
    const RECORD = {
      event: 'NOTIFY_RECORD',
      pbx_call_id: 'out_cb2a37657874dbcb6f1fe97f45753d60be8ddecf',
      call_id_with_rec: '1786608854.49930',
    };

    it('NOTIFY_ANSWER — caller_id + internal + call_start', () => {
      const req = request(ANSWER, {
        headers: {
          signature: signFields(ANSWER, [
            'caller_id',
            'internal',
            'call_start',
          ]),
        },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(true);
    });

    it('NOTIFY_ANSWER — caller_id + destination + call_start (rasmiy)', () => {
      const req = request(ANSWER, {
        headers: {
          signature: signFields(ANSWER, [
            'caller_id',
            'destination',
            'call_start',
          ]),
        },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(true);
    });

    it('NOTIFY_OUT_START — internal + destination + call_start', () => {
      const req = request(OUT_START, {
        headers: {
          signature: signFields(OUT_START, [
            'internal',
            'destination',
            'call_start',
          ]),
        },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(true);
    });

    it('NOTIFY_RECORD — pbx_call_id + call_id_with_rec', () => {
      const req = request(RECORD, {
        headers: {
          signature: signFields(RECORD, ['pbx_call_id', 'call_id_with_rec']),
        },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(true);
    });

    /**
     * Ba'zi hisoblarda `NOTIFY_OUT_END` da `call_start` bo'lmaydi. Yagona
     * qoidaga tayanish barcha chiquvchi qo'ng'iroqlarni 401 bilan rad etib,
     * ularni bazaga umuman kiritmasdi.
     */
    it("NOTIFY_OUT_END — call_start'siz zaxira qoidasi ham qabul qilinadi", () => {
      const body = {
        event: 'NOTIFY_OUT_END',
        pbx_call_id: 'out_2',
        internal: '100',
        destination: '998901234567',
        disposition: 'answered',
        duration: '31',
      };
      const req = request(body, {
        headers: { signature: signFields(body, ['internal', 'destination']) },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(true);
    });

    it("authorization sarlavhasidagi 'key:signature' shaklini qabul qiladi", () => {
      const req = request(RECORD, {
        headers: {
          authorization: `test-key:${signFields(RECORD, [
            'pbx_call_id',
            'call_id_with_rec',
          ])}`,
        },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(true);
    });

    it("imzo base64(hex) shaklida — xom baytlarning base64'i emas", () => {
      const decoded = Buffer.from(
        signFields(RECORD, ['pbx_call_id', 'call_id_with_rec']),
        'base64',
      ).toString();
      expect(decoded).toMatch(/^[0-9a-f]{40}$/);
    });

    it("butun tana ustidan imzo qabul qilinmaydi (eski, noto'g'ri qoida)", () => {
      const allFields = Object.keys(RECORD);
      const req = request(RECORD, {
        headers: { signature: signFields(RECORD, allFields) },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(false);
    });

    it('soxta imzoni rad etadi', () => {
      const req = request(RECORD, { headers: { signature: 'yolgon' } });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(false);
    });

    it("imzo umuman bo'lmasa rad etadi", () => {
      expect(provider.verifySignature(request(RECORD), CREDENTIALS)).toBe(
        false,
      );
    });

    it("boshqa maxfiy kalit bilan imzolangan so'rovni rad etadi", () => {
      const req = request(RECORD, {
        headers: {
          signature: signFields(RECORD, ['pbx_call_id', 'call_id_with_rec']),
        },
      });
      expect(
        provider.verifySignature(req, { apiKey: 'k', apiSecret: 'boshqa' }),
      ).toBe(false);
    });

    it("noma'lum hodisani rad etadi", () => {
      const body = { event: 'NOTIFY_UNKNOWN', pbx_call_id: 'x' };
      const req = request(body, {
        headers: { signature: signFields(body, ['pbx_call_id']) },
      });
      expect(provider.verifySignature(req, CREDENTIALS)).toBe(false);
    });
  });

  describe('parseEvent', () => {
    it('NOTIFY_START — kiruvchi qo‘ng‘iroq', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_START',
          pbx_call_id: 'call-1',
          caller_id: '998901234567',
          called_did: '998781234567',
          call_start: '2026-08-13 10:15:00',
        }),
      );

      expect(event).toMatchObject({
        type: 'start',
        externalId: 'call-1',
        direction: CallDirection.INCOMING,
        status: CallStatus.RINGING,
        callerNumber: '998901234567',
        calleeNumber: '998781234567',
      });
      expect(event?.occurredAt.toISOString()).toContain('2026-08-13');
    });

    it('NOTIFY_INTERNAL — ichki qo‘ng‘iroq (raqamsiz ham test qilinadi)', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_INTERNAL',
          pbx_call_id: 'call-2',
          caller_id: '101',
          called_did: '102',
          internal: '102',
        }),
      );

      // `internalExtension` — qo'ng'iroq KIMGA tegishli, ya'ni uni boshlagan
      // xodim. Chaqirilgan raqam `calleeNumber` da qoladi.
      expect(event).toMatchObject({
        type: 'start',
        direction: CallDirection.INTERNAL,
        callerNumber: '101',
        calleeNumber: '102',
        internalExtension: '101',
      });
    });

    // Quyidagi payload haqiqiy qo'ng'iroqdan olingan (100 -> 101).
    it('NOTIFY_ANSWER — ichki qo‘ng‘iroq chiquvchi deb belgilanmaydi', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_ANSWER',
          pbx_call_id: 'out_cb2a37657874dbcb6f1fe97f45753d60be8ddecf',
          caller_id: '100',
          destination: '101',
          internal: '101',
          calltype: 'normal',
          call_start: '2026-08-13 13:14:14',
        }),
      );

      // Zadarma `internal` da JAVOB BERGAN raqamni yuboradi, biz esa
      // qo'ng'iroqni boshlagan xodimni saqlaymiz — aks holda bitta qo'ng'iroq
      // qaysi hodisa avval kelganiga qarab goh 100 ga, goh 101 ga yozilardi.
      expect(event).toMatchObject({
        type: 'answer',
        direction: CallDirection.INTERNAL,
        status: CallStatus.ANSWERED,
        internalExtension: '100',
      });
    });

    it('NOTIFY_ANSWER — tashqi raqamdan kelsa chiquvchi emas', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_ANSWER',
          pbx_call_id: 'call-a1',
          caller_id: '998901234567',
          called_did: '998781234567',
          internal: '101',
        }),
      );

      expect(event?.direction).toBe(CallDirection.INCOMING);
    });

    it('NOTIFY_END — javob berilgan, davomiylik bilan', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_END',
          pbx_call_id: 'call-3',
          caller_id: '998901234567',
          called_did: '998781234567',
          internal: '101',
          duration: '42',
          disposition: 'answered',
          call_id_with_rec: 'rec-3',
        }),
      );

      expect(event).toMatchObject({
        type: 'end',
        status: CallStatus.ANSWERED,
        durationSec: 42,
        recordingId: 'rec-3',
        isRecorded: true,
      });
    });

    it('NOTIFY_END — is_recorded=1 lekin call_id_with_rec yo‘q (tashqi)', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_END',
          pbx_call_id: 'in_abc123',
          caller_id: '998901234567',
          called_did: '998781234567',
          internal: '101',
          duration: '30',
          disposition: 'answered',
          is_recorded: '1',
        }),
      );

      expect(event).toMatchObject({
        type: 'end',
        recordingId: null,
        isRecorded: true,
      });
    });

    it("NOTIFY_END — javobsiz qo'ng'iroq MISSED bo'ladi", () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_END',
          pbx_call_id: 'call-4',
          caller_id: '998901234567',
          disposition: 'no answer',
          duration: '0',
        }),
      );

      expect(event?.status).toBe(CallStatus.MISSED);
      expect(event?.durationSec).toBe(0);
    });

    // Haqiqiy 100 -> 101 qo'ng'irog'ida Zadarma NOTIFY_OUT_START yuborgan va
    // caller_id ni `0` qilib qo'ygan — qo'ng'iroq qilgan raqam `internal` da.
    it('NOTIFY_OUT_START — caller_id=0 bo‘lsa internal raqam olinadi', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_START',
          pbx_call_id: 'out_06991925cc67648a139e431e1b4b641b71fe2ecc',
          caller_id: '0',
          internal: '100',
          destination: '101',
          calltype: 'normal',
          call_start: '2026-08-13 14:06:25',
        }),
      );

      expect(event).toMatchObject({
        direction: CallDirection.INTERNAL,
        callerNumber: '100',
        calleeNumber: '101',
        internalExtension: '100',
      });
    });

    it('NOTIFY_OUT_END — tashqi raqamga chiquvchi, is_recorded=1', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_END',
          pbx_call_id: 'out_1',
          caller_id: '0',
          internal: '100',
          destination: '998901234567',
          duration: '25',
          disposition: 'answered',
          is_recorded: '1',
        }),
      );

      expect(event).toMatchObject({
        direction: CallDirection.OUTGOING,
        isRecorded: true,
        recordingId: null,
      });
    });

    it('NOTIFY_OUT_START — tashqi raqamga bo‘lsa OUTGOING', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_START',
          pbx_call_id: 'out_1',
          caller_id: '100',
          destination: '998901234567',
          internal: '100',
        }),
      );

      expect(event?.direction).toBe(CallDirection.OUTGOING);
    });

    it('NOTIFY_OUT_END — chiquvchi, destination raqami bilan', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_END',
          pbx_call_id: 'call-5',
          caller_id: '101',
          destination: '998901234567',
          disposition: 'busy',
          duration: '0',
        }),
      );

      expect(event).toMatchObject({
        type: 'end',
        direction: CallDirection.OUTGOING,
        calleeNumber: '998901234567',
        status: CallStatus.BUSY,
      });
    });

    /**
     * Zadarma `is_recorded` ni chiquvchi qo'ng'iroqlarda yubormaydi va
     * `NOTIFY_RECORD` ni ham faqat kiruvchilarga yuboradi. Maydon yo'qligini
     * «yozuv yo'q» deb tushunish chiquvchi qo'ng'iroqlar yozuvini bazaga
     * umuman kiritmay qo'ygan edi.
     */
    it("NOTIFY_OUT_END — is_recorded yo'q bo'lsa ham yozuv nomzodi", () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_END',
          pbx_call_id: 'out_no_flag',
          caller_id: '0',
          internal: '100',
          destination: '998901234567',
          duration: '31',
          disposition: 'answered',
        }),
      );

      expect(event).toMatchObject({
        direction: CallDirection.OUTGOING,
        status: CallStatus.ANSWERED,
        isRecorded: true,
        internalExtension: '100',
      });
    });

    it('NOTIFY_OUT_END — is_recorded=0 aniq inkor, nomzod emas', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_END',
          pbx_call_id: 'out_no_rec',
          internal: '100',
          destination: '998901234567',
          duration: '31',
          disposition: 'answered',
          is_recorded: '0',
        }),
      );

      expect(event?.isRecorded).toBe(false);
    });

    it("NOTIFY_OUT_END — javobsiz qo'ng'iroqda yozuv kutilmaydi", () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_OUT_END',
          pbx_call_id: 'out_missed',
          internal: '100',
          destination: '998901234567',
          duration: '0',
          disposition: 'no answer',
        }),
      );

      expect(event?.isRecorded).toBe(false);
    });

    /**
     * Haqiqiy `NOTIFY_ANSWER` da `destination` — JAVOB BERGAN ichki raqam.
     * Uni «terilgan tashqi raqam» deb o'qish kiruvchi qo'ng'iroqni chiquvchi
     * qilib qo'yardi va mijoz korxonaning o'z DID raqami bo'yicha izlanardi.
     */
    it("NOTIFY_ANSWER — destination ichki raqam bo'lsa ham kiruvchi", () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_ANSWER',
          pbx_call_id: 'in_1',
          caller_id: '998901234567',
          called_did: '998781234567',
          destination: '101',
          internal: '101',
          call_start: '2026-08-13 10:15:00',
        }),
      );

      expect(event).toMatchObject({
        direction: CallDirection.INCOMING,
        callerNumber: '998901234567',
        calleeNumber: '998781234567',
        internalExtension: '101',
      });
    });

    it("yashirin raqamdan kelgan qo'ng'iroq ichki deb belgilanmaydi", () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_ANSWER',
          pbx_call_id: 'in_hidden',
          caller_id: '0',
          destination: '101',
          internal: '101',
        }),
      );

      // `caller_id=0` — «raqam yo'q», ichki raqam emas.
      expect(event?.direction).toBe(CallDirection.INCOMING);
    });

    it('NOTIFY_RECORD — yozuv identifikatori', () => {
      const event = provider.parseEvent(
        request({
          event: 'NOTIFY_RECORD',
          pbx_call_id: 'call-6',
          call_id_with_rec: 'rec-6',
        }),
      );

      expect(event).toMatchObject({ type: 'record', recordingId: 'rec-6' });
    });

    it('pbx_call_id yoki event yo‘q bo‘lsa null', () => {
      expect(
        provider.parseEvent(request({ event: 'NOTIFY_START' })),
      ).toBeNull();
      expect(provider.parseEvent(request({ pbx_call_id: 'x' }))).toBeNull();
    });

    it('tanilmagan hodisada null', () => {
      expect(
        provider.parseEvent(
          request({ event: 'NOTIFY_SOMETHING', pbx_call_id: 'x' }),
        ),
      ).toBeNull();
    });

    it('xom payloadni saqlaydi', () => {
      const body = {
        event: 'NOTIFY_START',
        pbx_call_id: 'call-7',
        caller_id: '998901234567',
        yangi_maydon: 'kutilmagan',
      };
      expect(provider.parseEvent(request(body))?.raw).toEqual(body);
    });
  });

  /**
   * Yozuv topilmasligi ikki xil: «umuman yo'q» (qayta urinish behuda) va
   * «hali tayyor emas / tarmoq uzildi» (keyinroq olinadi). Servis shu farqqa
   * qarab urinishlarni to'xtatadi.
   */
  describe('getRecordingUrl', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    function mockZadarma(payload: unknown, ok = true): jest.Mock {
      const fn = jest.fn().mockResolvedValue({
        ok,
        status: ok ? 200 : 500,
        json: () => Promise.resolve(payload),
      });
      global.fetch = fn as typeof fetch;
      return fn;
    }

    it('havola kelsa ok qaytaradi', async () => {
      mockZadarma({ status: 'success', link: 'https://cdn/rec.mp3' });

      await expect(
        provider.getRecordingUrl(CREDENTIALS, 'rec-1', 'pbx-1'),
      ).resolves.toEqual({ status: 'ok', url: 'https://cdn/rec.mp3' });
    });

    it('«record not found» — missing, qayta urinilmaydi', async () => {
      mockZadarma({ status: 'error', message: 'Record not found' });

      await expect(
        provider.getRecordingUrl(CREDENTIALS, 'pbx-1', 'pbx-1'),
      ).resolves.toEqual({ status: 'missing' });
    });

    it('boshqa xato — retry', async () => {
      mockZadarma({ status: 'error', message: 'Too many requests' });

      const result = await provider.getRecordingUrl(
        CREDENTIALS,
        'pbx-1',
        'pbx-1',
      );
      expect(result.status).toBe('retry');
    });

    it("recordingId pbx_call_id bilan bir xil bo'lsa so'rov takrorlanmaydi", async () => {
      const fetchMock = mockZadarma({ status: 'error', message: 'not found' });

      await provider.getRecordingUrl(CREDENTIALS, 'pbx-1', 'pbx-1');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toContain('pbx_call_id=pbx-1');
    });

    it('call_id ishlamasa pbx_call_id sinaladi', async () => {
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({ status: 'error', message: 'Record not found' }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({ status: 'success', link: 'https://cdn/a.mp3' }),
        });
      global.fetch = fetchMock as typeof fetch;

      await expect(
        provider.getRecordingUrl(CREDENTIALS, 'rec-1', 'pbx-1'),
      ).resolves.toEqual({ status: 'ok', url: 'https://cdn/a.mp3' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("identifikator umuman bo'lmasa provayderga so'rov ketmaydi", async () => {
      const fetchMock = mockZadarma({});

      await expect(
        provider.getRecordingUrl(CREDENTIALS, null, null),
      ).resolves.toEqual({ status: 'missing' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  /**
   * Statistika API maydonlari webhook'nikidan boshqacha va Zadarma
   * versiyalari orasida ham farq qiladi. Bu testlar mapping'ni qulflaydi —
   * shu yerdagi nomlar o'zgarsa import jimgina bo'sh qaytarardi.
   */
  /**
   * Quyidagi payloadlar HAQIQIY Zadarma javobidan olingan. Statistika
   * maydonlari webhook'nikidan butunlay boshqacha, shuning uchun mapping shu
   * yerda qulflanadi.
   */
  describe('fetchCallHistory', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    function mockStats(...pages: Record<string, unknown>[][]): jest.Mock {
      const fn = jest.fn();
      for (const stats of pages) {
        fn.mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ status: 'success', stats }),
        });
      }
      global.fetch = fn as typeof fetch;
      return fn;
    }

    const RANGE = {
      from: new Date('2026-08-01T00:00:00'),
      to: new Date('2026-08-28T00:00:00'),
    };

    /** Tashqi raqamga chiquvchi, yozuvi bor. */
    const OUTGOING = {
      call_id: '1787886520.268960',
      sip: '100',
      callstart: '2026-08-28 08:08:40',
      clid: 'Extension 100 (100) ',
      destination: 998701262001,
      disposition: 'answered',
      seconds: 45,
      is_recorded: 'true',
      pbx_call_id: 'out_e47a645103d41edb7d48b0e1f2361581c83d2229',
    };

    /** Ichki 100 -> 101. Diqqat: Zadarma buni ham `out_` deb yuboradi. */
    const INTERNAL = {
      call_id: '1786608854.49930',
      sip: '100',
      callstart: '2026-08-13 13:14:14',
      clid: 'Extension 100 (100) ',
      destination: 101,
      disposition: 'answered',
      seconds: 32,
      is_recorded: 'true',
      pbx_call_id: 'out_cb2a37657874dbcb6f1fe97f45753d60be8ddecf',
    };

    it('chiquvchi qo‘ng‘iroqni to‘liq o‘qiydi', async () => {
      mockStats([OUTGOING]);

      const [record] = await provider.fetchCallHistory(CREDENTIALS, RANGE);

      expect(record).toMatchObject({
        externalId: 'out_e47a645103d41edb7d48b0e1f2361581c83d2229',
        direction: CallDirection.OUTGOING,
        status: CallStatus.ANSWERED,
        callerNumber: '100',
        calleeNumber: '998701262001',
        internalExtension: '100',
        durationSec: 45,
        recordingId: '1787886520.268960',
        isRecorded: true,
      });
    });

    /**
     * `version=2` bo'lmasa javobda `pbx_call_id` kelmaydi — bu import
     * jimgina bo'sh qaytishining sababi bo'lgan edi.
     */
    it('so‘rovga version=2 qo‘shiladi', async () => {
      const fetchMock = mockStats([]);

      await provider.fetchCallHistory(CREDENTIALS, RANGE);

      expect(String(fetchMock.mock.calls[0][0])).toContain('version=2');
    });

    it('ichki qo‘ng‘iroq out_ prefiksiga qaramay ichki deb belgilanadi', async () => {
      mockStats([INTERNAL]);

      const [record] = await provider.fetchCallHistory(CREDENTIALS, RANGE);

      expect(record).toMatchObject({
        direction: CallDirection.INTERNAL,
        callerNumber: '100',
        calleeNumber: '101',
        internalExtension: '100',
      });
    });

    it('«Extension 100 (100)» yorlig‘idan raqam ajratiladi', async () => {
      // `sip` bo'lmasa raqam faqat `clid` yorlig'ida qoladi.
      const { sip: _sip, ...withoutSip } = INTERNAL;
      mockStats([withoutSip]);

      const [record] = await provider.fetchCallHistory(CREDENTIALS, RANGE);

      expect(record.callerNumber).toBe('100');
    });

    it('yozuvsiz qo‘ng‘iroqda recordingId berilmaydi', async () => {
      // `call_id` har satrda bor — uni ko'r-ko'rona olish javobsiz
      // qo‘ng‘iroqqa ham «Tinglash» tugmasini chiqarardi.
      mockStats([
        {
          ...OUTGOING,
          pbx_call_id: 'out_missed',
          disposition: 'no answer',
          seconds: 0,
          is_recorded: 'false',
        },
      ]);

      const [record] = await provider.fetchCallHistory(CREDENTIALS, RANGE);

      expect(record).toMatchObject({
        status: CallStatus.MISSED,
        isRecorded: false,
        recordingId: null,
      });
    });

    it('«call failed» dispozitsiyasi amalga oshmagan deb o‘qiladi', async () => {
      mockStats([
        {
          ...OUTGOING,
          pbx_call_id: 'out_failed',
          disposition: 'call failed',
          seconds: 0,
          is_recorded: 'false',
        },
      ]);

      const [record] = await provider.fetchCallHistory(CREDENTIALS, RANGE);

      expect(record.status).toBe(CallStatus.FAILED);
    });

    it('pbx_call_id yo‘q satrni tashlab ketadi', async () => {
      const { pbx_call_id: _id, ...withoutId } = OUTGOING;
      mockStats([withoutId]);

      await expect(
        provider.fetchCallHistory(CREDENTIALS, RANGE),
      ).resolves.toEqual([]);
    });

    it('bo‘sh natijada qo‘shimcha sahifa so‘ralmaydi', async () => {
      const fetchMock = mockStats([]);

      await expect(
        provider.fetchCallHistory(CREDENTIALS, RANGE),
      ).resolves.toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('birinchi sahifadagi xato yashirilmaydi', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ status: 'error', message: 'User Limits' }),
      }) as typeof fetch;

      await expect(
        provider.fetchCallHistory(CREDENTIALS, RANGE),
      ).rejects.toThrow(/User Limits/);
    });

    it('so‘rovga oraliq Zadarma formatida uzatiladi', async () => {
      const fetchMock = mockStats([]);

      await provider.fetchCallHistory(CREDENTIALS, RANGE);

      // Bo'sh joy `+` bilan kodlanadi (form-urlencoded) — imzo ham AYNAN shu
      // satr ustidan hisoblanadi, shuning uchun ikkalasi mos keladi.
      const url = String(fetchMock.mock.calls[0][0]);
      expect(url).toContain('start=2026-08-01+00%3A00%3A00');
      expect(url).toContain('end=2026-08-28+00%3A00%3A00');
    });
  });
});
