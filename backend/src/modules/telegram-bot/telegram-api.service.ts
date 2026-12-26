import { Injectable, Logger } from '@nestjs/common';
import { UserRole } from '../../common/enums';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { getTelegramBotRuntime } from './telegram-bot-context';
import { BTN } from './telegram-copy';
import { staffBotCaps } from './telegram-role';

export type TelegramInlineButton = {
  text: string;
  callback_data?: string;
  url?: string;
  /** Mini App'ni chatning o'zida ochadi (faqat shaxsiy chatda). */
  web_app?: { url: string };
  /** Tugma rangi (Bot API `style`): yashil / qizil / ko'k. */
  style?: 'success' | 'danger' | 'primary';
};

/** Telegram Bot API o'ralmasi. Runtime kontekst (ALS) yoki aniq token. */
@Injectable()
export class TelegramApiService {
  private readonly logger = new Logger(TelegramApiService.name);
  /** Yuklangan rasmlarning `file_id` si — `sendPhoto` qayta yuklamasin. */
  private readonly photoFileIds = new Map<string, string>();

  constructor(private readonly platform: PlatformSettingsService) {}

  async getToken(): Promise<string | null> {
    const runtime = getTelegramBotRuntime();
    if (runtime?.token) return runtime.token;
    return (await this.platform.getTelegramConfig()).token;
  }

  async getBotUsername(): Promise<string | null> {
    const runtime = getTelegramBotRuntime();
    if (runtime?.botUsername) return runtime.botUsername;
    return (await this.platform.getTelegramConfig()).botUsername;
  }

  async getWebhookSecret(): Promise<string | null> {
    return (await this.platform.getTelegramConfig()).webhookSecret;
  }

