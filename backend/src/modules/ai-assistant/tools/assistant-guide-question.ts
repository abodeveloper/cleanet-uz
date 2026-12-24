import { matchesAny } from '../actions/action-text.util';
import { isOwnQuestion } from './assistant-own-questions';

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
/** So'z chegarasi: JS `\b` kirill harfini so'z deb bilmaydi — «\bкто\b» hech qachon mos kelmasdi. */
const word = (w: string) => `(?<![a-zа-яё])(?:${w})(?![a-zа-яё])`;

/**
 * Naqshlar apostrofsiz lotinda (`foldText`) va ruscha/inglizcha asl yozuvda:
 * ikkalasi `matchesAny` da tekshiriladi, shuning uchun kirillcha yozilgan
 * o'zbekcha savol («Бугун нечта буюртма?») ham taniladi.
 */
const GUIDE = new RegExp(
  [
    'nima degani',
    'nimani anglatadi',
    'manosi nima',
    'qayerda?n? kora',
    'qayerda?n? top',
    'qanday qila',
    'qanday qosh',
    'qanday ochir',
    'qanday yop',
    'qanday bekor',
    'qanday sozla',
    'qanday ishlaydi',
    // «Qarzni qanday undiraman», «tezkor buyurtma qanday ochiladi».
    'qanday [a-z]+(aman|iladi|inadi|sam boladi|ish kerak|ish mumkin)',
    'что значит',
    'что означает',
    'где (посмотреть|найти|увидеть)',
    'как (сделать|добавить|удалить|закрыть|отменить|настроить|создать|открыть|изменить|принять)',
    'what does .{1,40} mean',
    'where (can|do) i (see|find)',
    'how (do|can) i',
  ].join('|'),
);

/**
 * Sahifaning O'ZI haqida savol: ichida sahifa tavsifi («… ro'yxati va holati»)
 * bo'lgani uchun DATA so'zlari chiqadi va keraksiz tool majburan chaqirilardi.
 */
const PAGE_HELP =
  /sahifa\S*.{0,40}(vazifasi nima|nima uchun|nimaga kerak|qanday ishlaydi)|(назначени|зачем нужна).{0,30}страниц|страниц.{0,40}(для чего|зачем)|what is .{0,40} page for/;

const DATA = new RegExp(
  [
    '[#№]\\s*\\d',
    '(?<!\\d)\\d{1,8}-?\\s?buyurtma',
    'qancha',
    'nechta',
    'nechanchi',
    word('necha'),
    word('kim'),
    'kimlar',
    'kimda',
    'kimning',
    'bugun',
    'kecha(gi)?(?![a-z])',
    'ertaga',
    'hozir',
    'bu oy',
    'bu hafta',
    'otgan (oy|hafta|yil)',
    'qaysi',
    'qachon',
    'bormi',
    'narx',
    'holat',
    'royxat',
    word('eng (kop|kam|katta|yaxshi|yomon)'),
    word('top'),
    'сколько',
    word('кто|кому|кого|у кого'),
    'какая|какой|какие|каков',
    'сегодня',
    'вчера',
    'когда',
    'есть ли',
    'список',
    'how many',
    'how much',
    word('who|when|top|show|list'),
    'today',
    'yesterday',
  ].join('|'),
);

/** Ma'lumot belgisi, lekin qo'llanma savolida ham uchraydi («qarzdorlarni qayerda ko'raman?»). */
const WEAK_DATA =
  /qayerda|qarzdor|korsat|hisobot|statistika|tushum|foyda|покажи|должник|выручк/;

export function isGuideOnlyQuestion(message: string): boolean {
  if (matchesAny(PAGE_HELP, message)) return true;
  if (!matchesAny(GUIDE, message)) return false;
  return !matchesAny(DATA, message);
}

/**
 * Javob uchun korxonaning JONLI ma'lumoti kerak (raqam, ism, sana, holat) —
 * modelga birinchi qadamda tool majburiy. Qo'llanma savoli bunga kirmaydi.
 */
export function needsLiveData(message: string): boolean {
  return (
    (matchesAny(DATA, message) ||
      matchesAny(WEAK_DATA, message) ||
      isOwnQuestion(message)) &&
    !isGuideOnlyQuestion(message)
  );
}
