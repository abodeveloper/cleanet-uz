import { foldText } from './action-text.util';

/**
 * Modelsiz javob beriladigan yana ikki savol (2026-12-25): bitta mijozning
 * qarzi va o'z eslatmalari. Gap qat'iy shu haqida bo'lsa — aks holda model. Sof.
 */
const DEBT_WORDS =
  /^(mijoz\S*|ismi|degan|qarz\S*|qancha|necha|bormi|bor|pul|som|ayt\S*|korsat\S*|ber|menga|bizdan|bizga|hozir|jami)$/;

/** «Kamola Nazarovaning qarzi qancha» — ism; ismsiz («jami qarz») — modelga. */
export function parseDebtAsk(message: string): string | null {
  const said = foldText(message).replace(/[?.!,]/g, ' ');
  if (
    /\d/.test(said) ||
    !/(?<![a-z])qarz(i|imi|ini|dormi)?(?![a-z])/.test(said) ||
    !/(?<![a-z])(qancha|necha|bormi|ayt|korsat|qarzi|qarzdormi)(?![a-z])/.test(
      said,
    )
  ) {
    return null;
  }
  const name = message
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}]+|[^\p{L}‘'`’ʻ]+$/gu, ''))
    .filter((w) => w && !DEBT_WORDS.test(foldText(w)));
  return name.length > 0 && name.length <= 3 ? name.join(' ') : null;
}

/** «Eslatmalarimni ko'rsat», «qanday eslatmalarim bor» — kunsiz, hammasi. */
export function isRemindersAsk(message: string): boolean {
  const said = foldText(message)
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^((menga|mening|hamma|barcha|qanday|qanaqa|nechta|ochiq) )*(eslatma|kuzatuv)(lar)?(im|imni|lar|larni|imiz)?( (korsat|korsating|ayt|ayting|bormi|bor|qani|ber|royxati|nima|qanday))*$/.test(
    said,
  );
}

/**
 * «Pul olishim kerakmi», «kimdan qancha pul olaman» — haydovchi va joyida
 * yuvuvchi. Model «yo'q, shart emas» dedi, buyurtmada esa 204 000 so'm
 * turgan edi (2026-12-25). Ish haqi («qachon pul olaman») bu yerda emas.
 */
export function isCollectAsk(message: string): boolean {
  const said = foldText(message);
  return (
    said.split(/\s+/).length <= 8 &&
    /(?<![a-z])pul/.test(said) &&
    /(?<![a-z])(ol(?:ishim|aman|ay|amanmi|aymi|ish)|yig(?:ishim|aman|ay))(?![a-z])/.test(
      said,
    ) &&
    /(?<![a-z])(kerakmi|kimdan|kimlardan|qancha|qanday|bormi|\S+mi)(?![a-z])/.test(
      said,
    ) &&
    !/qachon|maosh|oylik|haq|avans|mukofot|kassa|kassir|qarz/.test(said)
  );
}
