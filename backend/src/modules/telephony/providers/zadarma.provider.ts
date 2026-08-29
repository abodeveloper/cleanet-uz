import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  CallDirection,
  CallStatus,
  TelephonyProviderKind,
} from '../../../common/enums';
import type {
  CallHistoryRange,
  CallbackRequest,
  NormalizedCallEvent,
  ProviderCallRecord,
  RawWebhookRequest,
  RecordingLink,
  TelephonyCredentials,
  TelephonyProviderAdapter,
  WebhookChallenge,
} from './telephony-provider.interface';

const ZADARMA_API_BASE = 'https://api.zadarma.com';

/** Zadarma hodisa nomlari (`event` maydoni). */
const EVENT = {
  START: 'NOTIFY_START',
  INTERNAL: 'NOTIFY_INTERNAL',
  ANSWER: 'NOTIFY_ANSWER',
  END: 'NOTIFY_END',
  OUT_START: 'NOTIFY_OUT_START',
  OUT_END: 'NOTIFY_OUT_END',
  RECORD: 'NOTIFY_RECORD',
  IVR: 'NOTIFY_IVR',
} as const;

/**
 * Zadarma webhook imzosi butun tana ustidan EMAS — har hodisa uchun tanlangan
 * maydonlar qiymati ketma-ket ulanadi (ajratuvchisiz, kalit nomlarisiz) va
 * `base64(hex(hmac_sha1(qiymatlar, secret)))` hisoblanadi.
 *
 * Yulduzcha qo'yilganlari haqiqiy trafikdan aniqlangan; qolganlari Zadarma
 * hujjatidagi naqshga ko'ra. Noaniqlari uchun bir nechta variant sinaladi —
 * shuning uchun ro'yxat massivlar massivi.
 */
const SIGNATURE_FIELDS: Record<string, string[][]> = {
  [EVENT.START]: [
    ['caller_id', 'called_did', 'call_start'],
    ['caller_id', 'internal', 'call_start'],
  ],
  [EVENT.INTERNAL]: [
    ['caller_id', 'internal', 'call_start'],
    ['caller_id', 'called_did', 'call_start'],
  ],
  [EVENT.ANSWER]: [
    ['caller_id', 'destination', 'call_start'], // rasmiy (tashqi qo'ng'iroqlar)
    ['caller_id', 'internal', 'call_start'], // ichki trafik zaxirasi
  ],
  [EVENT.END]: [
    ['caller_id', 'called_did', 'call_start'],
    ['caller_id', 'internal', 'call_start'],
    ['internal', 'destination', 'call_start'],
  ],
  [EVENT.OUT_START]: [
    ['internal', 'destination', 'call_start'], // tasdiqlangan
    ['caller_id', 'destination', 'call_start'],
    ['internal', 'destination'],
  ],
  [EVENT.OUT_END]: [
    ['internal', 'destination', 'call_start'], // tasdiqlangan
    ['caller_id', 'destination', 'call_start'],
    ['internal', 'destination'],
  ],
  [EVENT.RECORD]: [['pbx_call_id', 'call_id_with_rec']], // tasdiqlangan
  [EVENT.IVR]: [
    ['caller_id', 'called_did', 'call_start'],
    ['caller_id', 'internal', 'call_start'],
  ],
};

/**
 * Zadarma «yozuv topilmadi» xabarlari. Shu naqshga tushgan xato qaytmas
 * hisoblanadi — qo'ng'iroq yozib olinmagan, qayta so'rashning ma'nosi yo'q.
 */
const NOT_FOUND_PATTERN = /not\s*found|no\s*record|не\s*найден/i;

/** Statistika bir so'rovda nechta satr qaytaradi. */
const HISTORY_PAGE_SIZE = 500;

/** Sahifalash cheksiz aylanib qolmasin. */
const MAX_HISTORY_PAGES = 40;

/** Sahifalar orasidagi tanaffus — Zadarma so'rovlar sonini cheklaydi. */
const HISTORY_PAGE_DELAY_MS = 1_000;

