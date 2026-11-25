import { Injectable, Logger } from '@nestjs/common';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  ESKIZ_API_BASE,
  toEskizMobilePhone,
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

    const mobile = toEskizMobilePhone(to);
    if (!mobile) {
      throw new Error(`Eskiz: telefon noto'g'ri (${to})`);
    }

    let tok = await this.getToken(creds);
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
      throw new Error(
        body.message?.trim() || `Eskiz SMS yuborilmadi (${res.status})`,
      );
    }

    this.logger.log(`Eskiz SMS yuborildi → ***${mobile.slice(-4)}`);
    return { id: String(body.id) };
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
