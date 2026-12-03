/** Eskiz `mobile_phone` — `+` va boshqa belgilarisiz, masalan `998901234567`. */
export function toEskizMobilePhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('998')) return digits;
  if (digits.length === 9) return `998${digits}`;
  return null;
}

/**
 * Test hisobda ruxsat etilgan yagona o‘zbekcha ibora (Eskiz gateway sinovi).
 * OTP matni bu yerda ishlamaydi — faqat ulanishni tekshirish uchun.
 */
export const ESKIZ_GATEWAY_TEST_TEXT = 'Bu Eskiz dan test';

/**
 * Eskiz moderatsiya: resurs + maqsad + kod.
 * «Mening matnlarim» ga AYNAN shu namuna; faqat 4 xona o‘zgaradi.
 */
export const PASSWORD_RESET_SMS_TEMPLATE_SAMPLE = passwordResetSmsText('0000');

/** Parol tiklash SMS (lotin, 1 SMS). Shablon bilan belgi-belgi mos. */
export function passwordResetSmsText(code: string): string {
  return `Cleanet platformasidagi hisobingiz parolini tiklash uchun kod: ${code}. Kodni hech kimga bermang.`;
}

export const ESKIZ_API_BASE = 'https://notify.eskiz.uz';

/** Eskiz «Mening matnlarim» qatori (`GET /api/user/templates`). */
export type EskizTemplate = {
  id: number | string;
  /** Moderator belgilagan maska ko'rinishi (bo'sh bo'lishi mumkin). */
  template: string;
  /** Biz yuborgan asl matn. */
  originalText: string;
  /** Eskiz qaytargan xom holat. */
  status: string;
};

/** Ekranda ko'rsatiladigan holat — Eskiz xom so'zidan. */
export type EskizTemplateState =
  'moderation' | 'in_process' | 'approved' | 'rejected' | 'unknown';

/**
 * Eskiz hujjatida faqat `moderation` ko'rsatilgan, qolgan so'zlar
 * hisobdan kelishi mumkin — taniganini o'giramiz, tanimaganini `unknown`
 * (ekran xom so'zni ko'rsatadi), taxmin qilmaymiz.
 */
export function eskizTemplateState(
  raw: string | null | undefined,
): EskizTemplateState {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return 'unknown';
  // Eskiz kabinetida ikki bosqich: `moderation` — «Moderatsiyada» (navbatda),
  // `inproccess` (imlosi shunday) — «Jarayonda» (moderator ko'rmoqda).
  if (/proc|в\s*процессе/.test(s)) return 'in_process';
  if (/moder|review|pending|wait|new|ожида|модер/.test(s)) {
    return 'moderation';
  }
  if (/reject|declin|refus|inactive|block|denied|отклон|rad/.test(s))
    return 'rejected';
  if (
    /approv|accept|active|service|reklama|advert|confirm|success|одобр|tasdiq/.test(
      s,
    )
  ) {
    return 'approved';
  }
  return 'unknown';
}

/** Solishtirish uchun: bo'shliq va qator chegarasi farqi hisobga olinmaydi. */
export function normalizeTemplateText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\s+/g, ' ').trim();
}

/**
 * Bizning namunaga mos Eskiz shabloni. Bir matn bir necha marta yuborilgan
 * bo'lsa — tasdiqlangani, keyin moderatsiyadagisi, keyin eng yangisi.
 */
export function matchEskizTemplate(
  text: string,
  list: EskizTemplate[],
): EskizTemplate | null {
  const want = normalizeTemplateText(text);
  return matchEskizTemplateBy((t) => t === want, list);
}

/**
 * `matchEskizTemplate` ning andoza bilan varianti (`smsSamplePattern`):
 * `test` Eskiz shablon matnini (bo'shliqlari bittaga keltirilgan) oladi.
 */
export function matchEskizTemplateBy(
  test: (normalizedText: string) => boolean,
  list: EskizTemplate[],
): EskizTemplate | null {
  const hits = list.filter(
    (t) =>
      test(normalizeTemplateText(t.originalText)) ||
      test(normalizeTemplateText(t.template)),
  );
  if (!hits.length) return null;
  const rank = (t: EskizTemplate) => {
    const st = eskizTemplateState(t.status);
    return st === 'approved'
      ? 0
      : st === 'moderation' || st === 'in_process'
        ? 1
        : st === 'unknown'
          ? 2
          : 3;
  };
  return [...hits].sort(
    (a, b) => rank(a) - rank(b) || Number(b.id) - Number(a.id),
  )[0];
}

/** Eskiz javobidagi qatorni tozalaydi (maydonlar har xil kelishi mumkin). */
export function parseEskizTemplates(body: unknown): EskizTemplate[] {
  const b = body as { result?: unknown; data?: unknown } | null;
  const raw = Array.isArray(b?.result)
    ? b?.result
    : Array.isArray(b?.data)
      ? b?.data
      : Array.isArray((b?.data as { result?: unknown })?.result)
        ? (b?.data as { result: unknown[] }).result
        : [];
  return (raw as Record<string, unknown>[])
    .filter((r) => r && typeof r === 'object')
    .map((r) => ({
      id: (r.id as number | string) ?? '',
      template: str(r.template),
      originalText: str(r.original_text ?? r.originalText ?? r.text),
      status: str(r.status),
    }));
}

/** Eskiz maydoni matn yoki son bo'lishi mumkin; boshqa narsa — bo'sh. */
function str(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
}