/** `disposition` → bizning holat. */
const DISPOSITION_TO_STATUS: Record<string, CallStatus> = {
  answered: CallStatus.ANSWERED,
  busy: CallStatus.BUSY,
  cancel: CallStatus.CANCELLED,
  'no answer': CallStatus.MISSED,
  noanswer: CallStatus.MISSED,
  failed: CallStatus.FAILED,
  // Statistika API'sida shu ko'rinishda keladi.
  'call failed': CallStatus.FAILED,
};

function str(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return null;
}

/** Bir nechta nom orasidan birinchi bo'sh bo'lmagan qiymatni oladi. */
function pick(row: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = str(row[key]);
    if (value) {
      return value;
    }
  }
  return null;
}

/**
 * Statistikadagi raqam maydoni har doim ham toza raqam emas: `clid` da
 * «Extension 100 (100) » kabi YORLIQ keladi, `destination` esa son turida.
 * Yorliqdan qavs ichidagi raqam olinadi, aks holda `null` — chala qiymat
 * raqam sifatida bazaga tushmasin.
 */
function cleanNumber(value: string | null): string | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (/^\+?\d+$/.test(trimmed)) {
    return trimmed.replace(/^\+/, '');
  }

  const inParens = /\((\+?\d+)\)\s*$/.exec(trimmed);
  return inParens ? inParens[1].replace(/^\+/, '') : null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Zadarma sana formati — «YYYY-MM-DD HH:mm:ss», mahalliy vaqtda. */
function formatZadarmaDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

@Injectable()
export class ZadarmaProvider implements TelephonyProviderAdapter {
  readonly kind = TelephonyProviderKind.ZADARMA;

  private readonly logger = new Logger(ZadarmaProvider.name);

  /**
   * Webhook URL'ini saqlaganda Zadarma shu manzilga `zd_echo` parametri bilan
   * so'rov yuboradi va aynan o'sha qiymatni qaytarishimizni kutadi. Qaytarmasak
   * URL saqlanmaydi — «nega webhook kelmayapti» degan eng keng tarqalgan sabab.
   */
  resolveChallenge(request: RawWebhookRequest): WebhookChallenge | null {
    const echo = str(request.query.zd_echo) ?? str(request.body.zd_echo);
    return echo ? { challenge: echo } : null;
  }

  /**
   * Imzo `signature` sarlavhasida keladi (ba'zi hisoblarda
   * `authorization: <key>:<sign>` ko'rinishida).
   *
   * Imzolanadigan satr — `SIGNATURE_FIELDS` dagi maydonlar qiymatining
   * ketma-ket ulanishi (kalit nomlarisiz, ajratuvchisiz). Bu haqiqiy
   * qo'ng'iroq trafigidan aniqlangan.
   */
  verifySignature(
    request: RawWebhookRequest,
    credentials: TelephonyCredentials,
  ): boolean {
    const received = this.extractSignature(request);
    const event = str(request.body.event);
    if (!received || !event) {
      return false;
    }

    const fieldSets = SIGNATURE_FIELDS[event];
    if (!fieldSets) {
      this.logger.warn(`Zadarma: imzo qoidasi noma'lum hodisa — ${event}`);
      return false;
    }

    for (const fields of fieldSets) {
      const message = fields
        .map((field) => str(request.body[field]) ?? '')
        .join('');
      if (
        this.safeEqual(
          received,
          this.hmacBase64(message, credentials.apiSecret),
        )
      ) {
        return true;
      }
    }

    // Qiymatlar qisqartirilgan — jurnalga to'liq imzo ham, raqamlar ham
    // yozilmaydi. Maydon NOMLARI esa kerak: imzo qoidasi mos kelmaganda
    // aynan qaysi maydonlar kelgani yagona ip uchi bo'ladi.
    this.logger.warn(
      `Zadarma imzosi mos kelmadi (${event}). kelgan=${this.peek(received)}; ` +
        `tanadagi maydonlar: ${Object.keys(request.body).join(', ')} — ` +
        'ERP’dagi API secret Zadarma kabinetidagi bilan bir xilmi?',
    );
    return false;
  }

  /** Jurnal uchun imzoning boshi — to'liq qiymat yozilmaydi. */
  private peek(signature: string): string {
    const decoded = Buffer.from(signature, 'base64').toString('utf8');
    const shown = /^[0-9a-f]{40}$/.test(decoded) ? decoded : signature;
    return `${shown.slice(0, 12)}…`;
  }

