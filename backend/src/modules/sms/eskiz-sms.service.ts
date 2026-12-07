import { Injectable, Logger } from '@nestjs/common';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  ESKIZ_API_BASE,
  parseEskizTemplates,
  toEskizMobilePhone,
  type EskizTemplate,
} from './eskiz-sms.util';

type EskizTokenResponse = {
  message?: string;
  data?: { token?: string };
  token_type?: string;
};

type EskizSendResponse = {
  id?: string | number;
  status?: string;
  message?: string;
};

/**
 * Eskiz so'rovni ANIQ rad etdi (4xx javob) — SMS ketmagan, pul olinmagan.
 * Tarmoq xatosi, 5xx yoki 408 bundan farqli: u yerda SMS ketgan bo'lishi
 * mumkin, shuning uchun chaqiruvchi «noma'lum» qiladi. `retry` — 429
 * (ko'p so'rov): keyinroq qayta yuborsa bo'ladi.
 */
export class EskizSendRejectedError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
    readonly retry: boolean,
  ) {
    super(message);
    this.name = 'EskizSendRejectedError';
  }
}

type EskizCredentials = {
  email: string;
  password: string;
  from: string;
};

/**
 * Platforma Eskiz.uz SMS mijozlari (OTP).
 * Sozlama: Super admin → Platforma → SMS; env (ESKIZ_*) zaxira.
 * Token xotirada; credential o‘zgarsa yoki 401 da qayta login.
 */
@Injectable()
export class EskizSmsService {
  private readonly logger = new Logger(EskizSmsService.name);
  private token: string | null = null;
  private tokenFor: string | null = null;

  constructor(private readonly platform: PlatformSettingsService) {}

  async isConfigured(): Promise<boolean> {
    const c = await this.resolveCredentials();
    return c != null;
  }

  /**
   * SMS haqiqatan ketadimi: kalitlar bor VA platforma o'chirgichi yoqiq.
   * Kanal tanlaydigan joylar (parol kodi) SHUNI so'raydi.
   */
  async isActive(): Promise<boolean> {
    return (await this.platform.isSmsEnabled()) && (await this.isConfigured());
  }

  /**
   * SMS yuboradi. Sozlanmagan bo'lsa false (chaqiruvchi stubga tushadi).
   * Sozlangan, lekin API xato bersa — xato tashlaydi.
   */
  async send(
    to: string,
    text: string,
    opts?: { ignoreSwitch?: boolean },
  ): Promise<boolean> {
    return (await this.deliver(to, text, opts)) != null;
  }

  /**
   * `send` bilan bir xil, lekin Eskiz xabar id'sini qaytaradi.
   * `null` — sozlanmagan yoki platformada SMS o'chiq; API xatosida xato tashlaydi.
   */
  async deliver(
    to: string,
    text: string,
    opts?: { ignoreSwitch?: boolean },
  ): Promise<{ id: string } | null> {
    // Umumiy o'chirgich — BITTA joyda, hamma SMS shu yerdan o'tadi. Faqat
    // test SMS (ulanishni tekshirish) uni chetlab o'tadi.
    if (!opts?.ignoreSwitch && !(await this.platform.isSmsEnabled())) {
      this.logger.warn('SMS yuborilmadi: platformada SMS o‘chirilgan');
      return null;
    }
    const creds = await this.resolveCredentials();
    if (!creds) return null;

    // Bu ikki xato Eskiz'ga hech narsa yuborilmasdan — SMS ketmagan, pul
    // olinmagan (tannarx rejimida band qilingan pul qaytadi).
    const mobile = toEskizMobilePhone(to);
    if (!mobile) {
      throw new EskizSendRejectedError(
        `Eskiz: telefon noto'g'ri (${to})`,
        0,
        false,
      );
    }

    let tok: string;
    try {
      tok = await this.getToken(creds);
    } catch (err) {
      throw new EskizSendRejectedError(
        `Eskiz: kirib bo'lmadi — ${err instanceof Error ? err.message : String(err)}`,
        0,
        true,
      );
    }
    let res = await this.postSend(tok, mobile, text, creds.from);

    if (res.status === 401) {
      tok = await this.refreshToken(creds);
      res = await this.postSend(tok, mobile, text, creds.from);
    }

    const body = (await res.json().catch(() => ({}))) as EskizSendResponse;
    if (!res.ok || body.id == null || body.status === 'error') {
      this.logger.error(
        `Eskiz yuborish xato: ${res.status} ${JSON.stringify(body)}`,
      );
      const message =
        body.message?.trim() || `Eskiz SMS yuborilmadi (${res.status})`;
      // Aniq rad (4xx yoki `status: error`) — SMS ketmagan, pul olinmagan;
      // tannarx rejimida band qilingan pul shundagina qaytadi. 408 va 5xx —
      // noaniq (ketgan bo'lishi mumkin), oddiy xato.
      const rejected =
        (res.status >= 400 && res.status < 500 && res.status !== 408) ||
        (res.ok && body.status === 'error');
      if (rejected) {
        throw new EskizSendRejectedError(
          message,
          res.status,
          res.status === 429,
        );
      }
      throw new Error(message);
    }

    this.logger.log(`Eskiz SMS yuborildi → ***${mobile.slice(-4)}`);
    return { id: String(body.id) };
  }

