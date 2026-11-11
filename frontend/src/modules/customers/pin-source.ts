/**
 * Xarita nuqtasining MANBASI — backend `common/utils/pin-source.util.ts`
 * bilan bir xil qoida (web va mobil ulashadi, UI import qilinmaydi).
 *
 * Operator manzilni faqat boshida beradi va uyni ko'rmagan: qidiruvdan
 * tanlagani (`search`) ham, xaritada qo'ygani / surgani (`map`) ham —
 * TAXMINIY. Aniq joyni mijoz eshigidagi haydovchi belgilaydi (`field`),
 * yoki mijozning o'zi yuboradi (`customer`), yoki tashrifdan (`visit`).
 * Operator ham ATAYLAB «aniq joy» deya oladi (`office`): mijoz lokatsiya
 * yuborgan, joy u bilan birga aniqlashtirilgan — surilsa yana taxmin.
 */
export const PIN_SOURCES = ['customer', 'map', 'visit', 'search', 'field', 'office'] as const;
export type PinSource = (typeof PIN_SOURCES)[number];

/** Forma yuboradigan manbalar (qolganini server qo'yadi). */
export const FORM_PIN_SOURCES = ['search', 'map', 'office'] as const;
export type FormPinSource = (typeof FORM_PIN_SOURCES)[number];

export function isApproxPin(source: string | null | undefined): boolean {
  return source === 'search' || source === 'map';
}

/**
 * Formaga: ofis manbalari qaytadi (taxmin va operatorning «aniq» belgisi) —
 * boshqalar qo'ygan aniq nuqtaga forma tegmaydi.
 */
export function formPinSource(
  source: string | null | undefined,
): FormPinSource | undefined {
  return FORM_PIN_SOURCES.includes(source as FormPinSource)
    ? (source as FormPinSource)
    : undefined;
}

/**
 * Manzil bloki ostidagi bir qatorli izoh: nuqtaga qanchalik ishonish mumkin.
 * Manbasi noma'lum eski nuqtada izoh YO'Q.
 */
export function pinNoteKey(
  source: string | null | undefined,
  hasPin: boolean,
): { key: string; tone: 'warn' | 'muted' } | null {
  if (!hasPin) return null;
  if (isApproxPin(source)) {
    return { key: 'customers.location.pinApprox', tone: 'warn' };
  }
  if (source === 'customer') {
    return { key: 'customers.location.pinFromCustomer', tone: 'muted' };
  }
  if (source === 'office') {
    return { key: 'customers.location.pinFromOffice', tone: 'muted' };
  }
  if (source === 'field' || source === 'visit') {
    return { key: 'customers.location.pinFromDriver', tone: 'muted' };
  }
  return null;
}