  parseEvent(request: RawWebhookRequest): NormalizedCallEvent | null {
    const body = request.body;
    const event = str(body.event);
    const externalId = str(body.pbx_call_id);
    if (!event || !externalId) {
      return null;
    }

    const occurredAt = this.parseDate(str(body.call_start));
    const { from, to } = this.partiesOf(body, event);

    const base = {
      externalId,
      callerNumber: from ?? '',
      calleeNumber: to,
      occurredAt,
      raw: body,
    };

    /** Yo'nalish + shu yo'nalishdagi «bizning» ichki raqam. */
    const resolve = (fallback: CallDirection) => {
      const direction = this.directionOf(from, to, fallback);
      return {
        direction,
        internalExtension: this.ourExtension(body, direction, from, to),
      };
    };

    switch (event) {
      case EVENT.START:
        return {
          ...base,
          ...resolve(CallDirection.INCOMING),
          type: 'start',
          status: CallStatus.RINGING,
        };

      case EVENT.INTERNAL:
        return {
          ...base,
          ...resolve(CallDirection.INTERNAL),
          type: 'start',
          status: CallStatus.RINGING,
        };

      // Zadarma ichki qo'ng'iroqni ham `OUT_*` deb yuborishi mumkin (haqiqiy
      // 100 -> 101 qo'ng'irog'ida shunday bo'ldi), shuning uchun yo'nalishni
      // raqamlarga qarab aniqlaymiz — hodisa nomiga ishonmaymiz.
      case EVENT.OUT_START:
        return {
          ...base,
          ...resolve(CallDirection.OUTGOING),
          type: 'start',
          status: CallStatus.RINGING,
        };

      case EVENT.ANSWER:
        return {
          ...base,
          ...resolve(CallDirection.INCOMING),
          type: 'answer',
          status: CallStatus.ANSWERED,
        };

      case EVENT.END:
      case EVENT.OUT_END: {
        const status = this.statusOf(str(body.disposition));
        const durationSec = this.parseDuration(body.duration);
        return {
          ...base,
          ...resolve(
            event === EVENT.OUT_END
              ? CallDirection.OUTGOING
              : CallDirection.INCOMING,
          ),
          type: 'end',
          status,
          durationSec,
          recordingId: str(body.call_id_with_rec),
          isRecorded: this.isRecorded(body, status, durationSec),
        };
      }

      case EVENT.RECORD:
        return {
          ...base,
          ...resolve(CallDirection.INCOMING),
          type: 'record',
          recordingId: str(body.call_id_with_rec),
          isRecorded: true,
        };

      default:
        return null;
    }
  }

  async requestCallback(
    credentials: TelephonyCredentials,
    request: CallbackRequest,
  ): Promise<void> {
    await this.call(credentials, '/v1/request/callback/', {
      from: request.from,
      to: request.to,
      sip: request.from,
    });
  }

  async getRecordingUrl(
    credentials: TelephonyCredentials,
    recordingId: string | null,
    pbxCallId?: string | null,
  ): Promise<RecordingLink> {
    const callId = recordingId?.trim() || null;
    const pbxId = pbxCallId?.trim() || null;

    const attempts: Record<string, string>[] = [];
    // `call_id_with_rec` aniqroq, lekin chiquvchi qo'ng'iroqlarda u kelmaydi —
    // u holda `recordingId` ga `pbx_call_id` yozilgan bo'ladi va ikkinchi
    // urinish bilan bir xil so'rovni takrorlashning ma'nosi yo'q.
    if (callId && callId !== pbxId) {
      attempts.push({ call_id: callId });
    }
    if (pbxId) {
      attempts.push({ pbx_call_id: pbxId });
    }
    if (!attempts.length && callId) {
      attempts.push({ call_id: callId });
    }
    if (!attempts.length) {
      return { status: 'missing' };
    }

    let lastRetryReason: string | null = null;
    for (const params of attempts) {
      const result = await this.requestRecordingLink(credentials, params);
      if (result.status === 'ok') {
        return result;
      }
      if (result.status === 'retry') {
        lastRetryReason = result.reason;
      }
    }

    return lastRetryReason
      ? { status: 'retry', reason: lastRetryReason }
      : { status: 'missing' };
  }