  /**
   * Eskiz kabinetidagi shablonlar va ularning moderatsiya holati.
   * `null` — Eskiz sozlanmagan; API xatosida xato tashlaydi.
   */
  async listTemplates(): Promise<EskizTemplate[] | null> {
    // Ro'yxat sahifalarga bo'lingan bo'lishi mumkin: sahifama-sahifa, yangi
    // id kelmay qolguncha (API `page` ni bilmasa 2-sahifa takror — to'xtaydi).
    const all = new Map<string, EskizTemplate>();
    for (let page = 1; page <= 20; page++) {
      const res = await this.authed('GET', `/api/user/templates?page=${page}`);
      if (!res) return page === 1 ? null : [...all.values()];
      const body = (await res.json().catch(() => ({}))) as unknown;
      if (!res.ok) {
        this.logger.error(
          `Eskiz shablonlar xato: ${res.status} ${JSON.stringify(body)}`,
        );
        throw new Error(
          eskizMessage(body) || `Eskiz shablonlarni bermadi (${res.status})`,
        );
      }
      const rows = parseEskizTemplates(body);
      const before = all.size;
      for (const r of rows) all.set(String(r.id), r);
      if (!rows.length || all.size === before) break;
    }
    return [...all.values()];
  }

  /**
   * Matnni Eskiz moderatsiyasiga yuboradi (`POST /api/user/template`).
   * `false` — Eskiz sozlanmagan; API xatosida xato tashlaydi. Faqat
   * o'zgaruvchan qismsiz matn uchun: API izohni (`comment`) jimgina
   * tashlaydi (2026-12-01 tekshirildi) — moderator hamma joyni o'zgarmas
   * deb tasdiqlaydi. O'zgaruvchan qismli shablon — faqat Eskiz kabinetidan.
   */
  async submitTemplate(text: string): Promise<boolean> {
    const form = new FormData();
    form.append('template', text);
    const res = await this.authed('POST', '/api/user/template', form);
    if (!res) return false;
    const body = (await res.json().catch(() => ({}))) as unknown;
    const b = body as { status?: string; success?: boolean } | null;
    if (!res.ok || b?.status === 'error' || b?.success === false) {
      this.logger.error(
        `Eskiz shablon yuborish xato: ${res.status} ${JSON.stringify(body)}`,
      );
      throw new Error(
        eskizMessage(body) || `Eskiz shablonni qabul qilmadi (${res.status})`,
      );
    }
    // Javob to'liq yoziladi — Eskiz'da shablon ko'rinmasa sababi shu yerda.
    this.logger.log(
      `Eskiz shablon yuborildi: ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
    );
    return true;
  }

  // ── Reklama yo'li (`modules/announcement-sms`) ─────────────────────

  /** Eskiz hisobidagi balans (so'm). `null` — sozlanmagan yoki javob tanilmadi. */
  async getLimit(): Promise<number | null> {
    const res = await this.authed('GET', '/api/user/get-limit');
    if (!res || !res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as {
      data?: { balance?: unknown };
    };
    const n = Number(body?.data?.balance);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * Ommaviy yuborish (`send-batch`). Platforma o'chirgichiga bo'ysunadi.
   * `null` — sozlanmagan/o'chiq; API xatosida xato tashlaydi (chaqiruvchi
   * qatorlarni «noma'lum» qiladi va QAYTA yubormaydi — pul ketgan bo'lishi mumkin).
   */
  async sendBatch(input: {
    messages: { userSmsId: string; to: string; text: string }[];
    dispatchId: number;
    callbackUrl: string | null;
  }): Promise<{ requestId: string } | null> {
    if (!(await this.platform.isSmsEnabled())) return null;
    const creds = await this.resolveCredentials();
    if (!creds) return null;
    const messages = input.messages
      .map((m) => ({
        user_sms_id: m.userSmsId,
        to: Number(toEskizMobilePhone(m.to)),
        text: m.text,
      }))
      .filter((m) => Number.isFinite(m.to) && m.to > 0);
    if (!messages.length) return null;
    const res = await this.authed(
      'POST',
      '/api/message/sms/send-batch',
      undefined,
      {
        messages,
        from: creds.from,
        dispatch_id: input.dispatchId,
        ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
      },
    );
    if (!res) return null;
    const body = (await res.json().catch(() => ({}))) as {
      id?: unknown;
      status?: unknown;
      message?: unknown;
    };
    if (!res.ok || body.id == null) {
      this.logger.error(
        `Eskiz send-batch xato: ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
      );
      const message =
        eskizMessage(body) ||
        `Eskiz ommaviy yuborishni qabul qilmadi (${res.status})`;
      // 4xx — Eskiz qabul qilmadi (matn tasdiqlanmagan, so'rov noto'g'ri): hech
      // narsa ketmagan. 408 (vaqt tugadi) va 5xx — noaniq, oddiy xato bo'lib qoladi.
      if (res.status >= 400 && res.status < 500 && res.status !== 408) {
        throw new EskizSendRejectedError(
          message,
          res.status,
          res.status === 429,
        );
      }
      throw new Error(message);
    }
    this.logger.log(
      `Eskiz send-batch: dispatch=${input.dispatchId} ${messages.length} ta`,
    );
    return { requestId: String(body.id) };
  }

  /**
   * Rassilka bo'yicha xarajat (`total-by-dispatch`, faqat reklama). Hujjatda
   * javob namunasi YO'Q — xom JSON qaytadi, tahlilni chaqiruvchi qiladi.
   */
  async totalByDispatch(dispatchId: number): Promise<unknown | null> {
    const form = new FormData();
    form.append('dispatch_id', String(dispatchId));
    form.append('is_ad', '1');
    const res = await this.authed(
      'POST',
      '/api/report/total-by-dispatch?status=',
      form,
    );
    if (!res) return null;
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      this.logger.warn(
        `Eskiz total-by-dispatch xato: ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
      );
      return null;
    }
    return body;
  }

  /**
   * Butun hisob bo'yicha oylik sarf (`report/total-by-month?year=`, hujjat
   * 2026-12-07): har oy `ad_spent` (reklama), `spent` (xizmat), `total_spent`,
   * `*_parts`. Xom JSON — tahlil `parseEskizMonths`. `null` — sozlanmagan yoki xato.
   */
  async totalByMonth(year: number): Promise<unknown | null> {
    const res = await this.authed(
      'GET',
      `/api/report/total-by-month?year=${Math.trunc(year)}`,
    );
    if (!res) return null;
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      this.logger.warn(
        `Eskiz total-by-month xato: ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
      );
      return null;
    }
    return body;
  }

  /**
   * Rassilka SMS'lari holati bilan (`get-user-messages-by-dispatch`, hujjat
   * 2026-11-30): har qatorda `user_sms_id` va `status`. Sahifalarga bo'lingan
   * (`data.current_page` / `last_page`). Xom JSON — tahlil `parseDispatchMessages`.
   * `null` — sozlanmagan yoki xato (keyingi safar qayta so'raladi).
   */
  async messagesByDispatch(
    dispatchId: number,
    page: number,
  ): Promise<unknown | null> {
    const form = new FormData();
    form.append('dispatch_id', String(dispatchId));
    form.append('is_ad', '1');
    form.append('count', '0');
    form.append('page_size', '200');
    const res = await this.authed(
      'POST',
      `/api/message/sms/get-user-messages-by-dispatch?page=${page}&page_size=200`,
      form,
    );
    if (!res) return null;
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      this.logger.warn(
        `Eskiz get-user-messages-by-dispatch xato: ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
      );
      return null;
    }
    return body;
  }

  /**
   * Bitta SMS holati va narxi (`status_by_id/:id`, hujjat 2026-11-30):
   * `data.status`, `data.price` (bir qism), `data.total_price`, `data.parts_count`.
   * `:id` — `send` qaytargan uuid (30 kun ichida). Xom JSON — tahlil
   * `parseSmsPrice`. `null` — sozlanmagan yoki xato (keyinroq qayta so'raladi).
   */
  async statusById(id: string): Promise<unknown | null> {
    const res = await this.authed(
      'GET',
      `/api/message/sms/status_by_id/${encodeURIComponent(id)}`,
    );
    if (!res) return null;
    const body = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      this.logger.warn(
        `Eskiz status_by_id xato: ${res.status} ${JSON.stringify(body).slice(0, 300)}`,
      );
      return null;
    }
    return body;
  }

  /** Token bilan so'rov; 401 da bir marta yangilab qayta uradi. */
  private async authed(
    method: 'GET' | 'POST',
    path: string,
    form?: FormData,
    json?: unknown,
  ): Promise<Response | null> {
    const creds = await this.resolveCredentials();
    if (!creds) return null;
    const call = (tok: string) =>
      fetch(`${ESKIZ_API_BASE}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${tok}`,
          ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(form
          ? { body: form }
          : json !== undefined
            ? { body: JSON.stringify(json) }
            : {}),
      });
    let res = await call(await this.getToken(creds));
    if (res.status === 401) res = await call(await this.refreshToken(creds));
    return res;
  }

  private async resolveCredentials(): Promise<EskizCredentials | null> {
    const cfg = await this.platform.getEskizConfig();
    const email = cfg.email?.trim() || '';
    const password = cfg.password?.trim() || '';
    if (!email || !password) return null;
    return {
      email,
      password,
      from: cfg.from?.trim() || '4546',
    };
  }

  private credKey(creds: EskizCredentials): string {
    return `${creds.email}\0${creds.password}\0${creds.from}`;
  }

  private async getToken(creds: EskizCredentials): Promise<string> {
    const key = this.credKey(creds);
    if (this.token && this.tokenFor === key) return this.token;
    this.token = null;
    this.tokenFor = null;
    return this.login(creds);
  }

  private async login(creds: EskizCredentials): Promise<string> {
    const form = new FormData();
    form.append('email', creds.email);
    form.append('password', creds.password);

    const res = await fetch(`${ESKIZ_API_BASE}/api/auth/login`, {
      method: 'POST',
      body: form,
    });
    const body = (await res.json().catch(() => ({}))) as EskizTokenResponse;
    const token = body.data?.token?.trim();
    if (!res.ok || !token) {
      this.logger.error(
        `Eskiz login xato: ${res.status} ${JSON.stringify(body)}`,
      );
      throw new Error('Eskiz autentifikatsiya muvaffaqiyatsiz');
    }
    this.token = token;
    this.tokenFor = this.credKey(creds);
    return token;
  }

  private async refreshToken(creds: EskizCredentials): Promise<string> {
    if (!this.token) return this.login(creds);
    try {
      const res = await fetch(`${ESKIZ_API_BASE}/api/auth/refresh`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${this.token}` },
      });
      const body = (await res.json().catch(() => ({}))) as EskizTokenResponse;
      const token = body.data?.token?.trim();
      if (res.ok && token) {
        this.token = token;
        this.tokenFor = this.credKey(creds);
        return token;
      }
    } catch (err) {
      this.logger.warn(`Eskiz refresh muvaffaqiyatsiz: ${String(err)}`);
    }
    this.token = null;
    this.tokenFor = null;
    return this.login(creds);
  }

  private async postSend(
    token: string,
    mobile: string,
    text: string,
    from: string,
  ): Promise<Response> {
    const form = new FormData();
    form.append('mobile_phone', mobile);
    form.append('message', text);
    form.append('from', from);

    return fetch(`${ESKIZ_API_BASE}/api/message/sms/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  }
}

/** Eskiz xato javobidagi matn (`message` qator yoki obyekt bo'lishi mumkin). */
function eskizMessage(body: unknown): string {
  const m = (body as { message?: unknown })?.message;
  if (typeof m === 'string') return m.trim();
  if (m && typeof m === 'object') {
    return Object.values(m as Record<string, unknown>)
      .flat()
      .filter((v) => typeof v === 'string')
      .join(' ')
      .trim();
  }
  return '';
}
