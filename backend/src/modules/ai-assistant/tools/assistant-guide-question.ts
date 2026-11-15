/**
 * QO'LLANMA savoli — «Kechish nima degani?», «Qaytgan buyurtmalarni qayerda
 * ko'raman?», «Kassani qanday yopaman?». Javob bilim bazasidan; ma'lumot
 * tool'i KERAK EMAS. Promptdagi «qo'llanma savoliga tool chaqirmang» qoidasini
 * model e'tiborsiz qoldirib, keraksiz `finance_summary` / `pending_orders`
 * chaqirgan (eval, 2026-11-14) — shuning uchun qaror kodda: bunday savolda
 * tool umuman berilmaydi. Sof.
 *
 * Savolda raqam/ro'yxat so'rovi bo'lsa («bugun nechta», «kim», «#12») —
 * qo'llanma savoli EMAS: ma'lumot kerak.
 */
const A = "[‘'`’]?";

const GUIDE = new RegExp(
  [
    'nima degani',
    'nimani anglatadi',
    `ma${A}nosi nima`,
    `qayerda?n? ko${A}ra`,
    'qayerda?n? top',
    'qanday qila',
    `qanday qo${A}sh`,
    `qanday o${A}chir`,
    'qanday yop',
    'qanday bekor',
    'qanday sozla',
    'qanday ishlaydi',
    'что значит',
    'что означает',
    'где (посмотреть|найти|увидеть)',
    'как (сделать|добавить|удалить|закрыть|отменить|настроить)',
    'what does .{1,40} mean',
    'where (can|do) i (see|find)',
    'how (do|can) i',
  ].join('|'),
);

const DATA = new RegExp(
  [
    '#\\s*\\d',
    'qancha',
    'nechta',
    '\\bnecha\\b',
    '\\bkim\\b',
    'kimlar',
    'bugun',
    'kecha\\b',
    'hozir',
    'bu oy',
    'bu hafta',
    'qaysi',
    'qachon',
    'bormi',
    'narx',
    'holat',
    'когда',
    'есть ли',
    'when',
    `ro${A}yxat`,
    'сколько',
    '\\bкто\\b',
    'сегодня',
    'how many',
    'how much',
    '\\bwho\\b',
    'today',
  ].join('|'),
);

export function isGuideOnlyQuestion(message: string): boolean {
  const text = message.toLowerCase();
  return GUIDE.test(text) && !DATA.test(text);
}

/**
 * Javob uchun korxonaning JONLI ma'lumoti kerak (raqam, ism, sana, holat) —
 * modelga birinchi qadamda tool majburiy. Qo'llanma savoli bunga kirmaydi.
 */
export function needsLiveData(message: string): boolean {
  const text = message.toLowerCase();
  return DATA.test(text) && !isGuideOnlyQuestion(message);
}