  /**
   * `/v1/statistics/pbx/` — ATS qo'ng'iroqlari tarixi.
   *
   * Maydon nomlari webhook'nikidan farq qiladi va Zadarma versiyalari orasida
   * ham bir xil emas, shuning uchun har maydon uchun bir nechta nom sinaladi.
   * Hech biri topilmasa — birinchi satrning KALITLARI jurnalga yoziladi
   * (qiymatlari emas), aks holda nima o'zgarganini bilib bo'lmaydi.
   */
  async fetchCallHistory(
    credentials: TelephonyCredentials,
    range: CallHistoryRange,
  ): Promise<ProviderCallRecord[]> {
    const records: ProviderCallRecord[] = [];
    let skip = 0;
    let warned = false;

    for (let page = 0; page < MAX_HISTORY_PAGES; page += 1) {
      // Zadarma so'rovlar sonini cheklaydi ("User Limits"). Sahifalar orasida
      // biroz kutamiz — aks holda uzun tarixda o'rtada uzilib qolamiz.
      if (page > 0) {
        await sleep(HISTORY_PAGE_DELAY_MS);
      }

      let payload: Record<string, unknown>;
      try {
        payload = await this.call(credentials, '/v1/statistics/pbx/', {
          start: formatZadarmaDate(range.from),
          end: formatZadarmaDate(range.to),
          skip: String(skip),
          limit: String(HISTORY_PAGE_SIZE),
          // `version=2` BO'LMASA javobda `pbx_call_id` kelmaydi — u esa
          // qo'ng'iroqning yagona kaliti. Usiz import har safar bo'sh
          // qaytardi va webhook yozgan qatorlar bilan ham bog'lanmasdi.
          version: '2',
        });
      } catch (error) {
        // Bir nechta sahifa olingandan keyin uzilsa — olinganini saqlaymiz,
        // qolganini keyingi yurish oladi. Birinchi sahifa uzilsa — bu haqiqiy
        // xato, chaqiruvchi ko'rsin.
        if (!records.length) {
          throw error;
        }
        this.logger.warn(
          `Zadarma tarixi to‘liq olinmadi (${records.length} ta olindi): ${
            (error as Error).message
          }`,
        );
        break;
      }

      const rows = Array.isArray(payload.stats)
        ? (payload.stats as Record<string, unknown>[])
        : [];
      if (!rows.length) {
        break;
      }

      for (const row of rows) {
        const record = this.mapHistoryRow(row);
        if (record) {
          records.push(record);
        } else if (!warned) {
          warned = true;
          this.logger.warn(
            'Zadarma statistikasidagi satrni o‘qib bo‘lmadi. ' +
              `Kelgan maydonlar: ${Object.keys(row).join(', ')}`,
          );
        }
      }

      if (rows.length < HISTORY_PAGE_SIZE) {
        break;
      }
      skip += rows.length;
    }

    return records;
  }