  private async callApi(
    method: string,
    body?: Record<string, unknown>,
    tokenOverride?: string | null,
  ): Promise<{ ok: boolean; result?: unknown; description?: string }> {
    const token = tokenOverride ?? (await this.getToken());
    if (!token) {
      return { ok: false, description: 'Token sozlanmagan' };
    }
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/${method}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body ?? {}),
        },
      );
      const json = (await res.json()) as {
        ok: boolean;
        result?: unknown;
        description?: string;
      };
      if (!json.ok) {
        this.logger.error(
          `Telegram ${method}: ${json.description ?? res.status}`,
        );
      }
      return json;
    } catch (err) {
      this.logger.error(`Telegram ${method} xato: ${String(err)}`);
      return { ok: false, description: String(err) };
    }
  }

  /**
   * Ovozli/xabar fayli `file_id` si → Telegram CDN `file_path`.
   * Xodim ovozli xabarini STTga (AI yordamchi `transcribe`) uzatish uchun.
   */
  async getFilePath(fileId: string): Promise<string | null> {
    const result = await this.callApi('getFile', { file_id: fileId });
    if (!result.ok || !result.result) return null;
    const r = result.result as { file_path?: string };
    return r.file_path ?? null;
  }

  /** CDN'dan faylni yuklab oladi (Buffer). Token `getToken()` dan. */
  async downloadFile(telegramFilePath: string): Promise<Buffer | null> {
    const token = await this.getToken();
    if (!token) return null;
    try {
      const res = await fetch(
        `https://api.telegram.org/file/bot${token}/${telegramFilePath}`,
        { signal: AbortSignal.timeout(20_000) },
      );
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  /**
   * «Yozmoqda…» belgisi (5 soniya yoki xabar kelguncha) — AI javobi kabi
   * sekin ishda mijoz bot jim qoldi deb o'ylamasin. Xatosi e'tiborsiz.
   */
  async sendTyping(chatId: string): Promise<void> {
    await this.callApi('sendChatAction', { chat_id: chatId, action: 'typing' });
  }

  async sendMessage(
    chatId: string,
    text: string,
    options?: {
      replyMarkup?: Record<string, unknown>;
      parseMode?: 'HTML' | 'Markdown' | null;
      token?: string | null;
    },
  ): Promise<boolean> {
    const body: Record<string, unknown> = { chat_id: chatId, text };
    if (options?.replyMarkup) body.reply_markup = options.replyMarkup;
    const parseMode =
      options?.parseMode === null ? undefined : (options?.parseMode ?? 'HTML');
    if (parseMode) body.parse_mode = parseMode;
    const result = await this.callApi('sendMessage', body, options?.token);
    if (!result.ok && !result.description?.includes('Token')) {
      this.logger.warn(`sendMessage muvaffaqiyatsiz: ${result.description}`);
    }
    return result.ok;
  }

  /**
   * Rasm + izoh (salomlashuv banneri). Fayl bir marta yuklanadi, keyin
   * Telegram bergan `file_id` ishlatiladi (`photoFileIds`, kalit — bot +
   * fayl yo'li): har `/start` da faylni qayta yuborish ortiqcha trafik.
   * Server qayta ishga tushsa birinchi yuborish yana faylni yuklaydi.
   */
  async sendPhoto(
    chatId: string,
    filePath: string,
    caption: string,
    options?: {
      replyMarkup?: Record<string, unknown>;
      token?: string | null;
    },
  ): Promise<boolean> {
    const token = options?.token ?? (await this.getToken());
    if (!token) return false;
    const cacheKey = `${token.slice(0, 12)}:${filePath}`;
    const cached = this.photoFileIds.get(cacheKey);
    const base: Record<string, string> = {
      chat_id: chatId,
      caption: caption.slice(0, 1024),
      parse_mode: 'HTML',
      ...(options?.replyMarkup
        ? { reply_markup: JSON.stringify(options.replyMarkup) }
        : {}),
    };
    try {
      let res: Response;
      if (cached) {
        res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...base,
            ...(options?.replyMarkup
              ? { reply_markup: options.replyMarkup }
              : {}),
            photo: cached,
          }),
        });
      } else {
        const { readFile } = await import('fs/promises');
        const { basename } = await import('path');
        const buf = await readFile(filePath);
        const name = basename(filePath) || 'welcome.jpg';
        const form = new FormData();
        for (const [k, v] of Object.entries(base)) form.append(k, v);
        form.append(
          'photo',
          new Blob([new Uint8Array(buf)], {
            type: name.toLowerCase().endsWith('.png')
              ? 'image/png'
              : 'image/jpeg',
          }),
          name,
        );
        res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
          method: 'POST',
          body: form,
        });
      }
      const json = (await res.json()) as {
        ok: boolean;
        description?: string;
        result?: { photo?: { file_id: string }[] };
      };
      if (!json.ok) {
        this.logger.warn(`sendPhoto muvaffaqiyatsiz: ${json.description}`);
        return false;
      }
      const sizes = json.result?.photo ?? [];
      const largest = sizes[sizes.length - 1]?.file_id;
      if (largest) this.photoFileIds.set(cacheKey, largest);
      return true;
    } catch (err) {
      this.logger.warn(`sendPhoto xato: ${String(err)}`);
      return false;
    }
  }

  /**
   * E'lon — ommaviy yuborish uchun: natija TURI bilan qaytadi, chunki navbat
   * bloklagan mijozni (403) qayta urmaydi, tezlik chegarasida (429 — `slow`)
   * urinish sanalmaydi, server xatosida (`retry`) esa keyinroq qayta uradi. Rasm bo'lsa rasm + izoh, aks holda matn.
   */
  async sendAnnouncement(
    chatId: string,
    input: {
      photoPath: string | null;
      caption: string;
      replyMarkup: Record<string, unknown>;
      token: string;
    },
  ): Promise<'sent' | 'blocked' | 'slow' | 'retry' | 'failed'> {
    const { token } = input;
    const cacheKey = input.photoPath
      ? `${token.slice(0, 12)}:${input.photoPath}`
      : null;
    const cached = cacheKey ? this.photoFileIds.get(cacheKey) : undefined;
    try {
      let res: Response;
      if (!input.photoPath) {
        res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: input.caption,
            parse_mode: 'HTML',
            reply_markup: input.replyMarkup,
          }),
        });
      } else if (cached) {
        res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            photo: cached,
            caption: input.caption,
            parse_mode: 'HTML',
            reply_markup: input.replyMarkup,
          }),
        });
      } else {
        const { readFile } = await import('fs/promises');
        const buf = await readFile(input.photoPath);
        const form = new FormData();
        form.append('chat_id', chatId);
        form.append('caption', input.caption);
        form.append('parse_mode', 'HTML');
        form.append('reply_markup', JSON.stringify(input.replyMarkup));
        form.append(
          'photo',
          new Blob([new Uint8Array(buf)], { type: 'image/jpeg' }),
          'announcement.jpg',
        );
        res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
          method: 'POST',
          body: form,
        });
      }
      const json = (await res.json()) as {
        ok: boolean;
        error_code?: number;
        description?: string;
        result?: { photo?: { file_id: string }[] };
      };
      if (json.ok) {
        const sizes = json.result?.photo ?? [];
        const largest = sizes[sizes.length - 1]?.file_id;
        if (cacheKey && largest) this.photoFileIds.set(cacheKey, largest);
        return 'sent';
      }
      if (json.error_code === 403) return 'blocked';
      if (json.error_code === 429) return 'slow';
      if ((json.error_code ?? 0) >= 500) return 'retry';
      // Chat topilmadi (400 chat not found) — bloklangandek: qayta urinish befoyda.
      if (/chat not found|user is deactivated/i.test(json.description ?? ''))
        return 'blocked';
      this.logger.warn(`E'lon yuborilmadi: ${json.description}`);
      return 'failed';
    } catch (err) {
      this.logger.warn(`E'lon yuborish xato: ${String(err)}`);
      return 'retry';
    }
  }

  /**
   * Albom (2–10 rasm) — portfolio uchun. Fayl birinchi marta yuklanadi,
   * keyin `file_id` bilan (sendPhoto bilan bir xil kesh).
   */
  async sendMediaGroup(
    chatId: string,
    photos: { filePath: string; caption?: string }[],
    options?: { token?: string | null },
  ): Promise<boolean> {
    const token = options?.token ?? (await this.getToken());
    if (!token || photos.length === 0) return false;
    if (photos.length === 1) {
      return this.sendPhoto(
        chatId,
        photos[0].filePath,
        photos[0].caption ?? '',
        { token },
      );
    }
    const { readFile } = await import('fs/promises');
    const { basename } = await import('path');
    const form = new FormData();
    form.append('chat_id', chatId);
    const media: Record<string, unknown>[] = [];
    const keys: string[] = [];
    for (const [i, p] of photos.slice(0, 10).entries()) {
      const key = `${token.slice(0, 12)}:${p.filePath}`;
      keys.push(key);
      const cached = this.photoFileIds.get(key);
      let ref = cached;
      if (!ref) {
        const buf = await readFile(p.filePath);
        const field = `photo${i}`;
        form.append(
          field,
          new Blob([new Uint8Array(buf)], { type: 'image/jpeg' }),
          basename(p.filePath) || `${field}.jpg`,
        );
        ref = `attach://${field}`;
      }
      media.push({
        type: 'photo',
        media: ref,
        ...(p.caption
          ? { caption: p.caption.slice(0, 1024), parse_mode: 'HTML' }
          : {}),
      });
    }
    form.append('media', JSON.stringify(media));
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/sendMediaGroup`,
        {
          method: 'POST',
          body: form,
        },
      );
      const json = (await res.json()) as {
        ok: boolean;
        description?: string;
        result?: { photo?: { file_id: string }[] }[];
      };
      if (!json.ok) {
        this.logger.warn(`sendMediaGroup muvaffaqiyatsiz: ${json.description}`);
        return false;
      }
      (json.result ?? []).forEach((m, i) => {
        const largest = m.photo?.[m.photo.length - 1]?.file_id;
        if (largest && keys[i]) this.photoFileIds.set(keys[i], largest);
      });
      return true;
    } catch (err) {
      this.logger.warn(`sendMediaGroup xato: ${String(err)}`);
      return false;
    }
  }

  async sendLocation(
    chatId: string,
    latitude: number,
    longitude: number,
  ): Promise<void> {
    const result = await this.callApi('sendLocation', {
      chat_id: chatId,
      latitude,
      longitude,
    });
    if (!result.ok && !result.description?.includes('Token')) {
      this.logger.warn(`sendLocation muvaffaqiyatsiz: ${result.description}`);
    }
  }

  async answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
  ): Promise<void> {
    await this.callApi('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      text,
    });
  }

  async setMyCommands(
    commands: { command: string; description: string }[],
    tokenOverride?: string | null,
    languageCode?: string,
  ): Promise<boolean> {
    const result = await this.callApi(
      'setMyCommands',
      languageCode ? { commands, language_code: languageCode } : { commands },
      tokenOverride,
    );
    return result.ok;
  }

  /**
   * `sendMessage` kabi, lekin yuborilgan xabar id'sini qaytaradi — keyin
   * joyida tahrirlash yoki o'chirish uchun (buyurtma oqimi «paneli»).
   */
  async sendMessageId(
    chatId: string,
    text: string,
    replyMarkup?: Record<string, unknown>,
  ): Promise<number | null> {
    const result = await this.callApi('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    const id = (result.result as { message_id?: number } | undefined)
      ?.message_id;
    return result.ok && typeof id === 'number' ? id : null;
  }

  /** Xabarni o'chirish (eskirgan qadam). Xatosi e'tiborsiz — bor-yo'qligi muhim emas. */
  async deleteMessage(chatId: string, messageId: number): Promise<void> {
    await this.callApi('deleteMessage', {
      chat_id: chatId,
      message_id: messageId,
    });
  }

  /**
   * Joyida tahrirlash, natija bilan: Telegram rad etsa (xabar juda eski,
   * o'chirilgan) chaqiruvchi yangisini yuboradi.
   */
  async editMessageTextOk(
    chatId: string,
    messageId: number,
    text: string,
    replyMarkup?: Record<string, unknown>,
  ): Promise<boolean> {
    const result = await this.callApi('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    // «message is not modified» — matn o'zgarmagan, xabar joyida: muvaffaqiyat.
    return result.ok || /not modified/i.test(result.description ?? '');
  }

  /** Xabar matni va tugmalarini joyida yangilash. */
  async editMessageText(
    chatId: string,
    messageId: number,
    text: string,
    replyMarkup?: Record<string, unknown>,
  ): Promise<void> {
    await this.callApi('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }

  /** Inline tugmalarni joyida yangilash (masalan xizmat belgilanganda). */
  async editMessageReplyMarkup(
    chatId: string,
    messageId: number,
    replyMarkup: Record<string, unknown>,
  ): Promise<void> {
    await this.callApi('editMessageReplyMarkup', {
      chat_id: chatId,
      message_id: messageId,
      reply_markup: replyMarkup,
    });
  }

  async setWebhook(
    url: string,
    secretToken: string,
    tokenOverride?: string | null,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'setWebhook',
      {
        url,
        secret_token: secretToken,
        drop_pending_updates: false,
        allowed_updates: ['message', 'edited_message', 'callback_query'],
      },
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  async deleteWebhook(
    tokenOverride?: string | null,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'deleteWebhook',
      { drop_pending_updates: false },
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  /**
   * Bot menyusi tugmasi: `url` bo'lsa Mini App'ni ochadi, `null` bo'lsa
   * odatiy buyruqlar menyusiga qaytadi. `chatId` bilan — faqat shu suhbatda:
   * umumiy tugma o'zgarsa Telegram ilovasi eskisini uzoq eslab turadi, shu
   * suhbatga qo'yilgani esa darhol yangilanadi.
   */
  async setChatMenuButton(
    url: string | null,
    text: string,
    tokenOverride?: string | null,
    chatId?: string,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'setChatMenuButton',
      {
        ...(chatId ? { chat_id: Number(chatId) } : {}),
        menu_button: url
          ? { type: 'web_app', text, web_app: { url } }
          : { type: 'commands' },
      },
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  async setMyDescription(
    description: string,
    tokenOverride?: string | null,
    languageCode?: string,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'setMyDescription',
      {
        description: description.slice(0, 512),
        ...(languageCode ? { language_code: languageCode } : {}),
      },
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  async setMyShortDescription(
    shortDescription: string,
    tokenOverride?: string | null,
    languageCode?: string,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'setMyShortDescription',
      {
        short_description: shortDescription.slice(0, 120),
        ...(languageCode ? { language_code: languageCode } : {}),
      },
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  async setMyName(
    name: string,
    tokenOverride?: string | null,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'setMyName',
      { name: name.trim().slice(0, 64) },
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  /**
   * Bot profil rasmini yangilash (JPG/PNG tavsiya).
   * Telegram InputProfilePhotoStatic — multipart + attach://
   */
  async setMyProfilePhoto(
    filePath: string,
    tokenOverride?: string | null,
  ): Promise<{ ok: boolean; description?: string }> {
    const token = tokenOverride ?? (await this.getToken());
    if (!token) {
      return { ok: false, description: 'Token sozlanmagan' };
    }
    try {
      const { readFile } = await import('fs/promises');
      const { basename } = await import('path');
      const buf = await readFile(filePath);
      const filename = basename(filePath) || 'logo.jpg';
      const form = new FormData();
      form.append(
        'photo',
        JSON.stringify({ type: 'static', photo: 'attach://logo' }),
      );
      form.append(
        'logo',
        new Blob([new Uint8Array(buf)], {
          type: filename.toLowerCase().endsWith('.png')
            ? 'image/png'
            : 'image/jpeg',
        }),
        filename.toLowerCase().endsWith('.png') ? 'logo.png' : 'logo.jpg',
      );
      const res = await fetch(
        `https://api.telegram.org/bot${token}/setMyProfilePhoto`,
        { method: 'POST', body: form },
      );
      const json = (await res.json()) as {
        ok: boolean;
        description?: string;
      };
      if (!json.ok) {
        this.logger.error(
          `Telegram setMyProfilePhoto: ${json.description ?? res.status}`,
        );
      }
      return { ok: json.ok, description: json.description };
    } catch (err) {
      this.logger.error(`setMyProfilePhoto xato: ${String(err)}`);
      return { ok: false, description: String(err) };
    }
  }

  async removeMyProfilePhoto(
    tokenOverride?: string | null,
  ): Promise<{ ok: boolean; description?: string }> {
    const result = await this.callApi(
      'removeMyProfilePhoto',
      {},
      tokenOverride,
    );
    return { ok: result.ok, description: result.description };
  }

  /**
   * Bot profilidagi joriy qiymat (`getMyName` / `getMyDescription` /
   * `getMyShortDescription`). Server ishga tushganda faqat FARQ bo'lsa
   * yozish uchun: `setMyName` Telegramda qattiq cheklangan.
   */
  async getMyProfileText(
    field: 'name' | 'description' | 'short_description',
    tokenOverride?: string | null,
    languageCode?: string,
  ): Promise<string | null> {
    const method =
      field === 'name'
        ? 'getMyName'
        : field === 'description'
          ? 'getMyDescription'
          : 'getMyShortDescription';
    const result = await this.callApi(
      method,
      languageCode ? { language_code: languageCode } : {},
      tokenOverride,
    );
    if (!result.ok || !result.result || typeof result.result !== 'object') {
      return null;
    }
    const value = (result.result as Record<string, unknown>)[field];
    return typeof value === 'string' ? value : '';
  }

  async getWebhookInfo(
    tokenOverride?: string | null,
  ): Promise<Record<string, unknown> | null> {
    const result = await this.callApi('getWebhookInfo', {}, tokenOverride);
    if (!result.ok || !result.result || typeof result.result !== 'object') {
      return null;
    }
    return result.result as Record<string, unknown>;
  }

  /** Botning o'z profil rasmlari soni (0 — Telegram harf ko'rsatadi). Xato — `null`. */
  async botPhotoCount(tokenOverride?: string | null): Promise<number | null> {
    const me = await this.callApi('getMe', {}, tokenOverride);
    const id = (me.result as { id?: number } | undefined)?.id;
    if (!me.ok || !id) return null;
    const res = await this.callApi(
      'getUserProfilePhotos',
      { user_id: id, limit: 1 },
      tokenOverride,
    );
    const total = (res.result as { total_count?: number } | undefined)
      ?.total_count;
    return res.ok && typeof total === 'number' ? total : null;
  }

  async getMe(
    tokenOverride?: string | null,
  ): Promise<{ username?: string; first_name?: string } | null> {
    const result = await this.callApi('getMe', {}, tokenOverride);
    if (!result.ok || !result.result || typeof result.result !== 'object') {
      return null;
    }
    return result.result as { username?: string; first_name?: string };
  }

  contactKeyboard(buttonText = BTN.SHARE_CONTACT): Record<string, unknown> {
    const label = buttonText.startsWith('📱') ? buttonText : `📱 ${buttonText}`;
    return {
      keyboard: [[{ text: label, request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
      input_field_placeholder: 'Telefon raqamingizni ulashing…',
    };
  }

  staffReplyKeyboard(role?: UserRole | null): Record<string, unknown> {
    const caps = staffBotCaps(role ?? UserRole.OPERATOR);
    const keyboard: { text: string; request_location?: boolean }[][] = [];

    if (caps.onSiteTasks) {
      keyboard.push([
        { text: `📋 ${BTN.ON_SITE_POOL}` },
        { text: `🧺 ${BTN.ON_SITE_MY_TASKS}` },
      ]);
    }

    if (caps.location) {
      keyboard.push([{ text: `📍 ${BTN.STAFF_LOCATION}` }]);
    }

    const mid: { text: string }[] = [];
    if (caps.status) mid.push({ text: `📦 ${BTN.STATUS}` });
    if (caps.search) mid.push({ text: `🔎 ${BTN.SEARCH}` });
    if (mid.length) keyboard.push(mid);

    keyboard.push([{ text: `📖 ${BTN.HELP}` }, { text: `↩️ ${BTN.CANCEL}` }]);

    return {
      keyboard,
      resize_keyboard: true,
      is_persistent: true,
      input_field_placeholder: 'Buyruq yoki menyu…',
    };
  }

  staffLocationPromptKeyboard(): Record<string, unknown> {
    return {
      keyboard: [
        [
          {
            text: `📍 ${BTN.SEND_LOCATION}`,
            request_location: true,
          },
        ],
        [{ text: `↩️ ${BTN.CANCEL}` }],
      ],
      resize_keyboard: true,
      one_time_keyboard: true,
      input_field_placeholder: 'Joylashuv yuboring yoki forward…',
    };
  }

  inlineKeyboard(rows: TelegramInlineButton[][]): Record<string, unknown> {
    return {
      inline_keyboard: rows.map((row) =>
        row.map((btn) => {
          const out: Record<string, unknown> = { text: btn.text };
          if (btn.web_app) out.web_app = btn.web_app;
          else if (btn.url) out.url = btn.url;
          else if (btn.callback_data) out.callback_data = btn.callback_data;
          if (btn.style) out.style = btn.style;
          return out;
        }),
      ),
    };
  }

  removeKeyboard(): Record<string, unknown> {
    return { remove_keyboard: true };
  }
}