  /**
   * Statistika satrini bizning shaklga o'giradi.
   *
   * Maydonlar webhook'nikidan boshqacha — haqiqiy javobdan aniqlangan:
   * `pbx_call_id` (faqat `version=2` da), `call_id` (yozuv identifikatori),
   * `sip` (xodimning ichki raqami), `clid`, `destination` (son turida
   * keladi), `disposition`, `seconds`, `is_recorded` («true»/«false» satr).
   */
  private mapHistoryRow(
    row: Record<string, unknown>,
  ): ProviderCallRecord | null {
    const externalId = pick(row, 'pbx_call_id', 'pbxCallId');
    if (!externalId) {
      return null;
    }

    const caller = this.meaningfulNumber(
      cleanNumber(pick(row, 'clid', 'caller_id', 'from')),
    );
    const destination = this.meaningfulNumber(
      cleanNumber(pick(row, 'destination', 'to', 'called_did')),
    );
    const internal = this.meaningfulNumber(
      cleanNumber(pick(row, 'sip', 'internal_number', 'internal')),
    );

    // Statistikada yo'nalish alohida maydon emas. `pbx_call_id` prefiksi
    // faqat zaxira: haqiqiy hisobda ichki 100 -> 101 qo'ng'irog'i ham `out_`
    // bilan kelgan, shuning uchun yakuniy qaror raqamlar bo'yicha chiqadi.
    const isOutbound = externalId.startsWith('out_');
    const from = isOutbound ? (internal ?? caller) : caller;
    const to = isOutbound ? destination : (destination ?? internal);

    const direction = this.directionOf(
      from,
      to,
      isOutbound ? CallDirection.OUTGOING : CallDirection.INCOMING,
    );
    const status = this.statusOf(pick(row, 'disposition'));
    const durationSec = this.parseDuration(
      pick(row, 'seconds', 'billsec', 'billseconds', 'duration'),
    );
    const isRecorded = this.isRecorded(row, status, durationSec);

    return {
      externalId,
      direction,
      status,
      callerNumber: from ?? '',
      calleeNumber: to,
      internalExtension: this.ourExtension(
        { internal: internal ?? undefined },
        direction,
        from,
        to,
      ),
      startedAt: this.parseDate(pick(row, 'callstart', 'call_start', 'start')),
      durationSec,
      // `call_id` har satrda bor, shuning uchun uni yozuv bo'lgandagina
      // olamiz — aks holda javobsiz qo'ng'iroqda ham «Tinglash» chiqardi.
      recordingId: isRecorded ? pick(row, 'call_id_with_rec', 'call_id') : null,
      isRecorded,
      raw: row,
    };
  }

  // --- ichki yordamchilar ---  // --- ichki yordamchilar -------------------------------------------------

  private extractSignature(request: RawWebhookRequest): string | null {
    const direct = str(request.headers.signature);
    if (direct) {
      return direct;
    }
    const auth = str(request.headers.authorization);
    if (!auth) {
      return null;
    }
    const separator = auth.indexOf(':');
    return separator >= 0 ? auth.slice(separator + 1).trim() : null;
  }

  /**
   * Parametrlarni query-string ko'rinishiga keltiradi.
   * `sort: false` — kelgan tartibni saqlaydi (webhook imzosi uchun),
   * `sort: true` — kalit bo'yicha saralaydi (chiquvchi API so'rovlari uchun).
   */
  private buildParamsString(
    params: Record<string, unknown>,
    { sort = true }: { sort?: boolean } = {},
  ): string {
    const keys = Object.keys(params);
    const search = new URLSearchParams();
    for (const key of sort ? [...keys].sort() : keys) {
      const value = params[key];
      // Zadarma form-urlencoded yuboradi — barcha qiymatlar oddiy turda.
      // Kutilmagan obyekt kelsa imzoga qo'shmaymiz (aks holda
      // «[object Object]» imzoni buzadi).
      if (
        typeof value !== 'string' &&
        typeof value !== 'number' &&
        typeof value !== 'boolean'
      ) {
        continue;
      }
      search.append(key, String(value));
    }
    return search.toString();
  }

  /**
   * `base64( hex( hmac_sha1(message, secret) ) )`.
   *
   * Diqqat — bu xom baytlarning base64'i EMAS. Zadarma avval HMAC'ni hex satrga
   * o'giradi (PHP'dagi `hash_hmac(..., raw_output: false)`), keyin o'sha satrni
   * base64 qiladi. Shuning uchun ochilgan imzo 40 belgili hex bo'ladi.
   * Haqiqiy so'rov bilan tekshirilgan.
   */
  private hmacBase64(message: string, secret: string): string {
    const hex = createHmac('sha1', secret).update(message).digest('hex');
    return Buffer.from(hex).toString('base64');
  }

  /**
   * Chiquvchi API so'rovlarining imzosi — webhook imzosidan BOSHQA qoida:
   * `metod + params + md5(params)`, params kalit bo'yicha saralanadi.
   */
  private sign(method: string, paramsStr: string, secret: string): string {
    const md5 = createHash('md5').update(paramsStr).digest('hex');
    return this.hmacBase64(`${method}${paramsStr}${md5}`, secret);
  }

  private safeEqual(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  private async requestRecordingLink(
    credentials: TelephonyCredentials,
    params: Record<string, string>,
  ): Promise<RecordingLink> {
    try {
      const result = await this.call(credentials, '/v1/pbx/record/request/', {
        ...params,
        lifetime: '1800',
      });
      const link = str(result.link);
      return link ? { status: 'ok', url: link } : { status: 'missing' };
    } catch (error) {
      const reason = (error as Error).message;
      this.logger.debug(
        `Zadarma yozuv havolasi (${Object.keys(params).join(', ')}): ${reason}`,
      );
      // «Yozuv topilmadi» — qayta urinish foydasiz: qo'ng'iroq yozib
      // olinmagan. Qolgan xatolar (tarmoq, limit, «hali tayyor emas»)
      // vaqtinchalik deb qaraladi.
      return NOT_FOUND_PATTERN.test(reason)
        ? { status: 'missing' }
        : { status: 'retry', reason };
    }
  }

  /**
   * «Bu qo'ng'iroqda yozuv bormi?»
   *
   * Zadarma `is_recorded` ni HAR DOIM yubormaydi: chiquvchi qo'ng'iroqlarda
   * (`NOTIFY_OUT_END`) u ko'pincha umuman bo'lmaydi, `NOTIFY_RECORD` esa
   * faqat kiruvchilarga keladi. Ilgari maydon yo'qligi «yozuv yo'q» deb
   * qaralardi — shu sababli chiquvchi qo'ng'iroqlar yozuvi bazaga umuman
   * tushmagan.
   *
   * Endi faqat ANIQ inkor (`0`/`false`/`no`) «yozuv yo'q» degani. Maydon
   * bo'lmasa — javob berilgan va davomiyligi bor qo'ng'iroq nomzod bo'ladi:
   * havola so'raladi, yozuv chindan yo'q bo'lsa provayder `missing` qaytaradi
   * va qayta urinilmaydi.
   */
  private isRecorded(
    body: Record<string, unknown>,
    status: CallStatus,
    durationSec: number,
  ): boolean {
    const value = body.is_recorded;
    if (value === true || value === 1) {
      return true;
    }
    if (value === false || value === 0) {
      return false;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) {
        return true;
      }
      if (normalized.length > 0) {
        return false;
      }
    }
    return status === CallStatus.ANSWERED && durationSec > 0;
  }

  private async call(
    credentials: TelephonyCredentials,
    method: string,
    params: Record<string, string>,
  ): Promise<Record<string, unknown>> {
    const paramsStr = this.buildParamsString(params);
    const signature = this.sign(method, paramsStr, credentials.apiSecret);

    const response = await fetch(`${ZADARMA_API_BASE}${method}?${paramsStr}`, {
      method: 'GET',
      headers: {
        Authorization: `${credentials.apiKey}:${signature}`,
      },
    });

    const payload = (await response.json()) as Record<string, unknown>;
    if (!response.ok || payload.status === 'error') {
      const message = str(payload.message) ?? `HTTP ${response.status}`;
      throw new Error(`Zadarma ${method}: ${message}`);
    }
    return payload;
  }

  /**
   * Hodisadan ikki tomonni ajratadi: KIM qo'ng'iroq qildi (`from`) va KIMGA
   * (`to`).
   *
   * Eng muhim nozik joy — `destination` hodisaga qarab TESKARI ma'no beradi:
   * - `NOTIFY_OUT_*` da — terilgan TASHQI raqam;
   * - `NOTIFY_ANSWER` da — JAVOB BERGAN ichki raqam.
   *
   * Ilgari ikkalasi bir xil qaralardi, shuning uchun javob berilgan kiruvchi
   * qo'ng'iroq «chiquvchi» deb belgilanardi va mijoz korxonaning o'z DID
   * raqami bo'yicha izlanardi.
   */
  private partiesOf(
    body: Record<string, unknown>,
    event: string,
  ): { from: string | null; to: string | null } {
    const caller = this.meaningfulNumber(str(body.caller_id));
    const internal = this.meaningfulNumber(str(body.internal));
    const destination = this.meaningfulNumber(str(body.destination));
    const calledDid = this.meaningfulNumber(str(body.called_did));

    if (event === EVENT.OUT_START || event === EVENT.OUT_END) {
      // Chiquvchida `caller_id` — ko'rsatiladigan tashqi CallerID (ko'pincha
      // `0`), qo'ng'iroqni boshlagan xodim esa `internal` da.
      return { from: internal ?? caller, to: destination };
    }
    if (event === EVENT.ANSWER) {
      return { from: caller, to: calledDid ?? destination ?? internal };
    }
    return { from: caller, to: calledDid ?? internal ?? destination };
  }

  /**
   * Yo'nalish hodisa nomidan emas, raqamlardan chiqariladi — Zadarma ichki
   * qo'ng'iroqni ham `NOTIFY_OUT_*` deb yuborishi mumkin (haqiqiy 100 -> 101
   * qo'ng'irog'ida shunday bo'lgan).
   *
   * Raqamlar yetmasa (masalan `NOTIFY_RECORD` da ular umuman yo'q) —
   * hodisaga xos zaxira yo'nalish.
   */
  private directionOf(
    from: string | null,
    to: string | null,
    fallback: CallDirection,
  ): CallDirection {
    const fromExtension = from ? this.isExtension(from) : null;
    const toExtension = to ? this.isExtension(to) : null;

    if (fromExtension === true && toExtension === true) {
      return CallDirection.INTERNAL;
    }
    if (fromExtension === false) {
      // Tashqi raqam qo'ng'iroq qilgan — bu kiruvchi.
      return CallDirection.INCOMING;
    }
    if (fromExtension === true && toExtension === false) {
      return CallDirection.OUTGOING;
    }
    return fallback;
  }

  /**
   * Qo'ng'iroq BIZNING qaysi ichki raqamga tegishli — jurnalda xodim shu
   * bo'yicha biriktiriladi.
   *
   * Kiruvchida bu javob bergan xodim, chiquvchi va ichkida esa qo'ng'iroqni
   * BOSHLAGAN xodim. Ilgari `internal` ni to'g'ridan-to'g'ri olardi, shuning
   * uchun bitta ichki qo'ng'iroq qaysi hodisa avval kelganiga qarab goh
   * chaqiruvchiga, goh javob beruvchiga yozilardi.
   */
  private ourExtension(
    body: Record<string, unknown>,
    direction: CallDirection,
    from: string | null,
    to: string | null,
  ): string | null {
    const internal = this.meaningfulNumber(str(body.internal));

    if (direction === CallDirection.INCOMING) {
      return internal ?? (to && this.isExtension(to) ? to : null);
    }
    return (from && this.isExtension(from) ? from : null) ?? internal;
  }

  /**
   * Zadarma o'rnatilmagan CallerID'ni `0` qilib yuboradi — bu raqam emas,
   * «ma'lumot yo'q» degani.
   */
  private meaningfulNumber(value: string | null): string | null {
    return value && value !== '0' ? value : null;
  }

  /**
   * Ichki raqam — qisqa, faqat raqamlardan iborat (masalan `101`).
   *
   * `0` bu yerga tushmaydi: u raqam emas, «CallerID yo'q» degani va
   * `meaningfulNumber` uni allaqachon `null` qiladi. Ilgari `0` ichki raqam
   * deb qaralgani uchun yashirin raqamdan kelgan kiruvchi qo'ng'iroq «ichki»
   * bo'lib ketardi.
   */
  private isExtension(value: string): boolean {
    return /^\d{1,6}$/.test(value) && Number(value) > 0;
  }

  private statusOf(disposition: string | null): CallStatus {
    if (!disposition) {
      return CallStatus.FAILED;
    }
    return (
      DISPOSITION_TO_STATUS[disposition.toLowerCase().trim()] ??
      CallStatus.FAILED
    );
  }

  private parseDuration(value: unknown): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  }

  private parseDate(value: string | null): Date {
    if (!value) {
      return new Date();
    }
    // Zadarma «YYYY-MM-DD HH:mm:ss» yuboradi — ISO ga keltiramiz.
    const parsed = new Date(value.replace(' ', 'T'));
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }
}
